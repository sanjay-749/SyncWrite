# SyncWrite — System Design Document

## 1. High-Level Architecture

SyncWrite separates **control-plane operations** (authentication, permissions, metadata, sharing, version snapshots) from **data-plane real-time editing** (high-frequency binary Yjs CRDT deltas and ephemeral cursor awareness).

```mermaid
flowchart TB
  subgraph Clients
    B1["Browser A (TipTap + Yjs + IndexedDB)"]
    B2["Browser B (TipTap + Yjs + IndexedDB)"]
  end

  subgraph Services
    FE["Next.js App Server (:3000)"]
    API["Express REST API (:4000)"]
    WS["Yjs WebSocket Collab Server (:1234)"]
  end

  subgraph Data
    PG[("PostgreSQL 17 (:5432)")]
    RD[("Redis Pub/Sub (Scaling Path)")]
  end

  B1 --> FE
  B2 --> FE
  B1 <-->|"HTTP + Cookies"| API
  B2 <-->|"HTTP + Cookies"| API
  B1 <-->|"WS Binary Frames"| WS
  B2 <-->|"WS Binary Frames"| WS
  API --> PG
  WS --> PG
  WS -.->|"Future Multi-Node Broadcast"| RD
```

---

## 2. Component Responsibilities

### Frontend (`frontend/`)
- **Next.js App Router**: Serves landing, auth, protected dashboard routes, and `/documents/[id]`.
- **TipTap + ProseMirror**: Rich text and Markdown-shortcut editor backed by `@tiptap/extension-collaboration` (`Y.XmlFragment('default')`).
- **Yjs + `y-websocket` + `y-indexeddb`**: Applies local edits optimistically in `<1 ms`, syncs binary CRDT deltas over WebSockets, broadcasts cursor presence via Awareness, and caches unpushed edits locally in IndexedDB.

### REST Backend (`backend/`)
- Manages user registration, login, session cookies (`Session` table with SHA-256 token hashes), and issues short-lived signed WebSocket tickets (`GET /api/auth/ws-token`).
- Enforces document RBAC (`OWNER`, `EDITOR`, `VIEWER`) and controlled share links (`PRIVATE`, `VIEWER`, `EDITOR`).
- Manages document CRUD, search/filtering, per-user stars, and append-only `DocumentVersion` snapshots.

### Collaboration Server (`collaboration-server/`)
- Hosts one logical `Room` (`Y.Doc` + `Awareness`) per active `documentId`.
- Authenticates every WebSocket upgrade handshake against PostgreSQL before upgrading the socket.
- Broadcasts CRDT updates and awareness changes to connected peers in the room.
- Runs debounced persistence (`1,200 ms` debounce, `5,000 ms` max wait) writing `Y.encodeStateAsUpdate(ydoc)` to `DocumentState` in PostgreSQL.

---

## 3. WebSocket Communication & Yjs Synchronization

```mermaid
sequenceDiagram
  participant C1 as Browser A
  participant WS as Collab Server (:1234)
  participant DB as PostgreSQL
  participant C2 as Browser B

  C1->>WS: WS Upgrade + ?token=ticket
  WS->>DB: Verify Session & DocumentPermission
  DB-->>WS: Role = EDITOR
  WS->>DB: Load DocumentState.yjsState (once per room)
  WS-->>C1: SyncStep1 (Server State Vector)
  C1-->>WS: SyncStep2 (Missing client ops) + SyncStep1
  WS-->>C1: SyncStep2 (Missing server ops)

  C1->>WS: Yjs Update (typing)
  WS-->>C2: Broadcast Yjs Update
  WS-->>C1: MESSAGE_SAVE_ACK ("saving")
  WS->>DB: Debounced upsert DocumentState
  WS-->>C1: MESSAGE_SAVE_ACK ("saved")
```

### Protocol Message Types
- `0` (`MESSAGE_SYNC`): Standard `y-protocols/sync` (`SyncStep1`, `SyncStep2`, `Update`).
- `1` (`MESSAGE_AWARENESS`): Ephemeral `y-protocols/awareness` cursor positions, text selections, and collaborator identity.
- `3` (`MESSAGE_SAVE_ACK`): Optional server-to-client persistence confirmation (`saving` / `saved` / `error`) enabled when the client sends `?capabilities=save-ack`.

---

## 4. Concurrency Handling (Why Yjs CRDT?)

