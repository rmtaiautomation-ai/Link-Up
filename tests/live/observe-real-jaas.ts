import { expect, type BrowserContext, type Page } from "@playwright/test";

/** Observe instances of the actual vendor API. No fake SDK/events or network routes. */
export async function observeRealJaas(context: BrowserContext) {
  await context.addInitScript(() => {
    const target = window as any;
    let implementation: any;
    Object.defineProperty(target, "JitsiMeetExternalAPI", { configurable: true,
      get: () => implementation,
      set: (RealApi: any) => {
        implementation = new Proxy(RealApi, { construct(Constructor, args) {
          const api = Reflect.construct(Constructor, args) as { addListener: (event: string, callback: () => void) => void };
          target.__rhLiveApi = api;
          target.__rhLiveEvents = [];
          for (const event of ["videoConferenceJoined", "videoConferenceLeft", "participantJoined", "participantLeft", "readyToClose", "errorOccurred"]) {
            api.addListener(event, () => target.__rhLiveEvents.push(event));
          }
          return api;
        } });
      },
    });
  });
}
export async function expectRealParticipants(page: Page, number: number) {
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__rhLiveEvents?.includes("videoConferenceJoined"))), { timeout: 60_000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__rhLiveApi?.getNumberOfParticipants() ?? 0), { timeout: 30_000 }).toBe(number);
  expect(await page.evaluate(() => {
    const iframe = (window as any).__rhLiveApi?.getIFrame();
    return Boolean(iframe && new URL(iframe.src).hostname === "8x8.vc");
  })).toBe(true);
}
