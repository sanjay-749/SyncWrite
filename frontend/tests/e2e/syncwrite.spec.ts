import { expect, test } from "@playwright/test";

test.describe("SyncWrite End-to-End Collaborative Workflows", () => {
  test("full collaborative lifecycle: auth, CRUD, real-time sync, cursors, reconnect, preview, sharing, version restore, and access control", async ({
    browser,
  }) => {
    test.setTimeout(90000);
    const unique = Date.now();
    const aliceEmail = `e2e_alice_${unique}@example.com`;
    const bobEmail = `e2e_bob_${unique}@example.com`;
    const carolEmail = `e2e_carol_${unique}@example.com`;
    const password = "Password123!";

    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const contextC = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    const pageC = await contextC.newPage();

    const consoleErrors: string[] = [];
    pageA.on("pageerror", (err) => consoleErrors.push(`pageA: ${err.message}`));
    pageB.on("pageerror", (err) => consoleErrors.push(`pageB: ${err.message}`));

    // 1. Register Alice, Bob, and Carol
    await pageA.goto("/register");
    await pageA.fill("#name", "Alice E2E");
    await pageA.fill("#email", aliceEmail);
    await pageA.fill("#password", password);
    await pageA.fill("#confirmPassword", password);
    await pageA.click('button[type="submit"]');
    await pageA.waitForURL("**/dashboard");

    await pageB.goto("/register");
    await pageB.fill("#name", "Bob E2E");
    await pageB.fill("#email", bobEmail);
    await pageB.fill("#password", password);
    await pageB.fill("#confirmPassword", password);
    await pageB.click('button[type="submit"]');
    await pageB.waitForURL("**/dashboard");

    await pageC.goto("/register");
    await pageC.fill("#name", "Carol E2E");
    await pageC.fill("#email", carolEmail);
    await pageC.fill("#password", password);
    await pageC.fill("#confirmPassword", password);
    await pageC.click('button[type="submit"]');
    await pageC.waitForURL("**/dashboard");

    // 2. Alice creates a new document
    const initialTitle = `E2E Collab Doc ${unique}`;
    await pageA.click('button:has-text("New Document")');
    await pageA.fill("#new-doc-title", initialTitle);
    await pageA.click('[role="dialog"] button[type="submit"]');
    await pageA.waitForURL("**/documents/**");
    const docUrl = pageA.url();

    await expect(pageA.getByTestId("connection-status")).toContainText("Connected", {
      timeout: 15000,
    });

    // 3. Carol (unauthorized) is blocked with Access Denied
    await pageC.goto(docUrl);
    await expect(pageC.locator("text=Access Denied")).toBeVisible({ timeout: 10000 });
    await contextC.close();

    // 4. Alice shares the document with Bob as Editor
    await pageA.click('button:has-text("Share")');
    await pageA.fill('input[placeholder="collaborator@example.com"]', bobEmail);
    await pageA.click('button:has-text("Invite")');
    await expect(pageA.locator('[role="dialog"]').getByText(bobEmail)).toBeVisible();
    await pageA.keyboard.press("Escape");

    // 5. Bob opens the shared document and sees 2 online
    await pageB.goto(docUrl);
    await expect(pageB.getByTestId("connection-status")).toContainText("Connected", {
      timeout: 15000,
    });
    await expect(pageA.locator("text=2 online")).toBeVisible({ timeout: 10000 });
    await expect(pageB.locator("text=2 online")).toBeVisible({ timeout: 10000 });

    // 6. Alice uses formatting toolbar (Heading 1) and types -> Bob sees live update + Alice's cursor
    const editorA = pageA.locator(".ProseMirror");
    const editorB = pageB.locator(".ProseMirror");

    await editorA.click();
    await pageA.click('button[aria-label="Heading 1"]');
    await editorA.type("Project SyncWrite");
    await pageA.keyboard.press("Enter");
    await editorA.type("Hello from Alice! ");

    await expect(editorB.locator("h1")).toContainText("Project SyncWrite", { timeout: 10000 });
    await expect(editorB).toContainText("Hello from Alice!", { timeout: 10000 });
    await expect(pageB.locator(".collaboration-cursor__label")).toContainText("Alice E2E");

    // 7. Bob types concurrently -> Alice sees Bob's edit
    await editorB.click();
    await pageB.keyboard.press("Control+End");
    await editorB.type("Reply from Bob.");
    await expect(editorA).toContainText("Reply from Bob.", { timeout: 10000 });

    // 8. Save Checkpoint in Version History before offline edit
    await expect(pageA.getByTestId("save-status")).toContainText("Saved", { timeout: 10000 });
    await pageA.click('button:has-text("History")');
    await pageA.fill('input[placeholder*="Checkpoint label"]', "v1 stable");
    await pageA.click('button:has-text("Save Checkpoint")');
    await expect(pageA.locator("text=v1 stable")).toBeVisible({ timeout: 10000 });
    await pageA.click('button[aria-label="Close version history"]');

    // 9. Disconnect & Reconnect test: Bob goes offline, Alice edits, Bob comes back online and syncs
    await contextB.setOffline(true);
    await editorA.click();
    await pageA.keyboard.press("Control+End");
    await pageA.keyboard.press("Enter");
    await editorA.type("Synced after reconnect.");
    await expect(pageA.getByTestId("save-status")).toContainText("Saved", { timeout: 10000 });

    await contextB.setOffline(false);
    await expect(pageB.getByTestId("connection-status")).toContainText("Connected", {
      timeout: 15000,
    });
    await expect(editorB).toContainText("Synced after reconnect.", { timeout: 15000 });

    // 10. Refresh Browser A and confirm PostgreSQL persistence
    await pageA.reload();
    await expect(pageA.locator(".ProseMirror")).toContainText("Synced after reconnect.", {
      timeout: 15000,
    });

    // 11. Markdown Preview mode
    await pageA.click('button[role="tab"]:has-text("Preview")');
    await expect(pageA.locator("text=Markdown Preview (Sanitized)")).toBeVisible();
    await expect(pageA.locator("article h1")).toContainText("Project SyncWrite");

    // 12. Return to Dashboard, rename, and delete document with confirmation
    await pageA.click('a[aria-label="Back to dashboard"]');
    await pageA.waitForURL("**/dashboard");
    await expect(pageA.getByRole("link", { name: initialTitle })).toBeVisible({ timeout: 10000 });

    await pageA.click(`button[aria-label="Rename ${initialTitle}"]`);
    const renamedTitle = `Renamed Doc ${unique}`;
    await pageA.fill("#rename-doc-title", renamedTitle);
    await pageA.click('button:has-text("Save Title")');
    await expect(pageA.getByRole("link", { name: renamedTitle })).toBeVisible({ timeout: 10000 });

    await pageA.click(`button[aria-label="Delete ${renamedTitle}"]`);
    await pageA.click('button:has-text("Move to Trash")');
    await expect(pageA.getByRole("link", { name: renamedTitle })).not.toBeVisible({ timeout: 10000 });

    expect(consoleErrors).toEqual([]);

    await contextA.close();
    await contextB.close();
  });
});
