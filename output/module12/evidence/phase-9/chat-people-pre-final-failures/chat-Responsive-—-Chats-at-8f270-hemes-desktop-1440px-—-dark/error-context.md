# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: chat.spec.ts >> Responsive — Chats at 375 / 768 / 1440, both themes >> desktop 1440px — dark
- Location: tests\e2e\chat.spec.ts:408:11

# Error details

```
Error: expect(received).toBeLessThan(expected)

Expected: < 80
Received:   81.25
```

# Page snapshot

```yaml
- generic [active] [ref=f2e1]:
  - link "Skip to content" [ref=f2e2] [cursor=pointer]:
    - /url: "#main"
  - generic [ref=f2e3]:
    - banner [ref=f2e4]:
      - generic [ref=f2e5]:
        - link "Team Dashboard" [ref=f2e6] [cursor=pointer]:
          - /url: /
        - generic [ref=f2e13]:
          - 'button "Dark mode: switch to light" [pressed] [ref=f2e14] [cursor=pointer]'
          - button "Notifications (18 unread)" [ref=f2e18] [cursor=pointer]:
            - generic [ref=f2e22]: "18"
          - link "Settings" [ref=f2e23] [cursor=pointer]:
            - /url: /settings
          - button "Log out" [ref=f2e28] [cursor=pointer]
    - main [ref=f2e29]:
      - generic [ref=f2e30]:
        - generic [ref=f2e32]:
          - generic [ref=f2e33]:
            - generic [ref=f2e34]:
              - heading "Chats" [level=1] [ref=f2e35]
              - textbox "Search Messenger" [ref=f2e37]
            - generic [ref=f2e38]:
              - button "People" [ref=f2e39] [cursor=pointer]
              - button "Teams" [ref=f2e40] [cursor=pointer]
          - list [ref=f2e42]:
            - listitem [ref=f2e43]:
              - button "Alan Turing e2e-0yqim5-offline-1791800433128 · 1m ago" [ref=f2e44] [cursor=pointer]:
                - generic [ref=f2e45]: AT
                - generic [ref=f2e47]:
                  - generic [ref=f2e48]: Alan Turing
                  - generic [ref=f2e49]: e2e-0yqim5-offline-1791800433128 · 1m ago
            - listitem [ref=f2e50]:
              - button "Grace Hopper Say hi!" [ref=f2e51] [cursor=pointer]:
                - generic [ref=f2e52]: GH
                - generic [ref=f2e54]:
                  - generic [ref=f2e55]: Grace Hopper
                  - generic [ref=f2e56]: Say hi!
            - listitem [ref=f2e57]:
              - button "Horace White Say hi!" [ref=f2e58] [cursor=pointer]:
                - generic [ref=f2e60]:
                  - generic [ref=f2e61]: Horace White
                  - generic [ref=f2e62]: Say hi!
            - listitem [ref=f2e63]:
              - button "Ivan Kent Say hi!" [ref=f2e64] [cursor=pointer]:
                - generic [ref=f2e65]: IK
                - generic [ref=f2e67]:
                  - generic [ref=f2e68]: Ivan Kent
                  - generic [ref=f2e69]: Say hi!
            - listitem [ref=f2e70]:
              - button "Mike Say hi!" [ref=f2e71] [cursor=pointer]:
                - generic [ref=f2e72]: M
                - generic [ref=f2e74]:
                  - generic [ref=f2e75]: Mike
                  - generic [ref=f2e76]: Say hi!
            - listitem [ref=f2e77]:
              - button "Rommel Tima Say hi!" [ref=f2e78] [cursor=pointer]:
                - generic [ref=f2e80]:
                  - generic [ref=f2e81]: Rommel Tima
                  - generic [ref=f2e82]: Say hi!
        - region "Alan Turing" [ref=f2e85]:
          - generic [ref=f2e86]:
            - generic [ref=f2e87]:
              - generic [ref=f2e88]: A
              - generic [ref=f2e89]:
                - heading "Alan Turing" [level=1] [ref=f2e90]
                - generic [ref=f2e91]: Active now
            - button "Start call with Alan Turing" [ref=f2e93] [cursor=pointer]
          - generic [ref=f2e96]:
            - generic [ref=f2e97]:
              - generic [ref=f2e98]:
                - button "Message options" [ref=f2e100] [cursor=pointer]
                - generic [ref=f2e105]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e107]: e2e-awlt1h-from-admin-1791799651571
              - generic [ref=f2e108]:
                - img "Delivered" [ref=f2e109]
                - text: 14m ago
            - generic [ref=f2e113]:
              - generic [ref=f2e114]:
                - button "Message options" [ref=f2e116] [cursor=pointer]
                - generic [ref=f2e121]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e123]: e2e-enohyj-delivery-1791799676579
              - generic [ref=f2e124]:
                - img "Delivered" [ref=f2e125]
                - text: 14m ago
            - generic [ref=f2e129]:
              - generic [ref=f2e130]:
                - button "Message options" [ref=f2e132] [cursor=pointer]
                - generic [ref=f2e137]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e139]: e2e-h0fevo-react-1791799700569
              - generic [ref=f2e140]: 13m ago
            - generic [ref=f2e141]:
              - generic [ref=f2e142]:
                - button "Message options" [ref=f2e144] [cursor=pointer]
                - generic [ref=f2e149]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e151]: e2e-yjmj59-edit-1791799726782
              - generic [ref=f2e152]: 13m ago
            - generic [ref=f2e153]:
              - generic [ref=f2e154]:
                - button "Message options" [ref=f2e156] [cursor=pointer]
                - generic [ref=f2e161]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e163]: e2e-v529s0-notyours-1791799752453
              - generic [ref=f2e164]: 12m ago
            - generic [ref=f2e165]:
              - generic [ref=f2e166]:
                - button "Message options" [ref=f2e168] [cursor=pointer]
                - generic [ref=f2e173]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e175]: e2e-jp5z04-admindelete-1791799835511
              - generic [ref=f2e176]: 11m ago
            - generic [ref=f2e177]:
              - generic [ref=f2e178]:
                - button "Message options" [ref=f2e180] [cursor=pointer]
                - generic [ref=f2e185]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e187]: e2e-1a5anh-readaloud-1791799861845
              - generic [ref=f2e188]:
                - img "Delivered" [ref=f2e189]
                - text: 11m ago
            - generic [ref=f2e193]:
              - generic [ref=f2e194]:
                - button "Message options" [ref=f2e196] [cursor=pointer]
                - generic [ref=f2e201]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e203]: e2e-mu555c-from-admin-1791799927720
              - generic [ref=f2e204]:
                - img "Delivered" [ref=f2e205]
                - text: 10m ago
            - generic [ref=f2e209]:
              - generic [ref=f2e210]:
                - button "Message options" [ref=f2e212] [cursor=pointer]
                - generic [ref=f2e217]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e219]: e2e-mu555c-from-member-1791799930177
              - generic [ref=f2e220]: 9m ago
            - generic [ref=f2e221]:
              - generic [ref=f2e222]:
                - button "Message options" [ref=f2e224] [cursor=pointer]
                - generic [ref=f2e229]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e231]: e2e-mu555c-delivery-1791799933792
              - generic [ref=f2e232]:
                - img "Delivered" [ref=f2e233]
                - text: 9m ago
            - generic [ref=f2e237]:
              - generic [ref=f2e238]:
                - button "Message options" [ref=f2e240] [cursor=pointer]
                - generic [ref=f2e245]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e247]: e2e-d8ivlh-react-1791799971025
              - generic [ref=f2e248]: 9m ago
            - generic [ref=f2e249]:
              - generic [ref=f2e250]:
                - button "Message options" [ref=f2e252] [cursor=pointer]
                - generic [ref=f2e257]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e259]: e2e-qi21g0-edit-1791800056631
              - generic [ref=f2e260]: 7m ago
            - generic [ref=f2e261]:
              - generic [ref=f2e262]:
                - button "Message options" [ref=f2e264] [cursor=pointer]
                - generic [ref=f2e269]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e271]: e2e-qi21g0-edit-1791800056631-edited
              - generic [ref=f2e272]: 7m ago
            - generic [ref=f2e273]:
              - generic [ref=f2e274]:
                - button "Message options" [ref=f2e276] [cursor=pointer]
                - generic [ref=f2e281]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e283]: e2e-qi21g0-notyours-1791800063311
              - generic [ref=f2e284]: 7m ago
            - generic [ref=f2e285]:
              - generic [ref=f2e286]:
                - button "Message options" [ref=f2e288] [cursor=pointer]
                - generic [ref=f2e293]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e295]: e2e-qi21g0-readaloud-1791800073201
              - generic [ref=f2e296]:
                - img "Delivered" [ref=f2e297]
                - text: 7m ago
            - generic [ref=f2e301]:
              - generic [ref=f2e302]:
                - button "Message options" [ref=f2e304] [cursor=pointer]
                - generic [ref=f2e309]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e311]: e2e-pt1353-offline-1791800148688
              - generic [ref=f2e312]: 6m ago
            - generic [ref=f2e313]:
              - generic [ref=f2e314]:
                - button "Message options" [ref=f2e316] [cursor=pointer]
                - generic [ref=f2e321]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e323]: e2e-tatwy2-from-admin-1791800255336
              - generic [ref=f2e324]:
                - img "Delivered" [ref=f2e325]
                - text: 4m ago
            - generic [ref=f2e329]:
              - generic [ref=f2e330]:
                - button "Message options" [ref=f2e332] [cursor=pointer]
                - generic [ref=f2e337]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e339]: e2e-tatwy2-from-member-1791800256803
              - generic [ref=f2e340]: 4m ago
            - generic [ref=f2e341]:
              - generic [ref=f2e342]:
                - button "Message options" [ref=f2e344] [cursor=pointer]
                - generic [ref=f2e349]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e351]: e2e-tatwy2-delivery-1791800260613
              - generic [ref=f2e352]:
                - img "Delivered" [ref=f2e353]
                - text: 4m ago
            - generic [ref=f2e357]:
              - generic [ref=f2e358]:
                - button "Message options" [ref=f2e360] [cursor=pointer]
                - generic [ref=f2e365]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e367]: e2e-tatwy2-react-1791800281456
                  - group "Reactions" [ref=f2e368]:
                    - button "1" [pressed] [ref=f2e369] [cursor=pointer]:
                      - generic [ref=f2e370]: 👍
              - generic [ref=f2e372]: 4m ago
            - generic [ref=f2e373]:
              - generic [ref=f2e374]:
                - button "Message options" [ref=f2e376] [cursor=pointer]
                - generic [ref=f2e381]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e383]: e2e-tatwy2-edit-1791800288025
              - generic [ref=f2e384]: 3m ago
            - generic [ref=f2e385]:
              - generic [ref=f2e386]:
                - button "Message options" [ref=f2e388] [cursor=pointer]
                - generic [ref=f2e393]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e395]: e2e-tatwy2-edit-1791800288025-edited
              - generic [ref=f2e396]: 3m ago
            - generic [ref=f2e397]:
              - generic [ref=f2e398]:
                - button "Message options" [ref=f2e400] [cursor=pointer]
                - generic [ref=f2e405]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e407]: e2e-tatwy2-notyours-1791800294785
              - generic [ref=f2e408]: 3m ago
            - generic [ref=f2e409]:
              - generic [ref=f2e410]:
                - button "Message options" [ref=f2e412] [cursor=pointer]
                - generic [ref=f2e417]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e419]: e2e-tatwy2-admindelete-1791800297757
              - generic [ref=f2e420]: 3m ago
            - generic [ref=f2e421]:
              - generic [ref=f2e422]:
                - button "Message options" [ref=f2e424] [cursor=pointer]
                - generic [ref=f2e429]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e431]: e2e-9at0eu-readaloud-1791800382132
              - generic [ref=f2e432]:
                - img "Delivered" [ref=f2e433]
                - text: 2m ago
            - generic [ref=f2e437]:
              - generic [ref=f2e438]:
                - button "Message options" [ref=f2e440] [cursor=pointer]
                - generic [ref=f2e445]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e447]: e2e-0yqim5-offline-1791800433128
              - generic [ref=f2e448]: 1m ago
            - generic [ref=f2e449]:
              - generic [ref=f2e450]:
                - button "Message options" [ref=f2e452] [cursor=pointer]
                - generic [ref=f2e457]:
                  - generic "Quick reactions":
                    - button "Like":
                      - generic: 👍
                    - button "Love":
                      - generic: ❤️
                    - button "Funny":
                      - generic: 😂
                    - generic:
                      - button "Read Aloud"
                  - paragraph [ref=f2e459]: e2e-sp97j4-long-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-end
              - generic [ref=f2e460]:
                - img "Sent" [ref=f2e461]
                - text: just now
          - generic [ref=f2e465]:
            - generic [ref=f2e466]:
              - button [ref=f2e467]
              - button "Attach a file" [ref=f2e468] [cursor=pointer]
              - button "Record a voice message" [ref=f2e471] [cursor=pointer]
            - generic [ref=f2e475]:
              - generic [ref=f2e476]: Type your message
              - textbox "Type your message" [disabled] [ref=f2e477]:
                - /placeholder: Aa
            - button "Send" [disabled] [ref=f2e478] [cursor=pointer]
  - alert [ref=f2e481]
```

