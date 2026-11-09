// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { InstallControl } from "@/components/pwa/InstallControl";

let standalone = false;
let changed: (() => void) | undefined;

beforeEach(() => {
  standalone = false;
  changed = undefined;
  vi.stubGlobal("matchMedia", () => ({
    get matches() { return standalone; },
    addEventListener: (_name: string, fn: () => void) => { changed = fn; },
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "standalone");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function offer(outcome: "accepted" | "dismissed" = "dismissed", fail = false) {
  const prompt = fail ? vi.fn().mockRejectedValue(new Error("Unavailable")) : vi.fn().mockResolvedValue(undefined);
  const event = new Event("beforeinstallprompt", { cancelable: true });
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome }) });
  act(() => { window.dispatchEvent(event); });
  return { event, prompt };
}

test("unsupported or not-yet-eligible browsers receive guidance without an inert button", () => {
  render(<InstallControl />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("steps below");
});

test.each(["accepted", "dismissed"] as const)("%s native prompt is click-driven and consumed only once", async outcome => {
  render(<InstallControl />);
  const { event, prompt } = offer(outcome);
  expect(event.defaultPrevented).toBe(true);
  expect(prompt).not.toHaveBeenCalled();
  const button = screen.getByRole("button", { name: "INSTALL LINKUP" });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
  expect(prompt).toHaveBeenCalledOnce();
  expect(screen.getByRole("status").textContent).toContain(outcome === "accepted" ? "Installation requested" : "install later");
  expect(screen.getByRole("status").textContent).not.toContain("is installed");
});

test("a failed native prompt falls back to instructions without retrying its consumed event", async () => {
  render(<InstallControl />);
  const { prompt } = offer("accepted", true);
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Use the installation steps"));
  expect(screen.queryByRole("button")).toBeNull();
  expect(prompt).toHaveBeenCalledOnce();
});

test("appinstalled confirms installation and removes the native action", () => {
  render(<InstallControl />);
  offer();
  act(() => { window.dispatchEvent(new Event("appinstalled")); });
  expect(screen.getByRole("status").textContent).toContain("is installed");
  expect(screen.queryByRole("button")).toBeNull();
});

test("standalone display changes update the presentation without prompting", () => {
  render(<InstallControl />);
  act(() => { standalone = true; changed?.(); });
  expect(screen.getByRole("status").textContent).toContain("using LinkUp as an installed app");
  const { prompt, event } = offer();
  expect(event.defaultPrevented).toBe(false);
  expect(prompt).not.toHaveBeenCalled();
  expect(screen.queryByRole("button")).toBeNull();
});

test("the iOS standalone indicator also recognizes the installed window", () => {
  Object.defineProperty(navigator, "standalone", { configurable: true, value: true });
  render(<InstallControl />);
  expect(screen.getByRole("status").textContent).toContain("using LinkUp as an installed app");
});

test("native installation event listeners are removed on unmount", () => {
  const remove = vi.spyOn(window, "removeEventListener");
  const { unmount } = render(<InstallControl />);
  unmount();
  expect(remove).toHaveBeenCalledWith("beforeinstallprompt", expect.any(Function));
  expect(remove).toHaveBeenCalledWith("appinstalled", expect.any(Function));
});

test("iOS guidance never exposes an Android-style prompt", () => {
  render(<InstallControl allowPrompt={false} />);
  const { event, prompt } = offer();
  expect(event.defaultPrevented).toBe(false);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Safari");
  expect(prompt).not.toHaveBeenCalled();
});
