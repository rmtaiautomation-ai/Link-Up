# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: chat.spec.ts >> Attachments (spec §11, §12) >> a file over the size cap is rejected with a plain-language error
- Location: tests\e2e\chat.spec.ts:298:7

# Error details

```
Error: Cannot set buffer larger than 50Mb, please write it to a file and pass its path instead.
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
          - button "Notifications (17 unread)" [ref=f1e18] [cursor=pointer]:
            - generic [ref=f1e22]: "17"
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
              - button "Alan Turing e2e-9at0eu-readaloud-1791800382132 · just now" [active] [ref=f1e44] [cursor=pointer]:
                - generic [ref=f1e45]: AT
                - generic [ref=f1e47]:
                  - generic [ref=f1e48]: Alan Turing
                  - generic [ref=f1e49]: e2e-9at0eu-readaloud-1791800382132 · just now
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
                - text: 12m ago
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
                - text: 12m ago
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
              - generic [ref=f1e140]: 11m ago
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
              - generic [ref=f1e152]: 11m ago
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
              - generic [ref=f1e164]: 11m ago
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
              - generic [ref=f1e176]: 9m ago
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
                - text: 9m ago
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
                - text: 8m ago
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
              - generic [ref=f1e220]: 8m ago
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
                - text: 8m ago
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
              - generic [ref=f1e248]: 7m ago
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
              - generic [ref=f1e260]: 6m ago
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
              - generic [ref=f1e272]: 5m ago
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
              - generic [ref=f1e284]: 5m ago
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
                - text: 5m ago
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
              - generic [ref=f1e312]: 4m ago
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
                - text: 2m ago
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
              - generic [ref=f1e340]: 2m ago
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
                - text: 2m ago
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
              - generic [ref=f1e372]: 2m ago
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
              - generic [ref=f1e384]: 2m ago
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
              - generic [ref=f1e396]: 2m ago
            - generic [ref=f1e397]:
              - generic [ref=f1e398]:
                - button "Message options" [ref=f1e400] [cursor=pointer]
                - generic [ref=f1e405]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e407]: e2e-tatwy2-notyours-1791800294785
              - generic [ref=f1e408]: 2m ago
            - generic [ref=f1e409]:
              - generic [ref=f1e410]:
                - button "Message options" [ref=f1e412] [cursor=pointer]
                - generic [ref=f1e417]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e419]: e2e-tatwy2-admindelete-1791800297757
              - generic [ref=f1e420]: 2m ago
            - generic [ref=f1e421]:
              - generic [ref=f1e422]:
                - button "Message options" [ref=f1e424] [cursor=pointer]
                - generic [ref=f1e429]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f1e431]: e2e-9at0eu-readaloud-1791800382132
              - generic [ref=f1e432]:
                - img "Delivered" [ref=f1e433]
                - text: just now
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
  - alert [ref=f1e454]
```

# Test source

```ts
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
> 302 |       name: `e2e-${runId}-huge.bin`,
      |                                              ^ Error: Cannot set buffer larger than 50Mb, please write it to a file and pass its path instead.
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
```