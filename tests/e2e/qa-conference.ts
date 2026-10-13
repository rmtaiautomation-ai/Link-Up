import type { BrowserContext } from "@playwright/test";

/** Only the external provider is simulated. App routes/actions and Supabase stay real. */
export async function installConferenceStub(context: BrowserContext) {
  await context.route("**/external_api.js*", async (route) => {
    await route.fulfill({ contentType: "application/javascript", body: `
      window.JitsiMeetExternalAPI = class {
        constructor(domain, options) {
          this.handlers = {};
          this.element = document.createElement("div");
          this.element.dataset.testid = "qa-provider-room";
          this.element.textContent = options.roomName;
          options.parentNode.appendChild(this.element);
        }
        addListener(event, handler) {
          this.handlers[event] = handler;
          if (event === "videoConferenceJoined") setTimeout(handler, 0);
        }
        on(event, handler) { this.addListener(event, handler); }
        executeCommand(command) { this.element.dataset.lastCommand = command; }
        dispose() { this.element.remove(); }
      };
    ` });
  });
}
