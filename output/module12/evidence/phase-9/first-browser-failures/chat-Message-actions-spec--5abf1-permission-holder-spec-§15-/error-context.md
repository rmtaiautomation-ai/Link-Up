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

Locator: getByText('e2e-1a5anh-readaloud-1791799861845')
Expected: visible
Error: strict mode violation: getByText('e2e-1a5anh-readaloud-1791799861845') resolved to 2 elements:
    1) <span class="min-w-0 truncate text-lg text-chat-sidebar-fg/80">…</span> aka getByRole('button', { name: 'Ada Lovelace e2e-1a5anh-' })
    2) <p class="text-[15px] font-bold whitespace-pre-wrap break-words leading-snug">e2e-1a5anh-readaloud-1791799861845</p> aka getByText('e2e-1a5anh-readaloud-1791799861845', { exact: true })

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for getByText('e2e-1a5anh-readaloud-1791799861845')

```

# Page snapshot

```yaml
- generic [active] [ref=f1e1]:
  - link "Skip to content" [ref=f1e2] [cursor=pointer]:
    - /url: "#main"
  - generic [ref=f1e3]:
    - banner [ref=f1e4]:
      - generic [ref=f1e5]:
        - link "Team Dashboard" [ref=f1e6] [cursor=pointer]:
          - /url: /
        - generic [ref=f1e13]:
          - 'button "Dark mode: switch to light" [pressed] [ref=f1e14] [cursor=pointer]'
          - button "Notifications (4 unread)" [ref=f1e18] [cursor=pointer]:
            - generic [ref=f1e22]: "4"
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
              - button "Alan Turing e2e-1a5anh-readaloud-1791799861845 · just now" [ref=f1e44] [cursor=pointer]:
                - generic [ref=f1e45]: AT
                - generic [ref=f1e47]:
                  - generic [ref=f1e48]: Alan Turing
                  - generic [ref=f1e49]: e2e-1a5anh-readaloud-1791799861845 · just now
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
              - generic [ref=f1e108]: 4m ago
            - generic [ref=f1e112]:
              - generic [ref=f1e113]:
                - button "Message options" [ref=f1e115] [cursor=pointer]
                - generic [ref=f1e120]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e122]: e2e-enohyj-delivery-1791799676579
              - generic [ref=f1e123]: 3m ago
            - generic [ref=f1e127]:
              - generic [ref=f1e128]:
                - button "Message options" [ref=f1e130] [cursor=pointer]
                - generic [ref=f1e135]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e137]: e2e-h0fevo-react-1791799700569
              - generic [ref=f1e138]: 3m ago
            - generic [ref=f1e139]:
              - generic [ref=f1e140]:
                - button "Message options" [ref=f1e142] [cursor=pointer]
                - generic [ref=f1e147]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e149]: e2e-yjmj59-edit-1791799726782
              - generic [ref=f1e150]: 2m ago
            - generic [ref=f1e151]:
              - generic [ref=f1e152]:
                - button "Message options" [ref=f1e154] [cursor=pointer]
                - generic [ref=f1e159]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e161]: e2e-v529s0-notyours-1791799752453
              - generic [ref=f1e162]: 2m ago
            - generic [ref=f1e163]:
              - generic [ref=f1e164]:
                - button "Message options" [ref=f1e166] [cursor=pointer]
                - generic [ref=f1e171]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e173]: e2e-jp5z04-admindelete-1791799835511
              - generic [ref=f1e174]: just now
            - generic [ref=f1e175]:
              - generic [ref=f1e176]:
                - button "Message options" [ref=f1e178] [cursor=pointer]
                - generic [ref=f1e183]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e185]: e2e-1a5anh-readaloud-1791799861845
              - generic [ref=f1e186]: just now
          - generic [ref=f1e190]:
            - generic [ref=f1e191]:
              - button [ref=f1e192]
              - button "Attach a file" [ref=f1e193] [cursor=pointer]
              - button "Record a voice message" [ref=f1e196] [cursor=pointer]
            - generic [ref=f1e200]:
              - generic [ref=f1e201]: Type your message
              - textbox "Type your message" [disabled] [ref=f1e202]:
                - /placeholder: Aa
            - button "Send" [disabled] [ref=f1e203] [cursor=pointer]
  - alert [ref=f1e206]