# Test source

```ts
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
  362 |     await page.getByRole("button", { name: "Stop recording" }).click();
  363 |     await expect(page.getByRole("button", { name: "Discard recording" })).toBeVisible({ timeout: 5_000 });
  364 | 
  365 |     const before = await page.getByText("Voice Message").count();
  366 |     await page.getByRole("button", { name: "Discard recording" }).click();
  367 |     await expect(page.getByRole("button", { name: "Record a voice message" })).toBeVisible();
  368 |     expect(await page.getByText("Voice Message").count()).toBe(before);
  369 |   });
  370 | });
  371 | 
  372 | // ===========================================================================
  373 | test.describe("Offline behaviour (spec §39, §40)", () => {
  374 |   test("a message typed offline is queued, not lost, and sends automatically on reconnect", async ({ browser }) => {
  375 |     const ctxA = await browser.newContext();
  376 |     const ctxB = await browser.newContext();
  377 |     const pageA = await ctxA.newPage();
  378 |     const pageB = await ctxB.newPage();
  379 |     await signIn(pageA, "demo.admin@example.com");
  380 |     await signIn(pageB, "demo.member@example.com");
  381 |     await openDirectChat(pageA, /Alan Turing/i);
  382 |     await openDirectChat(pageB, /Ada Lovelace/i);
  383 | 
  384 |     await ctxB.setOffline(true);
  385 |     const text = `e2e-${runId}-offline-${Date.now()}`;
  386 |     await pageB.getByLabel("Type your message").fill(text);
  387 |     await pageB.getByLabel("Type your message").press("Enter");
  388 | 
  389 |     await expect(pageB.getByRole("status").filter({ hasText: "Offline" })).toBeVisible({ timeout: 5_000 });
  390 |     await expect(pageB.getByText(/could not be sent/i)).toBeVisible({ timeout: 5_000 });
  391 | 
  392 |     await ctxB.setOffline(false);
  393 |     await expect(pageA.getByText(text, { exact: true })).toBeVisible({ timeout: 20_000 });
  394 | 
  395 |     await ctxA.close();
  396 |     await ctxB.close();
  397 |   });
  398 | });
  399 | 
  400 | // ===========================================================================
  401 | test.describe("Responsive — Chats at 375 / 768 / 1440, both themes", () => {
  402 |   for (const theme of ["light", "dark"] as const) {
  403 |     for (const vp of [
  404 |       { name: "phone", width: 375, height: 900 },
  405 |       { name: "tablet", width: 768, height: 1000 },
  406 |       { name: "desktop", width: 1440, height: 1000 },
  407 |     ]) {
  408 |       test(`${vp.name} ${vp.width}px — ${theme}`, async ({ page }) => {
  409 |         await setTheme(page, theme);
  410 |         await page.setViewportSize({ width: vp.width, height: vp.height });
  411 |         await signIn(page, "demo.admin@example.com");
  412 | 
  413 |         await page.goto("/chats");
  414 |         await assertNoHorizontalOverflow(page, vp.width);
  415 |         await assertTypeFloor(page);
  416 | 
  417 |         // A deliberately long message exercises wrapping (spec §23).
  418 |         await openDirectChat(page, /Alan Turing/i);
  419 |         const longText = `e2e-${runId}-long-` + "a".repeat(150) + "-end";
  420 |         await page.getByLabel("Type your message").fill(longText);
  421 |         await page.getByLabel("Type your message").press("Enter");
  422 |         // Scoped to the conversation region: the People rail also shows a "last
  423 |         // message" preview snippet of this same long text now, which is the correct
  424 |         // new behaviour, not a duplicate to avoid — just not what this line means to
  425 |         // check (that the message itself wraps inside the conversation box).
  426 |         await expect(
  427 |           page.getByRole("region", { name: /Alan Turing/i }).getByText(longText, { exact: false }),
  428 |         ).toBeVisible({ timeout: 10_000 });
  429 |         await assertNoHorizontalOverflow(page, vp.width);
  430 |         await assertTypeFloor(page);
  431 | 
  432 |         if (vp.name === "desktop") {
  433 |           const boxWidth = await page
  434 |             .locator('section[aria-label="Alan Turing"]')
  435 |             .evaluate((el) => el.getBoundingClientRect().width);
  436 |           const pct = (boxWidth / vp.width) * 100;
  437 |           expect(pct, `conversation box is ${pct.toFixed(1)}% of viewport, expected ~70%`).toBeGreaterThan(55);
> 438 |           expect(pct).toBeLessThan(80);
      |                       ^ Error: expect(received).toBeLessThan(expected)
  439 |           await page.screenshot({ path: `screenshots/chats-${theme}.png`, fullPage: true });
  440 |         }
  441 |         if (vp.name === "phone" && theme === "light") {
  442 |           await page.screenshot({ path: "screenshots/chats-phone.png", fullPage: true });
  443 |         }
  444 |         if (vp.name === "tablet" && theme === "light") {
  445 |           await page.screenshot({ path: "screenshots/chats-tablet.png", fullPage: true });
  446 |         }
  447 |       });
  448 |     }
  449 |   }
  450 | });
  451 | 
  452 | // ===========================================================================
  453 | test.describe("Accessibility (spec §37, §38)", () => {
  454 |   test("every enabled control on /chats has an accessible name and clears 44×44", async ({ page }) => {
  455 |     await signIn(page, "demo.admin@example.com");
  456 |     await openDirectChat(page, /Alan Turing/i);
  457 | 
  458 |     const controls = page.locator("main button:not([disabled]), main a[href]");
  459 |     const count = await controls.count();
  460 |     expect(count).toBeGreaterThan(0);
  461 | 
  462 |     for (let i = 0; i < count; i++) {
  463 |       const control = controls.nth(i);
  464 |       const name = (await control.innerText().catch(() => "")) || (await control.getAttribute("aria-label"));
  465 |       expect(!!name && name.trim().length > 0, `control ${i} has no accessible name`).toBeTruthy();
  466 | 
  467 |       const box = await control.boundingBox();
  468 |       if (!box) continue;
  469 |       expect(box.height, `control ${i} ("${name}") height`).toBeGreaterThanOrEqual(44);
  470 |     }
  471 |   });
  472 | 
  473 |   test("the composer and Send are keyboard reachable and usable", async ({ page }) => {
  474 |     await signIn(page, "demo.admin@example.com");
  475 |     await openDirectChat(page, /Alan Turing/i);
  476 | 
  477 |     const composer = page.getByLabel("Type your message");
  478 |     await composer.focus();
  479 |     await expect(composer).toBeFocused();
  480 | 
  481 |     const text = `e2e-${runId}-kbd-${Date.now()}`;
  482 |     await composer.fill(text);
  483 |     await composer.press("Enter");
  484 |     await expect(page.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  485 |   });
  486 | });
  487 | 
```