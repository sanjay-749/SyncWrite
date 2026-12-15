# SyncWrite — Technical Interview Questions & Answers

Below are 22 project-specific engineering interview questions grounded directly in SyncWrite's actual implementation.

---

### 1. Why did you choose Yjs instead of simple REST polling or WebSocket JSON snapshots?
Sending full document snapshots on every edit creates race conditions (Last-Write-Wins destroys concurrent edits), wastes bandwidth, and causes cursor jumps. Yjs encodes incremental binary CRDT deltas so concurrent edits at different or identical positions merge deterministically without data loss, while keeping payloads to a few bytes per keystroke.

### 2. What is a CRDT, and how does Yjs implement it?
A Conflict-Free Replicated Data Type (CRDT) is a data structure that guarantees strong eventual consistency across distributed replicas without requiring central coordination locks. Yjs uses the YATA (Yet Another Transformation Approach) sequence CRDT: each inserted item carries an immutable `(clientID, clock)` ID and references to its left and right neighbors at insertion time, allowing concurrent insertions to sort deterministically on every peer.

### 3. CRDT vs. Operational Transformation (OT): why choose CRDT here?
OT (used historically by Google Docs) requires a central server to transform every operation's index against concurrent operations in strict order. While OT has smaller metadata overhead for huge documents, CRDTs like Yjs allow peer-friendly, offline-capable merging (`y-indexeddb`) where operations are commutative and idempotent, drastically simplifying server state management and reconnection logic.

### 4. How are concurrent edits in the exact same sentence resolved?
When User A and User B insert text at the same index concurrently, both characters share the same `origin` pointer. Yjs resolves the tie deterministically using the clients' unique integer `clientID`s (and origin ordering rules), ensuring Browser A, Browser B, and the collaboration server arrive at the exact same final character sequence.

### 5. How do live collaborator cursors and selections work?
SyncWrite uses the **Yjs Awareness protocol** (`y-protocols/awareness`) combined with TipTap's `CollaborationCursor`. Cursor positions are stored as relative Yjs positions (anchored to CRDT item IDs rather than raw integer offsets), so when User A types above User B's cursor, User B's cursor shifts automatically without jumping or desynchronizing.

### 6. How do you remove stale collaborator cursors if a user closes their laptop or loses Wi-Fi?
In `collaboration-server/src/roomManager.ts`, the server tracks which Awareness `clientID`s each WebSocket connection controls (`controlledIds`) and runs a 20-second `ping`/`pong` heartbeat (`sweepStaleConnections`). If a socket misses a heartbeat or closes, the server terminates it and calls `awarenessProtocol.removeAwarenessStates(...)`, immediately clearing the offline user's cursor and avatar from all remaining peers.

### 7. Why did you separate `backend` (Express) and `collaboration-server` (WebSocket)?
REST endpoints (authentication, search, sharing, version snapshots) are stateless request-response workloads, whereas WebSocket collaboration is stateful and long-lived (`Y.Doc` rooms in memory). Separating them allows independent scaling, prevents long-running WebSocket connections from starving HTTP worker pools, and keeps failure domains isolated.

### 8. How do you authenticate WebSocket connections without trusting client-supplied user IDs?
Before opening a WebSocket, the frontend fetches a short-lived signed ticket (`GET /api/auth/ws-token`), or sends the HTTP-only `syncwrite_session` cookie on the upgrade request. During `httpServer.on("upgrade")` in `collaboration-server/src/auth.ts`, the server verifies the signature, checks the `Session` row in PostgreSQL, and queries `Document` + `DocumentPermission` to compute the user's live role (`OWNER`, `EDITOR`, `VIEWER`).

### 9. Why handle WebSocket authentication in `httpServer.on("upgrade")` instead of `wss.on("connection")`?
Because `y-websocket` clients immediately send binary `SyncStep1` frames as soon as the WebSocket opens. If authentication awaited a database query inside `wss.on("connection")`, early incoming frames could arrive before message listeners are attached or before unauthorized sockets are rejected. Authenticating during `upgrade` rejects unauthorized clients at the HTTP layer (`401`/`403`) before any WebSocket frames flow.

### 10. How do you prevent a `VIEWER` from modifying a document by sending forged WebSocket frames?
Setting TipTap's `editable: false` on the frontend is only UX. On the server (`roomManager.ts`), every `MESSAGE_SYNC` frame is peeked before `syncProtocol.readSyncMessage`: if the user's role is `VIEWER` and the sync subtype is `SyncStep2` (`1`) or `Update` (`2`), the server drops the message so the room's `Y.Doc` cannot be mutated.

