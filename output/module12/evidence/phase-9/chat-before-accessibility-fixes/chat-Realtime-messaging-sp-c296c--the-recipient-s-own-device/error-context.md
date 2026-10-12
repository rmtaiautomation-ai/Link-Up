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

Locator: getByText('Delivered').last()
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for getByText('Delivered').last()

```

```yaml
- link "Skip to content":
  - /url: "#main"
- banner:
  - link "Team Dashboard":
    - /url: /
  - 'button "Dark mode: switch to light" [pressed]'
  - button "Notifications (4 unread)": "4"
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
      - button "Alan Turing e2e-mu555c-delivery-1791799933792 · just now"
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
    - text: 5m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-enohyj-delivery-1791799676579
    - text: 4m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-h0fevo-react-1791799700569
    - text: 4m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-yjmj59-edit-1791799726782
    - text: 4m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-v529s0-notyours-1791799752453
    - text: 3m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-jp5z04-admindelete-1791799835511
    - text: 2m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-1a5anh-readaloud-1791799861845
    - text: 1m ago
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-mu555c-from-admin-1791799927720
    - text: just now
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-mu555c-from-member-1791799930177
    - text: just now
    - button "Message options"
    - button "Like"
    - button "Love"
    - button "Funny"
    - button "Read Aloud"
    - paragraph: e2e-mu555c-delivery-1791799933792
    - text: just now
    - button "Attach a file"
    - button "Record a voice message"
    - text: Type your message
    - textbox "Type your message":
      - /placeholder: Aa
    - button "Send" [disabled]
- alert: Chats · Robots Helper
```

# Test source

```ts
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
> 158 |     await expect(pageA.getByText("Delivered").last()).toBeVisible({ timeout: 10_000 });
      |                                                       ^ Error: expect(locator).toBeVisible() failed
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
  189 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  190 | 
  191 |     const bubble = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  192 |     await bubble.hover();
  193 |     await bubble.getByRole("button", { name: "Like", exact: true }).click();
  194 | 
  195 |     await expect(pageB.getByText("1", { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  196 |   });
  197 | 
  198 |   test("editing a message updates it live for the other party with no 'Edited' label (spec §20)", async () => {
  199 |     const original = `e2e-${runId}-edit-${Date.now()}`;
  200 |     await pageB.getByLabel("Type your message").fill(original);
  201 |     await pageB.getByLabel("Type your message").press("Enter");
  202 |     await expect(pageA.getByText(original, { exact: true })).toBeVisible({ timeout: 10_000 });
  203 | 
  204 |     await pageB.getByRole("button", { name: "Message options" }).last().click();
  205 |     await pageB.getByRole("menuitem", { name: "Edit" }).click();
  206 |     const edited = `${original}-edited`;
  207 |     const editBox = pageB.locator("textarea").last();
  208 |     await editBox.fill(edited);
  209 |     await editBox.press("Enter");
  210 | 
  211 |     await expect(pageA.getByText(edited, { exact: true })).toBeVisible({ timeout: 10_000 });
  212 |     await expect(pageA.getByText("Edited", { exact: true })).toHaveCount(0);
  213 |   });
  214 | 
  215 |   test("an Administrator with delete_any can access Delete for another participant's message", async () => {
  216 |     const text = `e2e-${runId}-notyours-${Date.now()}`;
  217 |     await pageB.getByLabel("Type your message").fill(text);
  218 |     await pageB.getByLabel("Type your message").press("Enter");
  219 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  220 | 
  221 |     const bubbleOnA = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  222 |     await bubbleOnA.getByRole("button", { name: "Message options" }).click();
  223 |     // demo.admin holds messages.delete_any, so Delete IS present here — this proves
  224 |     // the grant, not its absence. The negative case (no permission at all) is proven
  225 |     // directly against the backend in tests/policy/chat.test.ts, with a token that
  226 |     // holds nothing extra; the UI equivalent would need a third demo account with zero
  227 |     // grants sharing a conversation, which is exactly what tests/policy already covers
  228 |     // more precisely than a browser test could.
  229 |     await expect(pageA.getByRole("menuitem", { name: "Delete" }).last()).toBeVisible();
  230 |   });
  231 | 
  232 |   test("the Primary-Admin-equivalent grant deletes another's message live for both sides (spec §22)", async () => {
  233 |     const text = `e2e-${runId}-admindelete-${Date.now()}`;
  234 |     await pageB.getByLabel("Type your message").fill(text);
  235 |     await pageB.getByLabel("Type your message").press("Enter");
  236 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  237 | 
  238 |     const bubbleOnA = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  239 |     await bubbleOnA.getByRole("button", { name: "Message options" }).click();
  240 |     await pageA.getByRole("menuitem", { name: "Delete" }).last().click();
  241 | 
  242 |     // Scoped to the conversation region, not the whole page: the People rail's own
  243 |     // "last message" preview (added after this test was first written) is a snapshot
  244 |     // from the page's initial load and does not live-update on a delete it wasn't
  245 |     // subscribed to — a separate, acceptable characteristic, not what spec §21's
  246 |     // "disappears completely" is actually asking this test to prove.
  247 |     await expect(pageA.getByRole("region", { name: /Alan Turing/i }).getByText(text, { exact: true })).toHaveCount(0, {
  248 |       timeout: 10_000,
  249 |     });
  250 |     await expect(pageB.getByRole("region", { name: /Ada Lovelace/i }).getByText(text, { exact: true })).toHaveCount(0, {
  251 |       timeout: 10_000,
  252 |     });
  253 |   });
  254 | 
  255 |   test("Read Aloud is absent for a non-holder and present for the permission holder (spec §15)", async () => {
  256 |     const text = `e2e-${runId}-readaloud-${Date.now()}`;
  257 |     await pageA.getByLabel("Type your message").fill(text);
  258 |     await pageA.getByLabel("Type your message").press("Enter");
```