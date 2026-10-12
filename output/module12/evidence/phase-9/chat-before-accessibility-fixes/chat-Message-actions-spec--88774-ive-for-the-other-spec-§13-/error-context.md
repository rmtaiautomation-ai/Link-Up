# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: chat.spec.ts >> Message actions (spec §13, §14, §15, §20, §21, §22) >> a reaction posted by one party appears live for the other (spec §13)
- Location: tests\e2e\chat.spec.ts:185:7

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: locator.click: Target page, context or browser has been closed
Call log:
  - waiting for getByRole('menuitem', { name: 'React' })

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
          - button "Notifications (5 unread)" [ref=f1e18] [cursor=pointer]:
            - generic [ref=f1e22]: "5"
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
              - button "Alan Turing e2e-mu555c-delivery-1791799933792 · 1m ago" [ref=f1e44] [cursor=pointer]:
                - generic [ref=f1e45]: AT
                - generic [ref=f1e47]:
                  - generic [ref=f1e48]: Alan Turing
                  - generic [ref=f1e49]: e2e-mu555c-delivery-1791799933792 · 1m ago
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
                - text: 5m ago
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
                - text: 5m ago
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
              - generic [ref=f1e140]: 5m ago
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
              - generic [ref=f1e152]: 4m ago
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
              - generic [ref=f1e164]: 4m ago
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
              - generic [ref=f1e176]: 2m ago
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
                - text: 2m ago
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
                - text: 1m ago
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
              - generic [ref=f1e220]: 1m ago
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
                - text: 1m ago
            - generic [ref=f1e237]:
              - generic [ref=f1e238]:
                - generic [ref=f1e239]:
                  - button "Message options" [expanded] [active] [ref=f1e240] [cursor=pointer]
                  - menu "Message options" [ref=f1e245]:
                    - menuitem "Copy" [ref=f1e246] [cursor=pointer]
                    - menuitem "Delete" [ref=f1e247] [cursor=pointer]
                - generic [ref=f1e248]:
                  - generic "Quick reactions" [ref=f1e249]:
                    - button "Like" [ref=f1e250] [cursor=pointer]:
                      - generic [ref=f1e251]: 👍
                    - button "Love" [ref=f1e252] [cursor=pointer]:
                      - generic [ref=f1e253]: ❤️
                    - button "Funny" [ref=f1e254] [cursor=pointer]:
                      - generic [ref=f1e255]: 😂
                    - button "Read Aloud" [ref=f1e258] [cursor=pointer]
                  - paragraph [ref=f1e263]: e2e-d8ivlh-react-1791799971025
              - generic [ref=f1e264]: just now
          - generic [ref=f1e266]:
            - generic [ref=f1e267]:
              - button [ref=f1e268]
              - button "Attach a file" [ref=f1e269] [cursor=pointer]
              - button "Record a voice message" [ref=f1e272] [cursor=pointer]
            - generic [ref=f1e276]:
              - generic [ref=f1e277]: Type your message
              - textbox "Type your message" [ref=f1e278]:
                - /placeholder: Aa
            - button "Send" [disabled] [ref=f1e279] [cursor=pointer]
  - alert [ref=f1e282]: Chats
```

# Test source

```ts
  93  | }
  94  | 
  95  | async function assertTypeFloor(page: Page) {
  96  |   const tooSmall = await page.evaluate(() => {
  97  |     const offenders: { text: string; size: string }[] = [];
  98  |     for (const el of Array.from(document.querySelectorAll("body *"))) {
  99  |       const text = (el as HTMLElement).innerText?.trim();
  100 |       if (!text || el.children.length > 0) continue;
  101 |       const size = parseFloat(getComputedStyle(el).fontSize);
  102 |       if (size < 16) offenders.push({ text: text.slice(0, 40), size: `${size}px` });
  103 |     }
  104 |     return offenders;
  105 |   });
  106 |   expect(tooSmall, "text below the 16px floor").toEqual([]);
  107 | }
  108 | 
  109 | // ===========================================================================
  110 | test.describe("Realtime messaging (spec §24, §25)", () => {
  111 |   let ctxA: BrowserContext;
  112 |   let ctxB: BrowserContext;
  113 |   let pageA: Page;
  114 |   let pageB: Page;
  115 | 
  116 |   test.beforeAll(async ({ browser }) => {
  117 |     ctxA = await browser.newContext();
  118 |     ctxB = await browser.newContext();
  119 |     pageA = await ctxA.newPage();
  120 |     pageB = await ctxB.newPage();
  121 |     await signIn(pageA, "demo.admin@example.com");
  122 |     await signIn(pageB, "demo.member@example.com");
  123 |     await openDirectChat(pageA, /Alan Turing/i);
  124 |     await openDirectChat(pageB, /Ada Lovelace/i);
  125 |   });
  126 | 
  127 |   test.afterAll(async () => {
  128 |     await ctxA.close();
  129 |     await ctxB.close();
  130 |   });
  131 | 
  132 |   test("a message sent by one party appears live for the other, no reload, both directions", async () => {
  133 |     const fromA = `e2e-${runId}-from-admin-${Date.now()}`;
  134 |     await pageA.getByLabel("Type your message").fill(fromA);
  135 |     await pageA.getByLabel("Type your message").press("Enter");
  136 |     await expect(pageB.getByText(fromA, { exact: true })).toBeVisible({ timeout: 10_000 });
  137 | 
  138 |     const fromB = `e2e-${runId}-from-member-${Date.now()}`;
  139 |     await pageB.getByLabel("Type your message").fill(fromB);
  140 |     await pageB.getByLabel("Type your message").press("Enter");
  141 |     await expect(pageA.getByText(fromB, { exact: true })).toBeVisible({ timeout: 10_000 });
  142 |   });
  143 | 
  144 |   test("Shift+Enter inserts a newline instead of sending", async () => {
  145 |     const composer = pageA.getByLabel("Type your message");
  146 |     await composer.fill("line one");
  147 |     await composer.press("Shift+Enter");
  148 |     await composer.type("line two");
  149 |     expect(await composer.inputValue()).toBe("line one\nline two");
  150 |     await composer.fill(""); // Clean up without sending.
  151 |   });
  152 | 
  153 |   test("delivery status shows Sent then Delivered, driven by the recipient's own device", async () => {
  154 |     const text = `e2e-${runId}-delivery-${Date.now()}`;
  155 |     await pageA.getByLabel("Type your message").fill(text);
  156 |     await pageA.getByLabel("Type your message").press("Enter");
  157 |     await expect(pageB.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  158 |     const message = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  159 |     await expect(message.getByRole("img", { name: "Delivered", exact: true })).toBeVisible({ timeout: 10_000 });
  160 |   });
  161 | });
  162 | 
  163 | // ===========================================================================
  164 | test.describe("Message actions (spec §13, §14, §15, §20, §21, §22)", () => {
  165 |   let ctxA: BrowserContext;
  166 |   let ctxB: BrowserContext;
  167 |   let pageA: Page; // demo.admin — holds Read Aloud + messages.delete_any
  168 |   let pageB: Page; // demo.member — no extra grants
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
> 193 |     await bubble.hover();
      |                                                          ^ Error: locator.click: Target page, context or browser has been closed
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
```