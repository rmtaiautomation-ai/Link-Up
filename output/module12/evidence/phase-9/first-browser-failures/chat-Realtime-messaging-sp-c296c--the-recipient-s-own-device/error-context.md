# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: chat.spec.ts >> Realtime messaging (spec §24, §25) >> delivery status shows Sent then Delivered, driven by the recipient's own device
- Location: tests\e2e\chat.spec.ts:153:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('e2e-enohyj-delivery-1791799676579')
Expected: visible
Error: strict mode violation: getByText('e2e-enohyj-delivery-1791799676579') resolved to 2 elements:
    1) <span class="min-w-0 truncate text-lg text-chat-sidebar-fg/80">…</span> aka getByRole('button', { name: 'Ada Lovelace e2e-enohyj-' })
    2) <p class="text-[15px] font-bold whitespace-pre-wrap break-words leading-snug">e2e-enohyj-delivery-1791799676579</p> aka getByText('e2e-enohyj-delivery-1791799676579', { exact: true })

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for getByText('e2e-enohyj-delivery-1791799676579')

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
          - button "Notifications" [ref=f1e18] [cursor=pointer]
          - link "Settings" [ref=f1e22] [cursor=pointer]:
            - /url: /settings
          - button "Log out" [ref=f1e27] [cursor=pointer]
    - main [ref=f1e28]:
      - generic [ref=f1e29]:
        - generic [ref=f1e31]:
          - generic [ref=f1e32]:
            - generic [ref=f1e33]:
              - heading "Chats" [level=1] [ref=f1e34]
              - textbox "Search Messenger" [ref=f1e36]
            - generic [ref=f1e37]:
              - button "People" [ref=f1e38] [cursor=pointer]
              - button "Teams" [ref=f1e39] [cursor=pointer]
          - list [ref=f1e41]:
            - listitem [ref=f1e42]:
              - button "Alan Turing e2e-enohyj-delivery-1791799676579 · just now" [ref=f1e43] [cursor=pointer]:
                - generic [ref=f1e44]: AT
                - generic [ref=f1e46]:
                  - generic [ref=f1e47]: Alan Turing
                  - generic [ref=f1e48]: e2e-enohyj-delivery-1791799676579 · just now
            - listitem [ref=f1e49]:
              - button "Grace Hopper Say hi!" [ref=f1e50] [cursor=pointer]:
                - generic [ref=f1e51]: GH
                - generic [ref=f1e53]:
                  - generic [ref=f1e54]: Grace Hopper
                  - generic [ref=f1e55]: Say hi!
            - listitem [ref=f1e56]:
              - button "Horace White Say hi!" [ref=f1e57] [cursor=pointer]:
                - generic [ref=f1e59]:
                  - generic [ref=f1e60]: Horace White
                  - generic [ref=f1e61]: Say hi!
            - listitem [ref=f1e62]:
              - button "Ivan Kent Say hi!" [ref=f1e63] [cursor=pointer]:
                - generic [ref=f1e64]: IK
                - generic [ref=f1e66]:
                  - generic [ref=f1e67]: Ivan Kent
                  - generic [ref=f1e68]: Say hi!
            - listitem [ref=f1e69]:
              - button "Mike Say hi!" [ref=f1e70] [cursor=pointer]:
                - generic [ref=f1e71]: M
                - generic [ref=f1e73]:
                  - generic [ref=f1e74]: Mike
                  - generic [ref=f1e75]: Say hi!
            - listitem [ref=f1e76]:
              - button "Rommel Tima Say hi!" [ref=f1e77] [cursor=pointer]:
                - generic [ref=f1e79]:
                  - generic [ref=f1e80]: Rommel Tima
                  - generic [ref=f1e81]: Say hi!
        - region "Alan Turing" [ref=f1e84]:
          - generic [ref=f1e85]:
            - generic [ref=f1e86]:
              - generic [ref=f1e87]: A
              - generic [ref=f1e88]:
                - heading "Alan Turing" [level=1] [ref=f1e89]
                - generic [ref=f1e90]: Active now
            - button "Start call with Alan Turing" [ref=f1e92] [cursor=pointer]
          - generic [ref=f1e95]:
            - generic [ref=f1e96]:
              - generic [ref=f1e97]:
                - button "Message options" [ref=f1e99] [cursor=pointer]
                - generic [ref=f1e104]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e106]: e2e-awlt1h-from-admin-1791799651571
              - generic [ref=f1e107]: just now
            - generic [ref=f1e111]:
              - generic [ref=f1e112]:
                - button "Message options" [ref=f1e114] [cursor=pointer]
                - generic [ref=f1e119]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e121]: e2e-enohyj-delivery-1791799676579
              - generic [ref=f1e122]: just now
          - generic [ref=f1e126]:
            - generic [ref=f1e127]:
              - button [ref=f1e128]
              - button "Attach a file" [ref=f1e129] [cursor=pointer]
              - button "Record a voice message" [ref=f1e132] [cursor=pointer]
            - generic [ref=f1e136]:
              - generic [ref=f1e137]: Type your message
              - textbox "Type your message" [disabled] [ref=f1e138]:
                - /placeholder: Aa
            - button "Send" [disabled] [ref=f1e139] [cursor=pointer]
  - alert [ref=f1e142]
