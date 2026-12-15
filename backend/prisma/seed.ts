import dotenv from "dotenv";
import path from "path";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("Password123!", 12);

  const alice = await prisma.user.upsert({
    where: { email: "alice@syncwrite.dev" },
    update: {},
    create: {
      name: "Alice Johnson",
      email: "alice@syncwrite.dev",
      passwordHash,
      avatarColor: "#2563EB",
    },
  });

  const bob = await prisma.user.upsert({
    where: { email: "bob@syncwrite.dev" },
    update: {},
    create: {
      name: "Bob Chen",
      email: "bob@syncwrite.dev",
      passwordHash,
      avatarColor: "#059669",
    },
  });

  const existingDocs = await prisma.document.count({ where: { ownerId: alice.id } });
  if (existingDocs === 0) {
    const welcomeMarkdown = `# Welcome to SyncWrite

SyncWrite is a **real-time collaborative Markdown editor** powered by **Yjs CRDTs**, TipTap/ProseMirror, and PostgreSQL.

## What makes it special?

- **Conflict-Free Concurrent Editing**: Multiple collaborators can edit the same paragraph simultaneously without overwriting each other's work.
- **Live Cursors & Presence**: See collaborator cursors, text selections, and online status in real time via the Yjs Awareness protocol.
- **Automatic Persistence**: Document state is incrementally encoded and persisted to PostgreSQL.
- **Markdown Preview & Versioning**: Switch between rich editing, split view, and sanitized Markdown preview, or restore earlier snapshots anytime.

> Try opening this document in two browser windows logged in as Alice (\`alice@syncwrite.dev\`) and Bob (\`bob@syncwrite.dev\`) to test live collaboration!

\`\`\`typescript
// Conflict-free CRDT state synchronization
const ydoc = new Y.Doc();
const provider = new WebsocketProvider(COLLAB_URL, documentId, ydoc);
\`\`\`
`;

    const rfcMarkdown = `# Architecture RFC: Distributed Collaboration Engine

## 1. Overview
This document outlines the design of SyncWrite's real-time synchronization layer.

## 2. Key Decisions
- [x] Use Yjs CRDT over Operational Transformation (OT)
- [x] Authenticate WebSocket upgrades via HTTP-only sessions and signed room tickets
- [ ] Add Redis Pub/Sub adapter for multi-region collaboration pods

## 3. Latency Targets
| Operation | Target P95 |
| --- | --- |
| Keystroke broadcast | < 35 ms |
| Debounced DB persistence | 1,500 ms |
`;

    const doc1 = await prisma.document.create({
      data: {
        title: "Welcome to SyncWrite",
        ownerId: alice.id,
        lastEditedById: alice.id,
        contentMarkdown: welcomeMarkdown,
        linkAccess: "VIEWER",
        permissions: {
          create: {
            userId: bob.id,
            invitedEmail: bob.email,
            role: "EDITOR",
          },
        },
        versions: {
          create: {
            createdById: alice.id,
            label: "Initial version",
            title: "Welcome to SyncWrite",
            contentMarkdown: welcomeMarkdown,
          },
        },
        stars: {
          create: {
            userId: alice.id,
          },
        },
      },
    });

    await prisma.document.create({
      data: {
        title: "Architecture RFC: Collaboration Engine",
        ownerId: alice.id,
        lastEditedById: bob.id,
        contentMarkdown: rfcMarkdown,
        permissions: {
          create: {
            userId: bob.id,
            invitedEmail: bob.email,
            role: "EDITOR",
          },
        },
        versions: {
          create: {
            createdById: alice.id,
            label: "Draft v1",
            title: "Architecture RFC: Collaboration Engine",
            contentMarkdown: rfcMarkdown,
          },
        },
      },
    });

    console.log(`Seeded demo users (alice@syncwrite.dev / bob@syncwrite.dev) and doc ${doc1.id}`);
  } else {
    console.log("Seed data already exists, skipping document creation.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
