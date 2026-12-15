# SyncWrite — Real-time Collaborative Markdown Editor

SyncWrite is a production-quality, Google Docs-inspired collaborative Markdown editor built with **Next.js (App Router)**, **TipTap (ProseMirror)**, **Yjs CRDTs**, **WebSockets**, **Express**, and **PostgreSQL (Prisma ORM)**.

Multiple authenticated users can create, share, and simultaneously edit Markdown documents in real time with live collaborator cursors, presence indicators, conflict-free CRDT merging, durable PostgreSQL persistence, sanitized Markdown preview, and version history.

---

## 1. Project Overview

Modern collaborative editors face a hard distributed-systems problem: when multiple users type in the same document concurrently over unreliable networks, naive last-write-wins REST updates overwrite work and corrupt state. SyncWrite solves this by separating **document metadata & authorization** (REST API + PostgreSQL) from **real-time content synchronization** (Yjs CRDT + WebSocket collaboration server).

---

## 2. Features

- **Authentication & Sessions**: Secure registration, login, bcrypt password hashing (12 rounds), HTTP-only session cookies (SHA-256 hashed in PostgreSQL), rate-limited auth endpoints, and protected routes.
- **Professional SaaS Dashboard**: Home, My Documents, Shared with Me, Starred, Recent, Trash, and Profile/Settings views with search, sort, Grid/List toggle, and loading/empty/error states.
- **Real-time CRDT Collaboration**: Concurrent multi-user editing via Yjs (`Y.Doc` + `y-websocket`), ensuring deterministic convergence without overwriting concurrent edits.
- **Live Cursors & Presence**: Yjs Awareness protocol displays each collaborator's cursor position, selection highlight, name label, consistent color, and online avatar stack.
- **Connection & Save Indicators**: Clear `Connecting` / `Connected` / `Reconnecting` / `Offline` connection badges and real server-acknowledged `Saving...` / `Saved` / `Offline` / `Save failed` indicators.
- **Rich Formatting + Markdown**: TipTap toolbar (Headings, Bold, Italic, Underline, Strikethrough, Inline Code, Lists, Checklists, Blockquote, Code Block, Links, Horizontal Rule, Undo/Redo) plus Markdown input shortcuts.
- **Editor, Split, and Preview Modes**: Switch seamlessly between Editor, side-by-side Split, and XSS-sanitized GFM Markdown Preview (`react-markdown` + `remark-gfm` + `rehype-sanitize`).
- **Role-Based Document Sharing**: Invite collaborators by email (`EDITOR` or `VIEWER`), update/revoke roles, and toggle owner-controlled link sharing (`PRIVATE`, `VIEWER`, `EDITOR`) with token regeneration.
- **Version History**: Create manual checkpoints, preview historical snapshots safely, and restore any prior version (creating a new restoration snapshot without destroying history).

---

## 3. Screenshots

> Add your screenshots to `docs/screenshots/` and link them below:
>
> 1. Start the app (`npm run dev`) and open `http://localhost:3000`.
> 2. Capture screenshots of the Dashboard, Collaborative Editor with two cursors, Split Markdown Preview, and Version History drawer.
> 3. Save them under `docs/screenshots/` as `dashboard.png`, `editor-collab.png`, `markdown-split.png`, and `version-history.png`.

```markdown
![SyncWrite Dashboard](docs/screenshots/dashboard.png)
![Real-time Collaboration & Live Cursors](docs/screenshots/editor-collab.png)
![Split Markdown Preview](docs/screenshots/markdown-split.png)
```

---

## 4. Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons, Framer Motion, Zustand |
| Rich Text & CRDT | TipTap (ProseMirror), Yjs, `y-websocket`, `y-protocols`, `y-indexeddb` |
| Markdown | `marked`, `turndown`, `turndown-plugin-gfm`, `dompurify`, `react-markdown`, `remark-gfm`, `rehype-sanitize` |
| Backend API | Node.js, Express, TypeScript, Zod, Helmet, CORS, `express-rate-limit` |
| Real-time Server | Dedicated WebSocket server (`ws`, `y-protocols/sync`, `y-protocols/awareness`, `lib0`) |
| Database & ORM | PostgreSQL 17, Prisma ORM |
| Testing | Vitest, Supertest, Playwright |

