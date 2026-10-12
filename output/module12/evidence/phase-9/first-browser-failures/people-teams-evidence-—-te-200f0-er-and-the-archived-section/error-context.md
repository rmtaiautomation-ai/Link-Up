# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: people-teams.spec.ts >> evidence — team detail with a leader, and the archived section
- Location: tests\e2e\people-teams.spec.ts:253:5

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: 'Restore team' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByRole('button', { name: 'Restore team' })

```

```yaml
- link "Skip to content":
  - /url: "#main"
- banner:
  - link "Team Dashboard":
    - /url: /
  - 'button "Dark mode: switch to light" [pressed]'
  - button "Notifications"
  - link "Settings":
    - /url: /settings
  - button "Log out"
- main:
  - link "All teams":
    - /url: /teams
  - heading "E2E TEST nnq2d1 evidence" [level=1]
  - button "Read Aloud"
  - paragraph: 1 member · Active
  - heading "Team settings" [level=2]
  - text: Team name
  - textbox "Team name" [disabled]: E2E TEST nnq2d1 evidence
  - button "Save name" [disabled]
  - paragraph: Archiving hides the team from the active list. Members and history are kept, and it can be restored.
  - button "Archive team" [disabled]
  - list:
    - listitem:
      - text: Alan Turing Leader demo.member@example.com
      - button "Make member"
      - button "Remove from team"
  - heading "Add someone to this team" [level=2]
  - combobox "Person to add to this team":
    - option "Rommel Tima" [selected]
    - option "Ivan Kent"
    - option "Ada Lovelace"
    - option "Grace Hopper"
    - option "Mike"
    - option "Horace White"
  - button "Add to team"
  - paragraph: Robots Helper
