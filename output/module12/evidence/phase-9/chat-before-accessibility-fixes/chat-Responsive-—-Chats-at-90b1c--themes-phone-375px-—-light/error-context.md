# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: chat.spec.ts >> Responsive — Chats at 375 / 768 / 1440, both themes >> phone 375px — light
- Location: tests\e2e\chat.spec.ts:408:11

# Error details

```
Error: text below the 16px floor

expect(received).toEqual(expected) // deep equality

- Expected  - 1
+ Received  + 6

- Array []
+ Array [
+   Object {
+     "size": "11px",
+     "text": "11",
+   },
+ ]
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
        - generic [ref=f1e12]:
          - 'button "Light mode: switch to dark" [ref=f1e13] [cursor=pointer]'
          - button "Notifications (11 unread)" [ref=f1e18] [cursor=pointer]:
            - generic [ref=f1e22]: "11"
          - link "Settings" [ref=f1e23] [cursor=pointer]:
            - /url: /settings
          - button "Log out" [ref=f1e28] [cursor=pointer]
    - main [ref=f1e29]:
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
            - button "Alan Turing e2e-pt1353-offline-1791800148688 · just now" [ref=f1e44] [cursor=pointer]:
              - generic [ref=f1e45]: AT
              - generic [ref=f1e47]:
                - generic [ref=f1e48]: Alan Turing
                - generic [ref=f1e49]: e2e-pt1353-offline-1791800148688 · just now
          - listitem [ref=f1e51]:
            - button "Grace Hopper Say hi!" [ref=f1e52] [cursor=pointer]:
              - generic [ref=f1e53]: GH
              - generic [ref=f1e55]:
                - generic [ref=f1e56]: Grace Hopper
                - generic [ref=f1e57]: Say hi!
          - listitem [ref=f1e58]:
            - button "Horace White Say hi!" [ref=f1e59] [cursor=pointer]:
              - generic [ref=f1e61]:
                - generic [ref=f1e62]: Horace White
                - generic [ref=f1e63]: Say hi!
          - listitem [ref=f1e64]:
            - button "Ivan Kent Say hi!" [ref=f1e65] [cursor=pointer]:
              - generic [ref=f1e66]: IK
              - generic [ref=f1e68]:
                - generic [ref=f1e69]: Ivan Kent
                - generic [ref=f1e70]: Say hi!
          - listitem [ref=f1e71]:
            - button "Mike Say hi!" [ref=f1e72] [cursor=pointer]:
              - generic [ref=f1e73]: M
              - generic [ref=f1e75]:
                - generic [ref=f1e76]: Mike
                - generic [ref=f1e77]: Say hi!
          - listitem [ref=f1e78]:
            - button "Rommel Tima Say hi!" [ref=f1e79] [cursor=pointer]:
              - generic [ref=f1e81]:
                - generic [ref=f1e82]: Rommel Tima
                - generic [ref=f1e83]: Say hi!
  - alert [ref=f1e84]
```

# Test source

```ts
  6   | config({ path: ".env.local", quiet: true });
  7   | 
  8   | /**
  9   |  * Module 4, Phase 8 — Chat & Conversations proven in a real browser.
  10  |  *
  11  |  * The database is where authorization lives (tests/policy/chat.test.ts attacks it
  12  |  * directly with real tokens). This file proves the interface, and in particular the
  13  |  * one claim a policy test cannot make on its own: that a message genuinely arrives in
  14  |  * a SECOND open browser without a reload (spec §24) — every "live" test below uses two
  15  |  * real signed-in Page instances for exactly that reason.
  16  |  *
  17  |  * demo.admin holds accessibility.read_aloud and messages.delete_any for this module
  18  |  * (scripts/seed-demo-users.mjs) — demo evidence grants, not production defaults; see
  19  |  * that file's comment. Messages sent by these tests are left in the demo.admin ↔
  20  |  * demo.member conversation on purpose, the same way Module 2's sample seed leaves
  21  |  * persistent demo history — nothing here is real Robots Helper data.
  22  |  */
  23  | 
  24  | const DEMO_PASSWORD = "RobotsHelper!2026";
  25  | const runId = Math.random().toString(36).slice(2, 8);
  26  | 
  27  | // Fake media device flags, scoped to this ONE file (not playwright.config.ts) per the
  28  | // risk noted in MODULE-4-PLAN.md — Playwright only allows launchOptions at file level,
  29  | // not inside a describe block, so this applies to the whole file rather than only the
  30  | // "Voice messages" tests below. Harmless for tests that never call getUserMedia.
  31  | test.use({
  32  |   permissions: ["microphone"],
  33  |   launchOptions: {
  34  |     args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  35  |   },
  36  | });
  37  | 
  38  | async function signIn(page: Page, email: string) {
  39  |   await signInQa(page, email, DEMO_PASSWORD);
  40  | }
  41  | 
  42  | async function openDirectChat(page: Page, otherName: RegExp) {
  43  |   await page.goto("/chats");
  44  |   await page.getByRole("button", { name: otherName }).click();
  45  |   await page.waitForURL(/\/chats\?c=/);
  46  |   await page.getByLabel("Type your message").waitFor({ state: "visible" });
  47  |   // The Realtime WebSocket subscription in ConversationView's effect needs a brief
  48  |   // moment after the composer paints to actually reach SUBSCRIBED. warmUpRoutes()
  49  |   // below pre-compiles the dev server's routes before any timed test runs, which is
  50  |   // the fix for the bulk of what looked like flakiness here; this remaining wait
  51  |   // covers the WebSocket handshake specifically, on an already-warm server.
  52  |   await page.waitForTimeout(1000);
  53  | }
  54  | 
  55  | /**
  56  |  * Next's dev server (which is what "npm run dev" in playwright.config.ts's webServer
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
> 106 |   expect(tooSmall, "text below the 16px floor").toEqual([]);
      |                                                 ^ Error: text below the 16px floor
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
```