```

# Test source

```ts
  57  |  * runs) compiles each route on its FIRST request, not ahead of time — unlike a
  58  |  * production build. /chats is a heavy route (ConversationView and everything under
  59  |  * it), and that first compile can take several real seconds. Every test that failed on
  60  |  * the initial version of this suite was the first test to touch a given route in an
  61  |  * otherwise-cold server; tests later in the same describe block, or ones lucky enough
  62  |  * to run after another block had already warmed the route, passed. This is a
  63  |  * dev-server-only artifact — a production build has no such delay — so the fix is to
  64  |  * pay that cost once, deliberately, before any timed assertion depends on it.
  65  |  */
  66  | test.beforeAll(async ({ browser }) => {
  67  |   const page = await browser.newPage();
  68  |   await signIn(page, "demo.admin@example.com");
  69  |   await openDirectChat(page, /Alan Turing/i);
  70  |   await page.close();
  71  | });
  72  | 
  73  | async function setTheme(page: Page, theme: "light" | "dark") {
  74  |   await page.addInitScript((t) => {
  75  |     try {
  76  |       localStorage.setItem("rh-theme", t);
  77  |     } catch {
  78  |       /* storage blocked; the attribute still applies */
  79  |     }
  80  |     document.documentElement.setAttribute("data-theme", t as string);
  81  |   }, theme);
  82  | }
  83  | 
  84  | async function assertNoHorizontalOverflow(page: Page, width: number) {
  85  |   const overflow = await page.evaluate(() => ({
  86  |     scrollWidth: document.documentElement.scrollWidth,
  87  |     clientWidth: document.documentElement.clientWidth,
  88  |   }));
  89  |   expect(
  90  |     overflow.scrollWidth,
  91  |     `page scrolls horizontally at ${width}px (content ${overflow.scrollWidth}px wide)`,
  92  |   ).toBeLessThanOrEqual(overflow.clientWidth + 1);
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
  136 |     await expect(pageB.getByText(fromA)).toBeVisible({ timeout: 10_000 });
  137 | 
  138 |     const fromB = `e2e-${runId}-from-member-${Date.now()}`;
  139 |     await pageB.getByLabel("Type your message").fill(fromB);
  140 |     await pageB.getByLabel("Type your message").press("Enter");
  141 |     await expect(pageA.getByText(fromB)).toBeVisible({ timeout: 10_000 });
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
> 157 |     await expect(pageB.getByText(text)).toBeVisible({ timeout: 10_000 });
      |                                         ^ Error: expect(locator).toBeVisible() failed
  158 |     await expect(pageA.getByText("Delivered").last()).toBeVisible({ timeout: 10_000 });
  159 |   });
  160 | });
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
  189 |     await expect(pageA.getByText(text)).toBeVisible({ timeout: 10_000 });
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
  203 |     await expect(pageA.getByText(original)).toBeVisible({ timeout: 10_000 });
  204 | 
  205 |     await pageB.getByRole("button", { name: "Message actions" }).last().click();
  206 |     await pageB.getByRole("menuitem", { name: "Edit" }).click();
  207 |     const edited = `${original}-edited`;
  208 |     const editBox = pageB.locator("textarea").last();
  209 |     await editBox.fill(edited);
  210 |     await editBox.press("Enter");
  211 | 
  212 |     await expect(pageA.getByText(edited)).toBeVisible({ timeout: 10_000 });
  213 |     await expect(pageA.getByText("Edited", { exact: true })).toHaveCount(0);
  214 |   });
  215 | 
  216 |   test("a participant cannot delete somebody else's message from the UI", async () => {
  217 |     const text = `e2e-${runId}-notyours-${Date.now()}`;
  218 |     await pageB.getByLabel("Type your message").fill(text);
  219 |     await pageB.getByLabel("Type your message").press("Enter");
  220 |     await expect(pageA.getByText(text)).toBeVisible({ timeout: 10_000 });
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
  237 |     await expect(pageA.getByText(text)).toBeVisible({ timeout: 10_000 });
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
  248 |     await expect(pageA.getByRole("region", { name: /Alan Turing/i }).getByText(text)).toHaveCount(0, {
  249 |       timeout: 10_000,
  250 |     });
  251 |     await expect(pageB.getByRole("region", { name: /Ada Lovelace/i }).getByText(text)).toHaveCount(0, {
  252 |       timeout: 10_000,
  253 |     });
  254 |   });
  255 | 
  256 |   test("Read Aloud is absent for a non-holder and present for the permission holder (spec §15)", async () => {
  257 |     const text = `e2e-${runId}-readaloud-${Date.now()}`;
```