In a naive REST architecture, two users saving simultaneously overwrite each other (`Last-Write-Wins`). With **Operational Transformation (OT)**, concurrent edits must pass through a central transformation server that rewrites character indices—complex to scale and brittle when clients go offline.

**Yjs (YATA CRDT)** assigns every inserted character/element a globally unique ID `(clientId, clock)` and left/right origin pointers:
- Concurrent edits at different positions merge without conflict.
- Concurrent edits at the exact same offset resolve deterministically across all replicas using `clientId` tie-breaking.
- Updates are **commutative, associative, and idempotent**, meaning offline edits cached in IndexedDB merge cleanly upon reconnection.

---

## 5. Data Persistence & Failure Recovery

- **Binary State (`DocumentState.yjsState`)**: Stores the full CRDT structure (including tombstones and history metadata needed for future merges) rather than lossy plain Markdown alone.
- **Dual-format Storage**: `Document.contentMarkdown` is synced periodically for dashboard search, snippets, and fast version previews, while `DocumentState.yjsState` is the authoritative CRDT source of truth.
- **Crash & Disconnect Recovery**:
  - **Client tab crash / network drop**: Unsynced updates remain in `y-indexeddb`. On reconnect, `SyncStep1`/`SyncStep2` exchanges only missing state vectors. Meanwhile, the server's 20s ping/pong heartbeat removes dead sockets and cleans up stale awareness cursors.
  - **Last client leaves**: `RoomManager` flushes any pending debounced write immediately before freeing the in-memory `Y.Doc`.
  - **Graceful server shutdown**: `SIGINT`/`SIGTERM` triggers `roomManager.shutdown()`, flushing all active rooms to PostgreSQL.
  - **Hard server crash**: At most the `maxWait` window (`<= 5 seconds`) of un-flushed edits on the server could be missing from PostgreSQL, and connected clients automatically re-upload those missing operations via `SyncStep1`/`SyncStep2` when they reconnect!

---

## 6. Security Model

1. **Zero Trust on Client Identity**: WebSocket upgrades verify either the signed `ws-token` + active `Session` row or the HTTP-only cookie in PostgreSQL.
2. **Server-side Viewer Enforcement**: `roomManager.ts` peeks at the `y-protocols/sync` subtype on every incoming frame and rejects `SyncStep2` (`1`) and `Update` (`2`) messages from `VIEWER` connections.
3. **XSS Prevention**: Markdown previews render via `react-markdown` + `remark-gfm` + `rehype-sanitize` (virtual DOM AST sanitization, no raw `dangerouslySetInnerHTML`), and HTML-to-TipTap conversions pass through `DOMPurify`.
4. **Auth Hardening**: `bcryptjs` (cost 12), SHA-256 hashed session tokens in DB, `helmet` security headers, strict CORS origin allowlist, and rate limiting on `/api/auth/login` and `/api/auth/register`.

---

## 7. Scaling Strategy & Trade-offs

### Current Scope (Single Collaboration Instance)
The current `collaboration-server` holds active `Y.Doc` rooms in process memory (`Map<string, Room>`). This easily supports hundreds of concurrent documents and collaborators on a single Node.js instance, **but cannot be scaled horizontally across multiple replicas without cross-node coordination**.

### Scaling to 100,000+ Concurrent Users
To scale SyncWrite for millions of users:
1. **Consistent Hashing / Sticky Room Routing**: Route all WebSocket connections for `documentId` to the same collaboration pod (e.g., via Envoy/NGINX consistent hashing on URL path `/documents/:id`).
2. **Redis Pub/Sub Backplane**: Publish Yjs updates and awareness events to Redis channels (`doc:${documentId}`) so even if clients connect to different pods during failover/rebalancing, updates cross pods in `<5 ms`.
3. **Incremental Update Log + Periodic Compaction**: Instead of re-encoding the entire `Y.Doc` on every save, append small incremental updates to an append-only `DocumentUpdate` log (or Kafka/Redis Stream) and compact/snapshot them asynchronously into `DocumentState`.
4. **Read Replicas & Connection Pooling**: Use PgBouncer in front of PostgreSQL and read replicas for dashboard search queries.
5. **Sharded Storage**: Partition `DocumentState` and `DocumentVersion` by `documentId` hash or archive inactive document states to object storage (S3/GCS) after inactivity.
