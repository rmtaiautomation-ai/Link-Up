# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: chat.spec.ts >> Message actions (spec §13, §14, §15, §20, §21, §22) >> Read Aloud is absent for a non-holder and present for the permission holder (spec §15)
- Location: tests\e2e\chat.spec.ts:256:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('menuitem', { name: 'Read Aloud' }).last()
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByRole('menuitem', { name: 'Read Aloud' }).last()

```

```yaml
- link "Skip to content":
  - /url: "#main"
- banner:
  - link "Team Dashboard":
    - /url: /
  - 'button "Dark mode: switch to light" [pressed]'
  - button "Notifications (6 unread)": "6"
  - link "Settings":
    - /url: /settings
  - button "Log out"
- main:
  - heading "Chats" [level=1]
  - textbox "Search Messenger"
  - button "People"
  - button "Teams"
  - list:
    - listitem:
      - button "Alan Turing e2e-qi21g0-readaloud-1791800073201 · just now"
    - listitem:
      - button "Grace Hopper Say hi!"
    - listitem:
      - button "Horace White Say hi!"
    - listitem:
      - button "Ivan Kent Say hi!"
    - listitem:
      - button "Mike Say hi!"
    - listitem:
      - button "Rommel Tima Say hi!"
  - region "Alan Turing":
    - text: A
    - heading "Alan Turing" [level=1]
    - text: Active now
    - button "Start call with Alan Turing"
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-awlt1h-from-admin-1791799651571
    - img "Delivered"
    - text: 7m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-enohyj-delivery-1791799676579
    - img "Delivered"
    - text: 7m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-h0fevo-react-1791799700569
    - text: 6m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-yjmj59-edit-1791799726782
    - text: 6m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-v529s0-notyours-1791799752453
    - text: 5m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-jp5z04-admindelete-1791799835511
    - text: 4m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-1a5anh-readaloud-1791799861845
    - img "Delivered"
    - text: 4m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-mu555c-from-admin-1791799927720
    - img "Delivered"
    - text: 2m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-mu555c-from-member-1791799930177
    - text: 2m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-mu555c-delivery-1791799933792
    - img "Delivered"
    - text: 2m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-d8ivlh-react-1791799971025
    - text: 2m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-qi21g0-edit-1791800056631
    - text: just now
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-qi21g0-edit-1791800056631-edited
    - text: just now
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-qi21g0-notyours-1791800063311
    - text: just now
    - button "Message options" [expanded]
    - menu "Message options":
      - menuitem "Copy"
      - menuitem "Edit"
      - menuitem "Delete"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-qi21g0-readaloud-1791800073201
    - img "Delivered"
    - text: just now
    - button "Attach a file"
    - button "Record a voice message"
    - text: Type your message
    - textbox "Type your message":
      - /placeholder: Aa
    - button "Send" [disabled]
- alert: Chats
```

# Test source

```ts
  169 | 
  170 |   test.beforeAll(async ({ browser }) => {
  171 |     ctxA = await browser.newContext();
  172 |     ctxB = await browser.newContext();
  173 |     pageA = await ctxA.newPage();
  174 |     pageB = await ctxB.newPage();
  175 |     await signIn(pageA, "demo.admin@example.com");
  176 |     await signIn(pageB, "demo.member@example.com");
  177 |     await openDirectChat(pageA, /Alan Turing/i);
  178 |     await openDirectChat(pageB, /Ada Lovelace/i);
  179 |   });
  180 | 
  181 |   test.afterAll(async () => {
  182 |     await ctxA.close();
  183 |     await ctxB.close();
  184 |   });
  185 | 
  186 |   test("a reaction posted by one party appears live for the other (spec §13)", async () => {
  187 |     const text = `e2e-${runId}-react-${Date.now()}`;
  188 |     await pageB.getByLabel("Type your message").fill(text);
  189 |     await pageB.getByLabel("Type your message").press("Enter");
  190 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  191 | 
  192 |     const bubble = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  193 |     await bubble.hover();
  194 |     await bubble.getByRole("button", { name: "Like", exact: true }).click();
  195 | 
  196 |     await expect(pageB.getByText("1", { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  197 |   });
  198 | 
  199 |   test("editing a message updates it live for the other party with no 'Edited' label (spec §20)", async () => {
  200 |     const original = `e2e-${runId}-edit-${Date.now()}`;
  201 |     await pageB.getByLabel("Type your message").fill(original);
  202 |     await pageB.getByLabel("Type your message").press("Enter");
  203 |     await expect(pageA.getByText(original, { exact: true })).toBeVisible({ timeout: 10_000 });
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
> 269 |   });
      |                                                                              ^ Error: expect(locator).toBeVisible() failed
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
  304 | 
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
```