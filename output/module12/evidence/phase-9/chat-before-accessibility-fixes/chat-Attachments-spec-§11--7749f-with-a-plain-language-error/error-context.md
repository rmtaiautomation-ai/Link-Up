# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: chat.spec.ts >> Attachments (spec §11, §12) >> a file over the size cap is rejected with a plain-language error
- Location: tests\e2e\chat.spec.ts:299:7

# Error details

```
Error: EPERM: operation not permitted, open 'C:\tmp\e2e-otunw8-huge.bin'
```

# Page snapshot

```yaml
- generic [ref=f1e1]:
  - link "Skip to content" [ref=f1e2] [cursor=pointer]:
    - /url: "#main"
  - generic [ref=f1e3]:
    - banner [ref=f1e4]:
      - generic [ref=f1e5]:
        - link "Team Dashboard" [ref=f1e6] [cursor=pointer]:
          - /url: /
        - generic [ref=f1e13]:
          - 'button "Dark mode: switch to light" [pressed] [ref=f1e14] [cursor=pointer]'
          - button "Notifications (10 unread)" [ref=f1e18] [cursor=pointer]:
            - generic [ref=f1e22]: "10"
          - link "Settings" [ref=f1e23] [cursor=pointer]:
            - /url: /settings
          - button "Log out" [ref=f1e28] [cursor=pointer]
    - main [ref=f1e29]:
      - generic [ref=f1e30]:
        - generic [ref=f1e32]:
          - generic [ref=f1e33]:
            - generic [ref=f1e34]:
              - heading "Chats" [level=1] [ref=f1e35]
              - textbox "Search Messenger" [ref=f1e37]
            - generic [ref=f1e38]:
              - button "People" [ref=f1e39] [cursor=pointer]
              - button "Teams" [ref=f1e40] [cursor=pointer]
          - list [ref=f1e42]:
            - listitem [ref=f1e43]:
              - button "Alan Turing e2e-qi21g0-readaloud-1791800073201 · just now" [active] [ref=f1e44] [cursor=pointer]:
                - generic [ref=f1e45]: AT
                - generic [ref=f1e47]:
                  - generic [ref=f1e48]: Alan Turing
                  - generic [ref=f1e49]: e2e-qi21g0-readaloud-1791800073201 · just now
            - listitem [ref=f1e50]:
              - button "Grace Hopper Say hi!" [ref=f1e51] [cursor=pointer]:
                - generic [ref=f1e52]: GH
                - generic [ref=f1e54]:
                  - generic [ref=f1e55]: Grace Hopper
                  - generic [ref=f1e56]: Say hi!
            - listitem [ref=f1e57]:
              - button "Horace White Say hi!" [ref=f1e58] [cursor=pointer]:
                - generic [ref=f1e60]:
                  - generic [ref=f1e61]: Horace White
                  - generic [ref=f1e62]: Say hi!
            - listitem [ref=f1e63]:
              - button "Ivan Kent Say hi!" [ref=f1e64] [cursor=pointer]:
                - generic [ref=f1e65]: IK
                - generic [ref=f1e67]:
                  - generic [ref=f1e68]: Ivan Kent
                  - generic [ref=f1e69]: Say hi!
            - listitem [ref=f1e70]:
              - button "Mike Say hi!" [ref=f1e71] [cursor=pointer]:
                - generic [ref=f1e72]: M
                - generic [ref=f1e74]:
                  - generic [ref=f1e75]: Mike
                  - generic [ref=f1e76]: Say hi!
            - listitem [ref=f1e77]:
              - button "Rommel Tima Say hi!" [ref=f1e78] [cursor=pointer]:
                - generic [ref=f1e80]:
                  - generic [ref=f1e81]: Rommel Tima
                  - generic [ref=f1e82]: Say hi!
        - region "Alan Turing" [ref=f1e85]:
          - generic [ref=f1e86]:
            - generic [ref=f1e87]:
              - generic [ref=f1e88]: A
              - generic [ref=f1e89]:
                - heading "Alan Turing" [level=1] [ref=f1e90]
                - generic [ref=f1e91]: Active now
            - button "Start call with Alan Turing" [ref=f1e93] [cursor=pointer]
          - generic [ref=f1e96]:
            - generic [ref=f1e97]:
              - generic [ref=f1e98]:
                - button "Message options" [ref=f1e100] [cursor=pointer]
                - generic [ref=f1e105]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e107]: e2e-awlt1h-from-admin-1791799651571
              - generic [ref=f1e108]:
                - img "Delivered" [ref=f1e109]
                - text: 7m ago
            - generic [ref=f1e113]:
              - generic [ref=f1e114]:
                - button "Message options" [ref=f1e116] [cursor=pointer]
                - generic [ref=f1e121]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e123]: e2e-enohyj-delivery-1791799676579
              - generic [ref=f1e124]:
                - img "Delivered" [ref=f1e125]
                - text: 7m ago
            - generic [ref=f1e129]:
              - generic [ref=f1e130]:
                - button "Message options" [ref=f1e132] [cursor=pointer]
                - generic [ref=f1e137]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e139]: e2e-h0fevo-react-1791799700569
              - generic [ref=f1e140]: 7m ago
            - generic [ref=f1e141]:
              - generic [ref=f1e142]:
                - button "Message options" [ref=f1e144] [cursor=pointer]
                - generic [ref=f1e149]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e151]: e2e-yjmj59-edit-1791799726782
              - generic [ref=f1e152]: 6m ago
            - generic [ref=f1e153]:
              - generic [ref=f1e154]:
                - button "Message options" [ref=f1e156] [cursor=pointer]
                - generic [ref=f1e161]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e163]: e2e-v529s0-notyours-1791799752453
              - generic [ref=f1e164]: 6m ago
            - generic [ref=f1e165]:
              - generic [ref=f1e166]:
                - button "Message options" [ref=f1e168] [cursor=pointer]
                - generic [ref=f1e173]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e175]: e2e-jp5z04-admindelete-1791799835511
              - generic [ref=f1e176]: 4m ago
            - generic [ref=f1e177]:
              - generic [ref=f1e178]:
                - button "Message options" [ref=f1e180] [cursor=pointer]
                - generic [ref=f1e185]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e187]: e2e-1a5anh-readaloud-1791799861845
              - generic [ref=f1e188]:
                - img "Delivered" [ref=f1e189]
                - text: 4m ago
            - generic [ref=f1e193]:
              - generic [ref=f1e194]:
                - button "Message options" [ref=f1e196] [cursor=pointer]
                - generic [ref=f1e201]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e203]: e2e-mu555c-from-admin-1791799927720
              - generic [ref=f1e204]:
                - img "Delivered" [ref=f1e205]
                - text: 3m ago
            - generic [ref=f1e209]:
              - generic [ref=f1e210]:
                - button "Message options" [ref=f1e212] [cursor=pointer]
                - generic [ref=f1e217]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e219]: e2e-mu555c-from-member-1791799930177
              - generic [ref=f1e220]: 3m ago
            - generic [ref=f1e221]:
              - generic [ref=f1e222]:
                - button "Message options" [ref=f1e224] [cursor=pointer]
                - generic [ref=f1e229]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e231]: e2e-mu555c-delivery-1791799933792
              - generic [ref=f1e232]:
                - img "Delivered" [ref=f1e233]
                - text: 3m ago
            - generic [ref=f1e237]:
              - generic [ref=f1e238]:
                - button "Message options" [ref=f1e240] [cursor=pointer]
                - generic [ref=f1e245]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e247]: e2e-d8ivlh-react-1791799971025
              - generic [ref=f1e248]: 2m ago
            - generic [ref=f1e249]:
              - generic [ref=f1e250]:
                - button "Message options" [ref=f1e252] [cursor=pointer]
                - generic [ref=f1e257]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e259]: e2e-qi21g0-edit-1791800056631
              - generic [ref=f1e260]: 1m ago
            - generic [ref=f1e261]:
              - generic [ref=f1e262]:
                - button "Message options" [ref=f1e264] [cursor=pointer]
                - generic [ref=f1e269]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e271]: e2e-qi21g0-edit-1791800056631-edited
              - generic [ref=f1e272]: 1m ago
            - generic [ref=f1e273]:
              - generic [ref=f1e274]:
                - button "Message options" [ref=f1e276] [cursor=pointer]
                - generic [ref=f1e281]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e283]: e2e-qi21g0-notyours-1791800063311
              - generic [ref=f1e284]: 1m ago
            - generic [ref=f1e285]:
              - generic [ref=f1e286]:
                - button "Message options" [ref=f1e288] [cursor=pointer]
                - generic [ref=f1e293]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e295]: e2e-qi21g0-readaloud-1791800073201
              - generic [ref=f1e296]:
                - img "Delivered" [ref=f1e297]
                - text: just now
          - generic [ref=f1e302]:
            - generic [ref=f1e303]:
              - button [ref=f1e304]
              - button "Attach a file" [ref=f1e305] [cursor=pointer]
              - button "Record a voice message" [ref=f1e308] [cursor=pointer]
            - generic [ref=f1e312]:
              - generic [ref=f1e313]: Type your message
              - textbox "Type your message" [ref=f1e314]:
                - /placeholder: Aa
            - button "Send" [disabled] [ref=f1e315] [cursor=pointer]
  - alert [ref=f1e318]
```

