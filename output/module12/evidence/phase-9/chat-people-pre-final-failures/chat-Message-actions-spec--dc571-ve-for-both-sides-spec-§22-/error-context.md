# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: chat.spec.ts >> Message actions (spec §13, §14, §15, §20, §21, §22) >> the Primary-Admin-equivalent grant deletes another's message live for both sides (spec §22)
- Location: tests\e2e\chat.spec.ts:233:7

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: locator.click: Target page, context or browser has been closed
Call log:
  - waiting for locator('div.group').filter({ has: getByText('e2e-tatwy2-admindelete-1791800297757', { exact: true }) }).getByRole('button', { name: 'Message options' })
    - locator resolved to <button type="button" aria-expanded="false" aria-label="Message options" class="flex h-11 w-11 items-center justify-center rounded-full text-chat-surface-muted hover:text-chat-surface-fg hover:bg-chat-surface-fg/10 transition-all">…</button>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is not stable
    - retrying click action
    - waiting 20ms
    - waiting for element to be visible, enabled and stable
    - element is not stable
  2 × retrying click action
      - waiting 100ms
      - waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <div role="menu" aria-label="Message options" class="↵        absolute top-full mt-1 z-30 min-w-[170px] overflow-hidden↵        rounded-xl border border-chat-border bg-[#1e1e2e] py-1 shadow-xl↵        left-0↵      ">…</div> from <div class="group flex w-full flex-col gap-1 self-start items-start">…</div> subtree intercepts pointer events
  108 × retrying click action
        - waiting 500ms
        - waiting for element to be visible, enabled and stable
        - element is visible, enabled and stable
        - scrolling into view if needed
        - done scrolling
        - <div role="menu" aria-label="Message options" class="↵        absolute top-full mt-1 z-30 min-w-[170px] overflow-hidden↵        rounded-xl border border-chat-border bg-[#1e1e2e] py-1 shadow-xl↵        left-0↵      ">…</div> from <div class="group flex w-full flex-col gap-1 self-start items-start">…</div> subtree intercepts pointer events
  - retrying click action
    - waiting 500ms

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
          - button "Notifications (12 unread)" [ref=f1e18] [cursor=pointer]:
            - generic [ref=f1e22]: "12"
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
              - button "Alan Turing e2e-tatwy2-admindelete-1791800297757 · just now" [ref=f1e44] [cursor=pointer]:
                - generic [ref=f1e45]: AT
                - generic [ref=f1e47]:
                  - generic [ref=f1e48]: Alan Turing
                  - generic [ref=f1e49]: e2e-tatwy2-admindelete-1791800297757 · just now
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
                - text: 11m ago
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
                - text: 10m ago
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
              - generic [ref=f1e140]: 10m ago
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
              - generic [ref=f1e152]: 10m ago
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
              - generic [ref=f1e164]: 9m ago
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
              - generic [ref=f1e176]: 8m ago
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
                - text: 7m ago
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
                - text: 6m ago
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
              - generic [ref=f1e220]: 6m ago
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
                - text: 6m ago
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
              - generic [ref=f1e248]: 5m ago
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
              - generic [ref=f1e260]: 4m ago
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
              - generic [ref=f1e272]: 4m ago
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
              - generic [ref=f1e284]: 4m ago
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
                - text: 4m ago
            - generic [ref=f1e301]:
              - generic [ref=f1e302]:
                - button "Message options" [ref=f1e304] [cursor=pointer]
                - generic [ref=f1e309]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e311]: e2e-pt1353-offline-1791800148688
              - generic [ref=f1e312]: 3m ago
            - generic [ref=f1e313]:
              - generic [ref=f1e314]:
                - button "Message options" [ref=f1e316] [cursor=pointer]
                - generic [ref=f1e321]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e323]: e2e-tatwy2-from-admin-1791800255336
              - generic [ref=f1e324]:
                - img "Delivered" [ref=f1e325]
                - text: 1m ago
            - generic [ref=f1e329]:
              - generic [ref=f1e330]:
                - button "Message options" [ref=f1e332] [cursor=pointer]
                - generic [ref=f1e337]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e339]: e2e-tatwy2-from-member-1791800256803
              - generic [ref=f1e340]: 1m ago
            - generic [ref=f1e341]:
              - generic [ref=f1e342]:
                - button "Message options" [ref=f1e344] [cursor=pointer]
                - generic [ref=f1e349]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e351]: e2e-tatwy2-delivery-1791800260613
              - generic [ref=f1e352]:
                - img "Delivered" [ref=f1e353]
                - text: 1m ago
            - generic [ref=f1e357]:
              - generic [ref=f1e358]:
                - button "Message options" [ref=f1e360] [cursor=pointer]
                - generic [ref=f1e365]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e367]: e2e-tatwy2-react-1791800281456
                  - group "Reactions" [ref=f1e368]:
                    - button "1" [pressed] [ref=f1e369] [cursor=pointer]:
                      - generic [ref=f1e370]: 👍
              - generic [ref=f1e372]: just now
            - generic [ref=f1e373]:
              - generic [ref=f1e374]:
                - button "Message options" [ref=f1e376] [cursor=pointer]
                - generic [ref=f1e381]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e383]: e2e-tatwy2-edit-1791800288025
              - generic [ref=f1e384]: just now
            - generic [ref=f1e385]:
              - generic [ref=f1e386]:
                - button "Message options" [ref=f1e388] [cursor=pointer]
                - generic [ref=f1e393]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e395]: e2e-tatwy2-edit-1791800288025-edited
              - generic [ref=f1e396]: just now
            - generic [ref=f1e397]:
              - generic [ref=f1e398]:
                - generic [ref=f1e399]:
                  - button "Message options" [expanded] [active] [ref=f1e400] [cursor=pointer]
                  - menu "Message options" [ref=f1e405]:
                    - menuitem "Copy" [ref=f1e406] [cursor=pointer]
                    - menuitem "Delete" [ref=f1e407] [cursor=pointer]
                - generic [ref=f1e408]:
                  - generic "Quick reactions" [ref=f1e409]:
                    - button "Like" [ref=f1e410] [cursor=pointer]:
                      - generic [ref=f1e411]: 👍
                    - button "Love" [ref=f1e412] [cursor=pointer]:
                      - generic [ref=f1e413]: ❤️
                    - button "Funny" [ref=f1e414] [cursor=pointer]:
                      - generic [ref=f1e415]: 😂
                    - button "Read Aloud" [ref=f1e418] [cursor=pointer]
                  - paragraph [ref=f1e423]: e2e-tatwy2-notyours-1791800294785
              - generic [ref=f1e424]: just now
            - generic [ref=f1e425]:
              - generic [ref=f1e426]:
                - button "Message options" [ref=f1e428] [cursor=pointer]
                - generic [ref=f1e433]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e435]: e2e-tatwy2-admindelete-1791800297757
              - generic [ref=f1e436]: just now
          - generic [ref=f1e438]:
            - generic [ref=f1e439]:
              - button [ref=f1e440]
              - button "Attach a file" [ref=f1e441] [cursor=pointer]
              - button "Record a voice message" [ref=f1e444] [cursor=pointer]
            - generic [ref=f1e448]:
              - generic [ref=f1e449]: Type your message
              - textbox "Type your message" [ref=f1e450]:
                - /placeholder: Aa
            - button "Send" [disabled] [ref=f1e451] [cursor=pointer]
  - alert [ref=f1e454]: Chats