### 11. How does auto-save work without hammering PostgreSQL on every keystroke?
`roomManager.ts` debounces persistence per room (`1,200 ms` after the last edit) with a `5,000 ms` `maxWait` cap so continuous typing still flushes at least every 5 seconds. It saves the compact binary `Y.encodeStateAsUpdate(ydoc)` into `DocumentState` via a single upsert transaction and broadcasts a `MESSAGE_SAVE_ACK` frame so the UI displays genuine `Saving...` -> `Saved` feedback.

### 12. Why store `DocumentState.yjsState` as `Bytes` alongside `Document.contentMarkdown`?
Markdown alone cannot preserve Yjs CRDT item IDs, clock vectors, and tombstones required to merge future offline or concurrent edits cleanly. Storing `yjsState` (`Bytes`) preserves lossless CRDT state across server restarts, while syncing `contentMarkdown` supports fast full-text search, dashboard snippets, and version previews without running headless ProseMirror on the backend.

### 13. How does reconnection work if a client temporarily loses internet access?
`y-websocket` automatically attempts exponential-backoff reconnection, while `y-indexeddb` persists unpushed local edits in the browser's IndexedDB. Once reconnected, client and server exchange `SyncStep1` state vectors and `SyncStep2` missing updates—sending only the delta neither side has—so edits made offline merge cleanly with edits made online by teammates.

### 14. What happens if the collaboration server crashes mid-session?
On graceful shutdown (`SIGINT`/`SIGTERM`), `roomManager.shutdown()` flushes all active rooms to PostgreSQL. On an unexpected crash, at most the un-flushed debounce window (`<= 5 seconds`) is missing from PostgreSQL. When connected browsers automatically reconnect to the restarted server, their in-memory `Y.Doc`s still hold those updates and immediately re-sync them to the server via `SyncStep1`/`SyncStep2`.

### 15. How is version history implemented, and why is restore non-destructive?
Versions are stored in `DocumentVersion` separately from the live Yjs update stream. When a user restores a historical version via `POST /api/documents/:id/versions/:versionId/restore`, the backend appends a *new* restoration snapshot rather than deleting newer versions, updates the document record, and the client applies the restored content into the live `Y.Doc` so all online collaborators see the restoration in real time.

### 16. How do you prevent XSS when rendering user-authored Markdown?
In `MarkdownPreview.tsx` and `VersionHistoryPanel.tsx`, Markdown is rendered into React elements using `react-markdown` with `remark-gfm` and `rehype-sanitize`—never `dangerouslySetInnerHTML`. When converting Markdown back into HTML for TipTap (`lib/markdown.ts`), the output is sanitized with `DOMPurify` before entering ProseMirror.

### 17. How are document stars modeled in the database, and why not a boolean column on `Document`?
Stars use a separate `DocumentStar` join table (`@@unique([documentId, userId])`). A single boolean on `Document` would cause Alice starring a shared document to star it for Bob too. A join table makes starring personal per user while remaining efficient to query.

### 18. How do email invitations work if the invited colleague hasn't signed up yet?
`DocumentPermission` stores `invitedEmail` (lowercased) and a nullable `userId`. When an owner invites an unregistered email, the permission row is saved immediately. Upon registration or login (`authService.ts`), SyncWrite automatically links any `DocumentPermission` rows matching the user's verified email to their new `userId`.

### 19. How would you scale the collaboration server to multiple instances?
Currently, rooms live in single-process memory (`Map<string, Room>`). To scale horizontally, I would add sticky routing by `documentId` (consistent hashing) so peers in the same document hit the same pod, paired with a **Redis Pub/Sub adapter** so pods exchange Yjs updates and awareness across instances during rolling deployments or failover.

### 20. How would you handle 100,000+ concurrent users or very large documents?
1) Move from full `Y.encodeStateAsUpdate` upserts to an **append-only update log** (`DocumentUpdate`) with asynchronous background compaction into `DocumentState`.
2) Add **Redis Pub/Sub** and horizontal auto-scaling of collaboration pods.
3) Put **PgBouncer** and read replicas in front of PostgreSQL.
4) Offload cold `DocumentState` blobs to object storage and archive inactive rooms aggressively.

### 21. Why disable TipTap's built-in `history` extension when using Yjs?
TipTap's default ProseMirror history tracks linear local undo stacks, which break when remote collaborators edit nearby text (undoing can corrupt or revert someone else's edits). Disabling `StarterKit({ history: false })` lets `@tiptap/extension-collaboration` use `y-prosemirror`'s `Y.UndoManager`, which tracks only the current user's own operations and undoes them safely in CRDT space.

### 22. What are the honest limitations of the current implementation?
1) Single-node in-memory collaboration rooms (Redis Pub/Sub is documented as the next scaling step, not active by default).
2) Very large documents over months of heavy editing would eventually benefit from Yjs tombstone garbage-collection / compaction jobs.
3) Offline edits cached in `y-indexeddb` while disconnected are synced on reconnect only if the user's permission has not been revoked in the meantime.
