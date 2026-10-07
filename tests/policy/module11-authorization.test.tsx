// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { ReadAloudButton, ReadAloudProvider } from "@/components/accessibility/ReadAloud";
import { canUseReadAloud, READ_ALOUD_PERMISSION } from "@/lib/auth/permissions";

const mockSpeak = vi.fn();
const mockCancel = vi.fn();
let isSpeaking = false;
let isPaused = false;

const mockSpeechSynthesis = {
  speak: mockSpeak.mockImplementation(() => {
    isSpeaking = true;
  }),
  cancel: mockCancel.mockImplementation(() => {
    isSpeaking = false;
    isPaused = false;
  }),
  pause: vi.fn(),
  resume: vi.fn(),
  get speaking() {
    return isSpeaking;
  },
  get paused() {
    return isPaused;
  },
};

function installSpeechSynthesis() {
  Object.defineProperty(window, "speechSynthesis", {
    writable: true,
    configurable: true,
    value: mockSpeechSynthesis,
  });
  Object.defineProperty(window, "SpeechSynthesisUtterance", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation(function (this: { text: string }, text: string) {
      this.text = text;
    }),
  });
}

describe("Module 11 - role and permission authorization", () => {
  test("Primary Admin access is automatic without an explicit permission", () => {
    expect(canUseReadAloud({ role: "primary_admin", permissions: [] })).toBe(true);
  });

  test("Administrator access requires accessibility.read_aloud", () => {
    expect(
      canUseReadAloud({ role: "administrator", permissions: [READ_ALOUD_PERMISSION] }),
    ).toBe(true);
    expect(canUseReadAloud({ role: "administrator", permissions: [] })).toBe(false);
  });

  test.each(["team_leader", "team_member"] as const)(
    "%s remains unauthorized even if a stale grant exists",
    (role) => {
      expect(canUseReadAloud({ role, permissions: [READ_ALOUD_PERMISSION] })).toBe(false);
    },
  );
});

describe("Module 11 - zero-render gate and accessible target", () => {
  beforeEach(installSpeechSynthesis);
  afterEach(cleanup);

  test("unauthorized users receive no Read Aloud control", () => {
    render(
      <ReadAloudProvider canReadAloud={false}>
        <ReadAloudButton textToRead="test" />
      </ReadAloudProvider>,
    );
    expect(screen.queryByRole("button", { name: /Read Aloud/i })).toBeNull();
  });

  test("the target cannot be configured below 44 by 44 pixels", () => {
    render(
      <ReadAloudProvider canReadAloud>
        <ReadAloudButton textToRead="test" size={30} />
      </ReadAloudProvider>,
    );
    const button = screen.getByRole("button", { name: /Read Aloud/i });
    expect(button.style.width).toBe("44px");
    expect(button.style.height).toBe("44px");
    expect(button.style.minWidth).toBe("44px");
    expect(button.style.minHeight).toBe("44px");
  });

  test("tablet/mobile stay visible while desktop uses hover or focus", () => {
    render(
      <ReadAloudProvider canReadAloud>
        <ReadAloudButton textToRead="test" />
      </ReadAloudProvider>,
    );
    const className = screen.getByRole("button", { name: /Read Aloud/i }).parentElement?.className;
    expect(className).toContain("opacity-100");
    expect(className).toContain("lg:opacity-0");
    expect(className).toContain("lg:group-hover:opacity-100");
    expect(className).toContain("lg:focus-within:opacity-100");
    expect(className).not.toContain("md:opacity-0");
  });
});

describe("Module 11 - speech lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isSpeaking = false;
    isPaused = false;
    installSpeechSynthesis();
  });

  afterEach(cleanup);

  test("clicking starts speech and exposes a stop control", async () => {
    render(
      <ReadAloudProvider canReadAloud>
        <ReadAloudButton textToRead="Hello World" />
      </ReadAloudProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Read Aloud/i }));

    const stop = await screen.findByRole("button", { name: "Stop speaking" });
    expect(mockCancel).toHaveBeenCalledTimes(1);
    expect(mockSpeak).toHaveBeenCalledTimes(1);
    expect(window.SpeechSynthesisUtterance).toHaveBeenCalledWith("Hello World");
    expect(stop.parentElement?.getAttribute("data-read-aloud-state")).toBe("speaking");
  });

  test("clicking the speaking control stops speech", async () => {
    render(
      <ReadAloudProvider canReadAloud>
        <ReadAloudButton textToRead="Hello World" />
      </ReadAloudProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Read Aloud/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop speaking" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Read Aloud/i })).not.toBeNull();
    });
    expect(mockCancel).toHaveBeenCalledTimes(2);
  });

  test("Escape stops active speech", async () => {
    render(
      <ReadAloudProvider canReadAloud>
        <ReadAloudButton textToRead="Hello World" />
      </ReadAloudProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Read Aloud/i }));
    await screen.findByRole("button", { name: "Stop speaking" });
    fireEvent.keyDown(window, { key: "Escape" });

    await screen.findByRole("button", { name: /Read Aloud/i });
    expect(mockCancel).toHaveBeenCalledTimes(2);
  });

  test("speech-unavailable browsers get a clear status message", async () => {
    Reflect.deleteProperty(window, "speechSynthesis");
    cleanup();

    render(
      <ReadAloudProvider canReadAloud>
        <ReadAloudButton textToRead="test" />
      </ReadAloudProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Read Aloud/i }));

    expect((await screen.findByRole("status")).textContent).toContain(
      "Read Aloud unavailable in this browser.",
    );
  });
});