---

## 5. Architecture Diagram

```mermaid
flowchart LR
  A["Browser A (Next.js + TipTap + Yjs)"] <-->|"WS Binary (Sync & Awareness)"| WS["Collaboration Server (:1234)"]
  B["Browser B (Next.js + TipTap + Yjs)"] <-->|"WS Binary (Sync & Awareness)"| WS
  A <-->|"REST JSON + HTTP-only Cookie"| API["Express REST API (:4000)"]
  B <-->|"REST JSON + HTTP-only Cookie"| API
  WS -->|"Debounced Yjs Binary State"| DB[("PostgreSQL (:5432)")]
  API -->|"Users, Sessions, Docs, Permissions, Versions"| DB
```

---

## 6. Project Folder Structure

```text
syncwrite/
├── backend/                  # Express REST API & Prisma schema
│   ├── prisma/
│   │   ├── schema.prisma     # PostgreSQL data model
│   │   ├── migrations/       # SQL migrations
│   │   └── seed.ts           # Demo accounts & sample documents
│   ├── src/
│   │   ├── config/           # Environment & Prisma singleton
│   │   ├── controllers/      # Route handlers
│   │   ├── middleware/       # Auth, Zod validation, rate limiting, error handling
│   │   ├── routes/           # /api/auth, /api/documents, /api/users, /api/health
│   │   ├── services/         # Business logic
│   │   └── utils/            # Password hashing, session tokens, permissions
│   └── tests/                # Supertest API integration tests
├── collaboration-server/     # Dedicated Yjs WebSocket server
│   ├── src/
│   │   ├── auth.ts           # HTTP upgrade JWT/cookie + live DB permission check
│   │   ├── persistence.ts    # Load/save binary Yjs state in PostgreSQL
│   │   ├── roomManager.ts    # In-memory Y.Doc rooms, debounced flush, heartbeat
│   │   └── server.ts         # HTTP + WebSocket server entrypoint
│   └── tests/                # Multi-client CRDT convergence & auth tests
├── frontend/                 # Next.js App Router UI
│   ├── src/
│   │   ├── app/              # Landing, auth, dashboard/*, documents/[id]
│   │   ├── components/       # UI primitives, dashboard, editor, collaboration
│   │   ├── lib/              # API client, bidirectional Markdown helpers
│   │   ├── store/            # Zustand auth & toast stores
│   │   └── types/            # Shared TypeScript interfaces
│   └── tests/e2e/            # Playwright multi-browser E2E tests
├── docs/
│   ├── SYSTEM_DESIGN.md
│   └── INTERVIEW_QUESTIONS.md
├── scripts/
│   └── pg-local.ps1          # Local Windows PostgreSQL 17 cluster helper
├── docker-compose.yml        # PostgreSQL 17 + optional Redis
├── .env.example
└── package.json              # Root orchestration scripts
```

---

## 7. Database Schema Explanation