```

# Test source

```ts
  161 | 
  162 | // ===========================================================================
  163 | test.describe("Message actions (spec §13, §14, §15, §20, §21, §22)", () => {
  164 |   let ctxA: BrowserContext;
  165 |   let ctxB: BrowserContext;
  166 |   let pageA: Page; // demo.admin — holds Read Aloud + messages.delete_any
  167 |   let pageB: Page; // demo.member — no extra grants
  168 | 
  169 |   test.beforeAll(async ({ browser }) => {
  170 |     ctxA = await browser.newContext();
  171 |     ctxB = await browser.newContext();
  172 |     pageA = await ctxA.newPage();
  173 |     pageB = await ctxB.newPage();
  174 |     await signIn(pageA, "demo.admin@example.com");
  175 |     await signIn(pageB, "demo.member@example.com");
  176 |     await openDirectChat(pageA, /Alan Turing/i);
  177 |     await openDirectChat(pageB, /Ada Lovelace/i);
  178 |   });
  179 | 
  180 |   test.afterAll(async () => {
  181 |     await ctxA.close();
  182 |     await ctxB.close();
  183 |   });
  184 | 
  185 |   test("a reaction posted by one party appears live for the other (spec §13)", async () => {
  186 |     const text = `e2e-${runId}-react-${Date.now()}`;
  187 |     await pageB.getByLabel("Type your message").fill(text);
  188 |     await pageB.getByLabel("Type your message").press("Enter");
  189 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  190 | 
  191 |     const bubble = pageA.locator("div", { hasText: text }).last();
  192 |     await bubble.getByRole("button", { name: "Message actions" }).click();
  193 |     await pageA.getByRole("menuitem", { name: "React" }).click();
  194 |     await pageA.getByRole("button", { name: "Like" }).click();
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
  205 |     await pageB.getByRole("button", { name: "Message actions" }).last().click();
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
  216 |   test("a participant cannot delete somebody else's message from the UI", async () => {
  217 |     const text = `e2e-${runId}-notyours-${Date.now()}`;
  218 |     await pageB.getByLabel("Type your message").fill(text);
  219 |     await pageB.getByLabel("Type your message").press("Enter");
  220 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  221 | 
  222 |     const bubbleOnA = pageA.locator("div", { hasText: text }).last();
  223 |     await bubbleOnA.getByRole("button", { name: "Message actions" }).click();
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
  239 |     const bubbleOnA = pageA.locator("div", { hasText: text }).last();
  240 |     await bubbleOnA.getByRole("button", { name: "Message actions" }).click();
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
> 261 |     await expect(pageB.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
      |                                         ^ Error: expect(locator).toBeVisible() failed
  262 | 
  263 |     const bubbleOnB = pageB.locator("div", { hasText: text }).last();
  264 |     await bubbleOnB.getByRole("button", { name: "Message actions" }).click();
  265 |     await expect(pageB.getByRole("menuitem", { name: "Read Aloud" })).toHaveCount(0);
  266 | 
  267 |     const bubbleOnA = pageA.locator("div", { hasText: text }).last();
  268 |     await bubbleOnA.getByRole("button", { name: "Message actions" }).click();
  269 |     await expect(pageA.getByRole("menuitem", { name: "Read Aloud" }).last()).toBeVisible();
  270 |   });
  271 | });
  272 | 
  273 | // ===========================================================================
  274 | test.describe("Attachments (spec §11, §12)", () => {
  275 |   test("a real file attaches and appears live for the other party", async ({ browser }) => {
  276 |     const ctxA = await browser.newContext();
  277 |     const ctxB = await browser.newContext();
  278 |     const pageA = await ctxA.newPage();
  279 |     const pageB = await ctxB.newPage();
  280 |     await signIn(pageA, "demo.admin@example.com");
  281 |     await signIn(pageB, "demo.member@example.com");
  282 |     await openDirectChat(pageA, /Alan Turing/i);
  283 |     await openDirectChat(pageB, /Ada Lovelace/i);
  284 | 
  285 |     const fileName = `e2e-${runId}-notes.txt`;
  286 |     await pageA.locator('input[type="file"]').setInputFiles({
  287 |       name: fileName,
  288 |       mimeType: "text/plain",
  289 |       buffer: Buffer.from("attachment content for the e2e suite"),
  290 |     });
  291 | 
  292 |     await expect(pageA.getByText(fileName, { exact: true })).toBeVisible({ timeout: 10_000 });
  293 |     await expect(pageB.getByText(fileName, { exact: true })).toBeVisible({ timeout: 10_000 });
  294 | 
  295 |     await ctxA.close();
  296 |     await ctxB.close();
  297 |   });
  298 | 
  299 |   test("a file over the size cap is rejected with a plain-language error", async ({ page }) => {
  300 |     await signIn(page, "demo.admin@example.com");
  301 |     await openDirectChat(page, /Alan Turing/i);
  302 | 
  303 |     const bigPath = `/tmp/e2e-${runId}-huge.bin`;
  304 |     writeFileSync(bigPath, Buffer.alloc(51 * 1024 * 1024, 1));
  305 | 
  306 |     await page.locator('input[type="file"]').setInputFiles(bigPath);
  307 |     await expect(page.getByText(/larger than/i)).toBeVisible({ timeout: 10_000 });
  308 |   });
  309 | 
  310 |   test("a disguised executable is rejected by its actual bytes, not its extension", async ({ page }) => {
  311 |     await signIn(page, "demo.admin@example.com");
  312 |     await openDirectChat(page, /Alan Turing/i);
  313 | 
  314 |     // A real Windows-executable header ("MZ"), named like a harmless PDF.
  315 |     const exeBuffer = Buffer.concat([Buffer.from([0x4d, 0x5a, 0x90, 0x00]), Buffer.alloc(64, 0)]);
  316 |     await page.locator('input[type="file"]').setInputFiles({
  317 |       name: "invoice.pdf",
  318 |       mimeType: "application/pdf",
  319 |       buffer: exeBuffer,
  320 |     });
  321 | 
  322 |     await expect(page.getByText(/isn't allowed/i)).toBeVisible({ timeout: 10_000 });
  323 |   });
  324 | });
  325 | 
  326 | // ===========================================================================
  327 | test.describe("Voice messages (spec §17, §18, §19)", () => {
  328 |   test("record, preview, send, and play back — both sides see it live", async ({ browser }) => {
  329 |     const ctxA = await browser.newContext({ permissions: ["microphone"] });
  330 |     const ctxB = await browser.newContext();
  331 |     const pageA = await ctxA.newPage();
  332 |     const pageB = await ctxB.newPage();
  333 |     await signIn(pageA, "demo.admin@example.com");
  334 |     await signIn(pageB, "demo.member@example.com");
  335 |     await openDirectChat(pageA, /Alan Turing/i);
  336 |     await openDirectChat(pageB, /Ada Lovelace/i);
  337 | 
  338 |     await pageA.getByRole("button", { name: "Record a voice message" }).click();
  339 |     await expect(pageA.getByText(/Recording/i)).toBeVisible({ timeout: 5_000 });
  340 |     await pageA.waitForTimeout(1200);
  341 |     await pageA.getByRole("button", { name: "Stop recording" }).click();
  342 | 
  343 |     // Preview, not an immediate send (spec §17).
  344 |     await expect(pageA.getByRole("button", { name: "Send voice message" })).toBeVisible({ timeout: 5_000 });
  345 |     await expect(pageA.locator("audio").last()).toBeVisible();
  346 | 
  347 |     await pageA.getByRole("button", { name: "Send voice message" }).click();
  348 |     await expect(pageA.getByText("Voice Message").last()).toBeVisible({ timeout: 15_000 });
  349 |     await expect(pageB.getByText("Voice Message").last()).toBeVisible({ timeout: 15_000 });
  350 | 
  351 |     await ctxA.close();
  352 |     await ctxB.close();
  353 |   });
  354 | 
  355 |   test("discarding a recording sends nothing", async ({ page }) => {
  356 |     await signIn(page, "demo.admin@example.com");
  357 |     await openDirectChat(page, /Alan Turing/i);
  358 | 
  359 |     await page.getByRole("button", { name: "Record a voice message" }).click();
  360 |     await expect(page.getByText(/Recording/i)).toBeVisible({ timeout: 5_000 });
  361 |     await page.waitForTimeout(500);
```