import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";

const app = createApp();

describe("SyncWrite Backend REST API", () => {
  const testPrefix = `test_${Date.now()}`;
  const aliceEmail = `${testPrefix}_alice@example.com`;
  const bobEmail = `${testPrefix}_bob@example.com`;
  const carolEmail = `${testPrefix}_carol@example.com`;
  const password = "Password123!";

  let aliceCookies: string[] = [];
  let bobCookies: string[] = [];
  let carolCookies: string[] = [];
  let docId = "";
  let bobPermissionId = "";
  let shareToken = "";
  let firstVersionId = "";

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: [aliceEmail, bobEmail, carolEmail] } },
    });
    await prisma.$disconnect();
  });

  it("registers Alice, Bob, and Carol and rejects duplicate email", async () => {
    const resA = await request(app)
      .post("/api/auth/register")
      .send({ name: "Alice Test", email: aliceEmail, password });
    expect(resA.status).toBe(201);
    expect(resA.body.data.user.email).toBe(aliceEmail);
    expect(resA.body.data.user.passwordHash).toBeUndefined();
    aliceCookies = resA.headers["set-cookie"] as unknown as string[];

    const dup = await request(app)
      .post("/api/auth/register")
      .send({ name: "Alice Dup", email: aliceEmail, password });
    expect(dup.status).toBe(409);

    const resB = await request(app)
      .post("/api/auth/register")
      .send({ name: "Bob Test", email: bobEmail, password });
    expect(resB.status).toBe(201);
    bobCookies = resB.headers["set-cookie"] as unknown as string[];

    const resC = await request(app)
      .post("/api/auth/register")
      .send({ name: "Carol Test", email: carolEmail, password });
    expect(resC.status).toBe(201);
    carolCookies = resC.headers["set-cookie"] as unknown as string[];
  });

  it("rejects unauthenticated requests and supports login + me", async () => {
    const unauth = await request(app).get("/api/documents");
    expect(unauth.status).toBe(401);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: aliceEmail, password });
    expect(loginRes.status).toBe(200);
    aliceCookies = loginRes.headers["set-cookie"] as unknown as string[];

    const meRes = await request(app).get("/api/auth/me").set("Cookie", aliceCookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(aliceEmail);
  });

  it("creates, lists, renames, and stars a document", async () => {
    const createRes = await request(app)
      .post("/api/documents")
      .set("Cookie", aliceCookies)
      .send({ title: "Design Spec", contentMarkdown: "# Initial Spec\n\nHello world" });
    expect(createRes.status).toBe(201);
    docId = createRes.body.data.document.id;
    shareToken = createRes.body.data.document.shareToken;
    expect(docId).toBeTruthy();

    const listRes = await request(app)
      .get("/api/documents?search=Design")
      .set("Cookie", aliceCookies);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.documents.some((d: { id: string }) => d.id === docId)).toBe(true);

    const patchRes = await request(app)
      .patch(`/api/documents/${docId}`)
      .set("Cookie", aliceCookies)
      .send({ title: "Design Spec v2", isStarred: true });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.document.title).toBe("Design Spec v2");
    expect(patchRes.body.data.document.isStarred).toBe(true);
  });

  it("blocks unauthorized users from accessing private documents", async () => {
    const bobGet = await request(app)
      .get(`/api/documents/${docId}`)
      .set("Cookie", bobCookies);
    expect(bobGet.status).toBe(403);
  });

  it("shares document with Bob as VIEWER, blocks edits, then upgrades to EDITOR", async () => {
    const shareRes = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set("Cookie", aliceCookies)
      .send({ email: bobEmail, role: "VIEWER" });
    expect(shareRes.status).toBe(200);
    bobPermissionId = shareRes.body.data.permissions[0].id;

    // Bob can read
    const bobRead = await request(app)
      .get(`/api/documents/${docId}`)
      .set("Cookie", bobCookies);
    expect(bobRead.status).toBe(200);
    expect(bobRead.body.data.document.effectiveRole).toBe("VIEWER");

    // Bob cannot edit title as VIEWER
    const bobEditFail = await request(app)
      .patch(`/api/documents/${docId}`)
      .set("Cookie", bobCookies)
      .send({ title: "Hacked Title" });
    expect(bobEditFail.status).toBe(403);

    // Upgrade Bob to EDITOR
    const upgradeRes = await request(app)
      .patch(`/api/documents/${docId}/permissions/${bobPermissionId}`)
      .set("Cookie", aliceCookies)
      .send({ role: "EDITOR" });
    expect(upgradeRes.status).toBe(200);

    const bobEditOk = await request(app)
      .patch(`/api/documents/${docId}`)
      .set("Cookie", bobCookies)
      .send({ title: "Collaborative Spec" });
    expect(bobEditOk.status).toBe(200);
    expect(bobEditOk.body.data.document.title).toBe("Collaborative Spec");
  });

  it("supports controlled link sharing and revocation", async () => {
    // Carol blocked while PRIVATE
    const carolBlocked = await request(app)
      .get(`/api/documents/${docId}?share=${shareToken}`)
      .set("Cookie", carolCookies);
    expect(carolBlocked.status).toBe(403);

    // Enable VIEWER link access
    await request(app)
      .post(`/api/documents/${docId}/share`)
      .set("Cookie", aliceCookies)
      .send({ linkAccess: "VIEWER" });

    const carolAllowed = await request(app)
      .get(`/api/documents/${docId}?share=${shareToken}`)
      .set("Cookie", carolCookies);
    expect(carolAllowed.status).toBe(200);
    expect(carolAllowed.body.data.document.effectiveRole).toBe("VIEWER");

    // Revoke Bob
    const revokeRes = await request(app)
      .delete(`/api/documents/${docId}/share/${bobPermissionId}`)
      .set("Cookie", aliceCookies);
    expect(revokeRes.status).toBe(200);

    const bobRevoked = await request(app)
      .get(`/api/documents/${docId}`)
      .set("Cookie", bobCookies);
    expect(bobRevoked.status).toBe(403);
  });

  it("creates and restores document versions without destroying history", async () => {
    const listBefore = await request(app)
      .get(`/api/documents/${docId}/versions`)
      .set("Cookie", aliceCookies);
    expect(listBefore.status).toBe(200);
    firstVersionId = listBefore.body.data.versions[0].id;

    const v2 = await request(app)
      .post(`/api/documents/${docId}/versions`)
      .set("Cookie", aliceCookies)
      .send({ label: "Updated draft", title: "Collaborative Spec", contentMarkdown: "# Updated Content" });
    expect(v2.status).toBe(201);

    const restore = await request(app)
      .post(`/api/documents/${docId}/versions/${firstVersionId}/restore`)
      .set("Cookie", aliceCookies);
    expect(restore.status).toBe(200);
    expect(restore.body.data.restoredContentMarkdown).toContain("# Initial Spec");

    const listAfter = await request(app)
      .get(`/api/documents/${docId}/versions`)
      .set("Cookie", aliceCookies);
    expect(listAfter.body.data.versions.length).toBe(3);
  });

  it("deletes document (trash then permanent)", async () => {
    const softDel = await request(app)
      .delete(`/api/documents/${docId}`)
      .set("Cookie", aliceCookies);
    expect(softDel.status).toBe(200);
    expect(softDel.body.data.permanent).toBe(false);

    const permDel = await request(app)
      .delete(`/api/documents/${docId}?permanent=true`)
      .set("Cookie", aliceCookies);
    expect(permDel.status).toBe(200);
    expect(permDel.body.data.permanent).toBe(true);
  });
});