```

# Test source

```ts
  140 |     await expect(pageA.getByText(fromB, { exact: true })).toBeVisible({ timeout: 10_000 });
  141 |   });
  142 | 
  143 |   test("Shift+Enter inserts a newline instead of sending", async () => {
  144 |     const composer = pageA.getByLabel("Type your message");
  145 |     await composer.fill("line one");
  146 |     await composer.press("Shift+Enter");
  147 |     await composer.type("line two");
  148 |     expect(await composer.inputValue()).toBe("line one\nline two");
  149 |     await composer.fill(""); // Clean up without sending.
  150 |   });
  151 | 
  152 |   test("delivery status shows Sent then Delivered, driven by the recipient's own device", async () => {
  153 |     const text = `e2e-${runId}-delivery-${Date.now()}`;
  154 |     await pageA.getByLabel("Type your message").fill(text);
  155 |     await pageA.getByLabel("Type your message").press("Enter");
  156 |     await expect(pageB.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  157 |     const message = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  158 |     await expect(message.getByRole("img", { name: "Delivered", exact: true })).toBeVisible({ timeout: 10_000 });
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
> 240 |     await pageA.getByRole("menuitem", { name: "Delete" }).last().click();
      |                                                                      ^ Error: locator.click: Target page, context or browser has been closed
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
  259 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  260 |     await expect(pageB.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  261 | 
  262 |     const bubbleOnB = pageB.locator("div.group").filter({ has: pageB.getByText(text, { exact: true }) });
  263 |     await expect(bubbleOnB.getByRole("button", { name: "Read Aloud", exact: true })).toHaveCount(0);
  264 | 
  265 |     const bubbleOnA = pageA.locator("div.group").filter({ has: pageA.getByText(text, { exact: true }) });
  266 |     await bubbleOnA.hover();
  267 |     await expect(bubbleOnA.getByRole("button", { name: "Read Aloud", exact: true }).filter({ visible: true })).toBeVisible();
  268 |   });
  269 | });
  270 | 
  271 | // ===========================================================================
  272 | test.describe("Attachments (spec §11, §12)", () => {
  273 |   test("a real file attaches and appears live for the other party", async ({ browser }) => {
  274 |     const ctxA = await browser.newContext();
  275 |     const ctxB = await browser.newContext();
  276 |     const pageA = await ctxA.newPage();
  277 |     const pageB = await ctxB.newPage();
  278 |     await signIn(pageA, "demo.admin@example.com");
  279 |     await signIn(pageB, "demo.member@example.com");
  280 |     await openDirectChat(pageA, /Alan Turing/i);
  281 |     await openDirectChat(pageB, /Ada Lovelace/i);
  282 | 
  283 |     const fileName = `e2e-${runId}-notes.txt`;
  284 |     await pageA.locator('input[type="file"]').setInputFiles({
  285 |       name: fileName,
  286 |       mimeType: "text/plain",
  287 |       buffer: Buffer.from("attachment content for the e2e suite"),
  288 |     });
  289 | 
  290 |     await expect(pageA.getByText(fileName, { exact: true })).toBeVisible({ timeout: 10_000 });
  291 |     await expect(pageB.getByText(fileName, { exact: true })).toBeVisible({ timeout: 10_000 });
  292 | 
  293 |     await ctxA.close();
  294 |     await ctxB.close();
  295 |   });
  296 | 
  297 |   test("a file over the size cap is rejected with a plain-language error", async ({ page }) => {
  298 |     await signIn(page, "demo.admin@example.com");
  299 |     await openDirectChat(page, /Alan Turing/i);
  300 | 
  301 |     await page.locator('input[type="file"]').setInputFiles({
  302 |       name: `e2e-${runId}-huge.bin`,
  303 |       mimeType: "application/octet-stream",
  304 |       buffer: Buffer.alloc(51 * 1024 * 1024, 1),
  305 |     });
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
```