- alert: Team · Robots Helper
```

# Test source

```ts
  173 |   await expect(alanRow.getByRole("button", { name: "Make member" })).toBeVisible();
  174 | 
  175 |   await alanRow.getByRole("button", { name: "Remove from team" }).click();
  176 |   await expect(page.locator("main ul > li", { hasText: "Alan Turing" })).toHaveCount(0);
  177 | 
  178 |   // Still a person in the organization.
  179 |   await page.goto("/people");
  180 |   await expect(page.locator("main ul > li", { hasText: "Alan Turing" })).toHaveCount(1);
  181 | });
  182 | 
  183 | // ===========================================================================
  184 | test("someone with no permission sees no admin controls (spec §12/§26)", async ({ page }) => {
  185 |   await signIn(page, "demo.member@example.com");
  186 | 
  187 |   await page.goto("/teams");
  188 |   await expect(page.getByRole("heading", { name: "Teams", exact: true })).toBeVisible();
  189 |   await expect(page.getByRole("button", { name: "Create team" })).toHaveCount(0);
  190 |   // Open a team — no rename/archive controls.
  191 |   await page.locator("main ul > li a[href^='/teams/']").first().click();
  192 |   await page.waitForURL(/\/teams\/[0-9a-f-]+$/);
  193 |   await expect(page.getByRole("button", { name: "Save name" })).toHaveCount(0);
  194 |   await expect(page.getByRole("button", { name: /Archive team|Restore team/ })).toHaveCount(0);
  195 |   await expect(page.getByRole("button", { name: "Add to team" })).toHaveCount(0);
  196 | 
  197 |   await page.goto("/people");
  198 |   await expect(page.getByRole("button", { name: "Suspend" })).toHaveCount(0);
  199 |   await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
  200 | });
  201 | 
  202 | // ===========================================================================
  203 | test.describe("responsive — People & Teams at 375 / 768 / 1440, both themes", () => {
  204 |   for (const theme of ["light", "dark"] as const) {
  205 |     for (const vp of [
  206 |       { name: "phone", width: 375, height: 900 },
  207 |       { name: "tablet", width: 768, height: 1000 },
  208 |       { name: "desktop", width: 1440, height: 1000 },
  209 |     ]) {
  210 |       test(`${vp.name} ${vp.width}px — ${theme}`, async ({ page }) => {
  211 |         await setTheme(page, theme);
  212 |         await page.setViewportSize({ width: vp.width, height: vp.height });
  213 |         await signIn(page, "demo.admin@example.com");
  214 | 
  215 |         // Seed a deliberately long team name so wrapping is exercised (spec §23).
  216 |         await page.goto("/teams");
  217 |         await expect(page.getByRole("heading", { name: "Teams", exact: true })).toBeVisible();
  218 |         const longName = `${TEAM_PREFIX} a very very long team name that must wrap not overflow`;
  219 |         if ((await page.getByRole("link", { name: new RegExp(longName) }).count()) === 0) {
  220 |           await page.getByLabel("Team name").fill(longName);
  221 |           await page.getByRole("button", { name: "Create team" }).click();
  222 |           await expect(page.getByRole("link", { name: new RegExp(longName) })).toBeVisible();
  223 |         }
  224 | 
  225 |         for (const path of ["/people", "/teams"]) {
  226 |           await page.goto(path);
  227 |           await assertNoHorizontalOverflow(page, vp.width);
  228 |           await assertTypeFloor(page);
  229 |         }
  230 | 
  231 |         if (vp.name === "desktop") {
  232 |           await page.goto("/people");
  233 |           await page.screenshot({ path: `screenshots/people-${theme}.png`, fullPage: true });
  234 |           await page.goto("/teams");
  235 |           await page.screenshot({ path: `screenshots/teams-${theme}.png`, fullPage: true });
  236 |         }
  237 |         if (vp.name === "phone" && theme === "light") {
  238 |           await page.goto("/people");
  239 |           await page.screenshot({ path: "screenshots/people-phone.png", fullPage: true });
  240 |           await page.goto("/teams");
  241 |           await page.screenshot({ path: "screenshots/teams-phone.png", fullPage: true });
  242 |         }
  243 |         if (vp.name === "tablet" && theme === "light") {
  244 |           await page.goto("/people");
  245 |           await page.screenshot({ path: "screenshots/people-tablet.png", fullPage: true });
  246 |         }
  247 |       });
  248 |     }
  249 |   }
  250 | });
  251 | 
  252 | // ===========================================================================
  253 | test("evidence — team detail with a leader, and the archived section", async ({ page }) => {
  254 |   await signIn(page, "demo.admin@example.com");
  255 |   await page.goto("/teams");
  256 | 
  257 |   const teamName = `${TEAM_PREFIX} evidence`;
  258 |   await page.getByLabel("Team name").fill(teamName);
  259 |   await page.getByRole("button", { name: "Create team" }).click();
  260 |   await page.getByRole("link", { name: new RegExp(teamName) }).click();
  261 |   await page.waitForURL(/\/teams\/[0-9a-f-]+$/);
  262 | 
  263 |   // Add a member and make them the leader, so the detail screenshot shows both.
  264 |   await page.getByLabel("Person to add to this team").selectOption({ label: "Alan Turing" });
  265 |   await page.getByRole("button", { name: "Add to team" }).click();
  266 |   const alanRow = page.locator("main ul > li", { hasText: "Alan Turing" });
  267 |   await alanRow.getByRole("button", { name: "Make leader" }).click();
  268 |   await expect(alanRow.getByRole("button", { name: "Make member" })).toBeVisible();
  269 |   await page.screenshot({ path: "screenshots/team-detail.png", fullPage: true });
  270 | 
  271 |   // Archive it, then screenshot the teams list with the archived section open.
  272 |   await page.getByRole("button", { name: "Archive team" }).click();
> 273 |   await expect(page.getByRole("button", { name: "Restore team" })).toBeVisible();
      |                                                                    ^ Error: expect(locator).toBeVisible() failed
  274 |   await page.goto("/teams");
  275 |   await page.getByRole("button", { name: /Show archived teams/ }).click();
  276 |   await expect(page.getByText(teamName)).toBeVisible();
  277 |   await page.screenshot({ path: "screenshots/teams-archived.png", fullPage: true });
  278 | });
  279 | 
  280 | // ===========================================================================
  281 | test("accessibility — every enabled control has a name and clears 44x44", async ({ page }) => {
  282 |   await signIn(page, "demo.admin@example.com");
  283 | 
  284 |   for (const path of ["/people", "/teams"]) {
  285 |     await page.goto(path);
  286 |     await expect(page.locator("main h1").first()).toBeVisible();
  287 |     const controls = page.locator(
  288 |       "main button:not([disabled]), main a[href], main input, main select",
  289 |     );
  290 |     const count = await controls.count();
  291 |     expect(count).toBeGreaterThan(0);
  292 |     for (let i = 0; i < count; i++) {
  293 |       const el = controls.nth(i);
  294 |       const box = await el.boundingBox();
  295 |       if (box) expect(box.height, `${path} control ${i} height`).toBeGreaterThanOrEqual(44);
  296 | 
  297 |       const text = await el.innerText().catch(() => "");
  298 |       const aria = await el.getAttribute("aria-label");
  299 |       const labelledby = await el.getAttribute("aria-labelledby");
  300 |       const placeholder = await el.getAttribute("placeholder");
  301 |       const labelText = await el
  302 |         .evaluate((node) => {
  303 |           const labels = (node as HTMLInputElement).labels;
  304 |           return labels && labels.length > 0 ? (labels[0]?.textContent ?? "") : "";
  305 |         })
  306 |         .catch(() => "");
  307 |       expect(
  308 |         (text && text.trim().length > 0) ||
  309 |           !!aria ||
  310 |           !!labelledby ||
  311 |           !!placeholder ||
  312 |           (labelText && labelText.trim().length > 0),
  313 |         `${path} control ${i} has no accessible name`,
  314 |       ).toBeTruthy();
  315 |     }
  316 |   }
  317 | });
  318 | 
```