Defined in [schema.prisma](file:///c:/Users/sanjay%20raj/PROJECTS/syncwrite/backend/prisma/schema.prisma):

- **`User`**: Stores `id`, `name`, `email` (unique), `passwordHash`, `avatarColor`, timestamps.
- **`Session`**: Stores SHA-256 `tokenHash`, `userId`, `expiresAt`, metadata for revocable HTTP-only cookie sessions.
- **`Document`**: Stores `title`, `ownerId`, `lastEditedById`, `contentMarkdown`, `linkAccess` (`PRIVATE` | `VIEWER` | `EDITOR`), `shareToken`, `isTrashed`, timestamps.
- **`DocumentStar`**: Per-user starring join table (`@@unique([documentId, userId])`) so starring is personal to each user.
- **`DocumentPermission`**: Explicit email/user invitations (`VIEWER` | `EDITOR`), supporting invitations even before a collaborator creates an account.
- **`DocumentState`**: Stores binary `yjsState` (`Bytes`) and `stateVersion` per document (`documentId` unique).
- **`DocumentVersion`**: Append-only snapshots storing `title`, `contentMarkdown`, optional `yjsState`, `label`, and `createdById`.

---

## 8. Authentication Flow

1. **Register / Login**: Backend validates input with Zod, hashes/verifies passwords using `bcryptjs`, generates a 32-byte random session token, stores its SHA-256 hash in `Session`, and sets an `httpOnly`, `sameSite=lax` cookie (`syncwrite_session`).
2. **REST Authorization**: `requireAuth` middleware validates the session cookie against PostgreSQL on every protected request. `resolveDocumentAccess` verifies `OWNER`, `EDITOR`, or `VIEWER` permissions (or valid `shareToken` when `linkAccess !== PRIVATE`).
3. **WebSocket Authentication**: Before opening a WebSocket room, the frontend requests a short-lived signed ticket from `GET /api/auth/ws-token` (or passes the session cookie). During the HTTP `upgrade` handshake, `collaboration-server/src/auth.ts` verifies both the session and live document permissions in PostgreSQL before upgrading the socket.

---

## 9. Real-time Collaboration Flow & CRDTs

- **Why CRDT (Yjs)?**: Unlike Operational Transformation (OT), which requires a central server to sequentially transform indices for every concurrent edit, Yjs Conflict-Free Replicated Data Types assign globally unique item IDs `(clientID, clock)` to every character/node. Concurrent updates commute and converge identically regardless of message arrival order.
- **Sync Protocol**: On join, client and server exchange `SyncStep1` (state vector) and `SyncStep2` (missing updates) so late joiners and reconnecting clients receive only missing deltas.
- **Server-side Viewer Enforcement**: Even if a `VIEWER` sends a crafted `SyncStep2` or `Update` frame over a raw WebSocket, `roomManager.ts` inspects the sync subtype and discards mutations from `VIEWER` connections.

---

## 10. Auto-Save & Persistence

1. Edits broadcast immediately across connected peers in the room (`RoomManager`).
2. Every mutation schedules a debounced persistence job (`1,200 ms` debounce, `5,000 ms` max wait) in `collaboration-server/src/persistence.ts`.
3. `Y.encodeStateAsUpdate(ydoc)` writes compact binary state into `DocumentState` inside a Prisma transaction and updates `Document.updatedAt`.
4. The server sends a binary Save Acknowledgment (`MESSAGE_SAVE_ACK`) back to clients so the UI displays real `Saving...` -> `Saved` status.
5. On room drain (last client leaves) or server shutdown, pending updates flush immediately to PostgreSQL. `y-indexeddb` provides secondary client-side offline recovery.

---

## 11. Presence & Cursor Synchronization

- Each client sets its authenticated profile (`name`, `color`, `id`) in `provider.awareness`.
- TipTap's `CollaborationCursor` extension renders live carets and selection ranges labeled with the collaborator's name.
- A 20-second server WebSocket ping/pong heartbeat detects crashed or disconnected tabs and removes their stale awareness states automatically.

---

## 12. API Documentation

Base URL: `http://localhost:4000`

### Auth
- `POST /api/auth/register` — Register user (`name`, `email`, `password`)
- `POST /api/auth/login` — Authenticate user (`email`, `password`)
- `POST /api/auth/logout` — Revoke current session cookie
- `GET /api/auth/me` — Get current authenticated user
- `GET /api/auth/ws-token` — Issue short-lived WebSocket authentication ticket

### Documents
- `GET /api/documents?filter=all|owned|shared|starred|recent|trashed&search=&sort=updatedAt|createdAt|title`
- `POST /api/documents` — Create document (`title`, `contentMarkdown`)
- `GET /api/documents/:id?share=` — Fetch document metadata & effective role
- `PATCH /api/documents/:id` — Update title, star status, trash status, `linkAccess`, or `contentMarkdown`
- `DELETE /api/documents/:id?permanent=true|false` — Move to trash or delete permanently

### Sharing & Permissions
- `GET /api/documents/:id/permissions` — List owner, link settings, and invited collaborators
- `POST /api/documents/:id/share` — Invite by email/role, update `linkAccess`, or regenerate `shareToken`
- `PATCH /api/documents/:id/permissions/:permissionId` — Change collaborator role
- `DELETE /api/documents/:id/share/:permissionId` — Revoke collaborator access

### Version History
- `GET /api/documents/:id/versions` — List saved versions
- `POST /api/documents/:id/versions` — Create manual checkpoint
- `POST /api/documents/:id/versions/:versionId/restore` — Restore version (appends a new snapshot)

### User Profile
- `GET /api/users/me` — Get profile and document counts
- `PATCH /api/users/me` — Update display name, cursor color, or password

---

## 13. Environment Variables

Copy `.env.example` to `.env` and adjust values as needed:

- `DATABASE_URL`: PostgreSQL connection string (`postgresql://syncwrite:syncwrite_dev_password@localhost:5432/syncwrite?schema=public`)
- `REDIS_URL`: Optional Redis URL for future horizontal pub/sub scaling
- `JWT_SECRET`: Secret for session signing
- `WS_TOKEN_SECRET`: Secret for WebSocket ticket signing
- `COOKIE_NAME`: HTTP-only cookie name (`syncwrite_session`)
- `SESSION_TTL_DAYS`: Session lifetime in days (`7`)
- `BACKEND_PORT`: Express API port (`4000`)
- `COLLAB_PORT`: WebSocket collaboration server port (`1234`)
- `FRONTEND_URL`: Allowed CORS origin (`http://localhost:3000`)
- `NEXT_PUBLIC_API_URL`: Backend URL for browser (`http://localhost:4000`)
- `NEXT_PUBLIC_COLLAB_URL`: WebSocket URL for browser (`ws://localhost:1234`)

---

## 14. Installation & Startup Instructions

### Option A: Using Docker Compose for PostgreSQL
```bash
cp .env.example .env
docker compose up -d postgres
npm run install:all
```

### Option B: Using Local PostgreSQL 17 on Windows (without Docker)
```powershell
powershell -ExecutionPolicy Bypass -File scripts/pg-local.ps1 start
npm run install:all
```
> Note: `scripts/pg-local.ps1` starts an isolated cluster on port `5433` by default so it won't conflict with an existing system PostgreSQL service on `5432`. If you use Option B, set `DATABASE_URL` port in `.env` to `5433`.

### Database Migrations & Seed Data
```bash
npm run db:generate
npm --prefix collaboration-server run prisma:generate
npm run db:deploy
npm run db:seed
```

Seeded demo accounts (password `Password123!`):
- `alice@syncwrite.dev` (Owner)
- `bob@syncwrite.dev` (Collaborator / Editor)

### Start All Services (Single Command)
```bash
npm run dev
```
- Frontend: `http://localhost:3000`
- Backend REST API: `http://localhost:4000`
- Collaboration WebSocket Server: `ws://localhost:1234`

### Production Build & Start
```bash
npm run build
npm run start
```

---

## 15. Testing Instructions

```bash
# Backend REST API & authorization tests
npm run test:backend

# Collaboration server CRDT convergence, persistence, & auth tests
npm run test:collab

# End-to-end multi-browser Playwright tests (with app running)
npm run test:e2e
```

---

## 16. Known Limitations & Future Improvements

- **Single Collaboration Node**: Rooms currently reside in one `collaboration-server` process memory. Multi-instance horizontal scaling requires sticky routing or Redis Pub/Sub synchronization (documented in `docs/SYSTEM_DESIGN.md`).
- **Offline Queue Limits**: While `y-indexeddb` caches edits locally in the browser during disconnects, long-running offline sessions do not enforce server-side role revocation until the client reconnects.
- **Future Improvements**: Redis Pub/Sub room adapter, periodic background Yjs state compaction, inline comments/threads, and S3 image uploads.