# Test source

```ts
  204 | 
  205 |     await pageB.getByRole("button", { name: "Message options" }).last().click();
  206 |     await pageB.getByRole("menuitem", { name: "Edit" }).click();
  207 |     const edited = `${original}-edited`;
  208 |     const editBox = pageB.locator("textarea").last();
  209 |     await editBox.fill(edited);
  210 |     await editBox.press("Enter");
  211 | 
  212 |     await expect(pageA.getByText(edited, { exact: true })).toBeVisible({ timeout: 10_000 });
  213 |     await expect(pageA.getByText("Edited", { exact: true })).toHaveCount(0);
  214 |   });
  215 | 
  216 |   test("an Administrator with delete_any can access Delete for another participant's message", async () => {
  217 |     const text = `e2e-${runId}-notyours-${Date.now()}`;
  218 |     await pageB.getByLabel("Type your message").fill(text);
  219 |     await pageB.getByLabel("Type your message").press("Enter");
  220 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  221 | 
  222 |     const bubbleOnA = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  223 |     await bubbleOnA.getByRole("button", { name: "Message options" }).click();
  224 |     // demo.admin holds messages.delete_any, so Delete IS present here — this proves
  225 |     // the grant, not its absence. The negative case (no permission at all) is proven
  226 |     // directly against the backend in tests/policy/chat.test.ts, with a token that
  227 |     // holds nothing extra; the UI equivalent would need a third demo account with zero
  228 |     // grants sharing a conversation, which is exactly what tests/policy already covers
  229 |     // more precisely than a browser test could.
  230 |     await expect(pageA.getByRole("menuitem", { name: "Delete" }).last()).toBeVisible();
  231 |   });
  232 | 
  233 |   test("the Primary-Admin-equivalent grant deletes another's message live for both sides (spec §22)", async () => {
  234 |     const text = `e2e-${runId}-admindelete-${Date.now()}`;
  235 |     await pageB.getByLabel("Type your message").fill(text);
  236 |     await pageB.getByLabel("Type your message").press("Enter");
  237 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  238 | 
  239 |     const bubbleOnA = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  240 |     await bubbleOnA.getByRole("button", { name: "Message options" }).click();
  241 |     await pageA.getByRole("menuitem", { name: "Delete" }).last().click();
  242 | 
  243 |     // Scoped to the conversation region, not the whole page: the People rail's own
  244 |     // "last message" preview (added after this test was first written) is a snapshot
  245 |     // from the page's initial load and does not live-update on a delete it wasn't
  246 |     // subscribed to — a separate, acceptable characteristic, not what spec §21's
  247 |     // "disappears completely" is actually asking this test to prove.
  248 |     await expect(pageA.getByRole("region", { name: /Alan Turing/i }).getByText(text, { exact: true })).toHaveCount(0, {
  249 |       timeout: 10_000,
  250 |     });
  251 |     await expect(pageB.getByRole("region", { name: /Ada Lovelace/i }).getByText(text, { exact: true })).toHaveCount(0, {
  252 |       timeout: 10_000,
  253 |     });
  254 |   });
  255 | 
  256 |   test("Read Aloud is absent for a non-holder and present for the permission holder (spec §15)", async () => {
  257 |     const text = `e2e-${runId}-readaloud-${Date.now()}`;
  258 |     await pageA.getByLabel("Type your message").fill(text);
  259 |     await pageA.getByLabel("Type your message").press("Enter");
  260 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  261 |     await expect(pageB.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  262 | 
  263 |     const bubbleOnB = pageB.locator("div.group").filter({ has: pageB.getByText(text, { exact: true }) });
  264 |     await expect(bubbleOnB.getByRole("button", { name: "Read Aloud", exact: true })).toHaveCount(0);
  265 | 
  266 |     const bubbleOnA = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  267 |     await bubbleOnA.hover();
  268 |     await expect(bubbleOnA.getByRole("button", { name: "Read Aloud", exact: true }).filter({ visible: true })).toBeVisible();
  269 |   });
  270 | });
  271 | 
  272 | // ===========================================================================
  273 | test.describe("Attachments (spec §11, §12)", () => {
  274 |   test("a real file attaches and appears live for the other party", async ({ browser }) => {
  275 |     const ctxA = await browser.newContext();
  276 |     const ctxB = await browser.newContext();
  277 |     const pageA = await ctxA.newPage();
  278 |     const pageB = await ctxB.newPage();
  279 |     await signIn(pageA, "demo.admin@example.com");
  280 |     await signIn(pageB, "demo.member@example.com");
  281 |     await openDirectChat(pageA, /Alan Turing/i);
  282 |     await openDirectChat(pageB, /Ada Lovelace/i);
  283 | 
  284 |     const fileName = `e2e-${runId}-notes.txt`;
  285 |     await pageA.locator('input[type="file"]').setInputFiles({
  286 |       name: fileName,
  287 |       mimeType: "text/plain",
  288 |       buffer: Buffer.from("attachment content for the e2e suite"),
  289 |     });
  290 | 
  291 |     await expect(pageA.getByText(fileName, { exact: true })).toBeVisible({ timeout: 10_000 });
  292 |     await expect(pageB.getByText(fileName, { exact: true })).toBeVisible({ timeout: 10_000 });
  293 | 
  294 |     await ctxA.close();
  295 |     await ctxB.close();
  296 |   });
  297 | 
  298 |   test("a file over the size cap is rejected with a plain-language error", async ({ page }) => {
  299 |     await signIn(page, "demo.admin@example.com");
  300 |     await openDirectChat(page, /Alan Turing/i);
  301 | 
  302 |     const bigPath = `/tmp/e2e-${runId}-huge.bin`;
  303 |     writeFileSync(bigPath, Buffer.alloc(51 * 1024 * 1024, 1));
> 304 | 
      |                  ^ Error: EPERM: operation not permitted, open 'C:\tmp\e2e-otunw8-huge.bin'
  305 |     await page.locator('input[type="file"]').setInputFiles(bigPath);
  306 |     await expect(page.getByText(/larger than/i)).toBeVisible({ timeout: 10_000 });
  307 |   });
  308 | 
  309 |   test("a disguised executable is rejected by its actual bytes, not its extension", async ({ page }) => {
  310 |     await signIn(page, "demo.admin@example.com");
  311 |     await openDirectChat(page, /Alan Turing/i);
  312 | 
  313 |     // A real Windows-executable header ("MZ"), named like a harmless PDF.
  314 |     const exeBuffer = Buffer.concat([Buffer.from([0x4d, 0x5a, 0x90, 0x00]), Buffer.alloc(64, 0)]);
  315 |     await page.locator('input[type="file"]').setInputFiles({
  316 |       name: "invoice.pdf",
  317 |       mimeType: "application/pdf",
  318 |       buffer: exeBuffer,
  319 |     });
  320 | 
  321 |     await expect(page.getByText(/isn't allowed/i)).toBeVisible({ timeout: 10_000 });
  322 |   });
  323 | });
  324 | 
  325 | // ===========================================================================
  326 | test.describe("Voice messages (spec §17, §18, §19)", () => {
  327 |   test("record, preview, send, and play back — both sides see it live", async ({ browser }) => {
  328 |     const ctxA = await browser.newContext({ permissions: ["microphone"] });
  329 |     const ctxB = await browser.newContext();
  330 |     const pageA = await ctxA.newPage();
  331 |     const pageB = await ctxB.newPage();
  332 |     await signIn(pageA, "demo.admin@example.com");
  333 |     await signIn(pageB, "demo.member@example.com");
  334 |     await openDirectChat(pageA, /Alan Turing/i);
  335 |     await openDirectChat(pageB, /Ada Lovelace/i);
  336 | 
  337 |     await pageA.getByRole("button", { name: "Record a voice message" }).click();
  338 |     await expect(pageA.getByText(/Recording/i)).toBeVisible({ timeout: 5_000 });
  339 |     await pageA.waitForTimeout(1200);
  340 |     await pageA.getByRole("button", { name: "Stop recording" }).click();
  341 | 
  342 |     // Preview, not an immediate send (spec §17).
  343 |     await expect(pageA.getByRole("button", { name: "Send voice message" })).toBeVisible({ timeout: 5_000 });
  344 |     await expect(pageA.locator("audio").last()).toBeVisible();
  345 | 
  346 |     await pageA.getByRole("button", { name: "Send voice message" }).click();
  347 |     await expect(pageA.getByText("Voice Message").last()).toBeVisible({ timeout: 15_000 });
  348 |     await expect(pageB.getByText("Voice Message").last()).toBeVisible({ timeout: 15_000 });
  349 | 
  350 |     await ctxA.close();
  351 |     await ctxB.close();
  352 |   });
  353 | 
  354 |   test("discarding a recording sends nothing", async ({ page }) => {
  355 |     await signIn(page, "demo.admin@example.com");
  356 |     await openDirectChat(page, /Alan Turing/i);
  357 | 
  358 |     await page.getByRole("button", { name: "Record a voice message" }).click();
  359 |     await expect(page.getByText(/Recording/i)).toBeVisible({ timeout: 5_000 });
  360 |     await page.waitForTimeout(500);
  361 |     await page.getByRole("button", { name: "Stop recording" }).click();
  362 |     await expect(page.getByRole("button", { name: "Discard recording" })).toBeVisible({ timeout: 5_000 });
  363 | 
  364 |     const before = await page.getByText("Voice Message").count();
  365 |     await page.getByRole("button", { name: "Discard recording" }).click();
  366 |     await expect(page.getByRole("button", { name: "Record a voice message" })).toBeVisible();
  367 |     expect(await page.getByText("Voice Message").count()).toBe(before);
  368 |   });
  369 | });
  370 | 
  371 | // ===========================================================================
  372 | test.describe("Offline behaviour (spec §39, §40)", () => {
  373 |   test("a message typed offline is queued, not lost, and sends automatically on reconnect", async ({ browser }) => {
  374 |     const ctxA = await browser.newContext();
  375 |     const ctxB = await browser.newContext();
  376 |     const pageA = await ctxA.newPage();
  377 |     const pageB = await ctxB.newPage();
  378 |     await signIn(pageA, "demo.admin@example.com");
  379 |     await signIn(pageB, "demo.member@example.com");
  380 |     await openDirectChat(pageA, /Alan Turing/i);
  381 |     await openDirectChat(pageB, /Ada Lovelace/i);
  382 | 
  383 |     await ctxB.setOffline(true);
  384 |     const text = `e2e-${runId}-offline-${Date.now()}`;
  385 |     await pageB.getByLabel("Type your message").fill(text);
  386 |     await pageB.getByLabel("Type your message").press("Enter");
  387 | 
  388 |     await expect(pageB.getByRole("status").filter({ hasText: "Offline" })).toBeVisible({ timeout: 5_000 });
  389 |     await expect(pageB.getByText(/could not be sent/i)).toBeVisible({ timeout: 5_000 });
  390 | 
  391 |     await ctxB.setOffline(false);
  392 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 20_000 });
  393 | 
  394 |     await ctxA.close();
  395 |     await ctxB.close();
  396 |   });
  397 | });
  398 | 
  399 | // ===========================================================================
  400 | test.describe("Responsive — Chats at 375 / 768 / 1440, both themes", () => {
  401 |   for (const theme of ["light", "dark"] as const) {
  402 |     for (const vp of [
  403 |       { name: "phone", width: 375, height: 900 },
  404 |       { name: "tablet", width: 768, height: 1000 },
```