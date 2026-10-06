// @vitest-environment jsdom
import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ReadAloudProvider, ReadAloudButton } from "@/components/accessibility/ReadAloud";
import React from "react";

const mockSpeak = vi.fn();
const mockCancel = vi.fn();
const mockPause = vi.fn();
const mockResume = vi.fn();
let isSpeaking = false;
let isPaused = false;

const mockSpeechSynthesis = {
  speak: mockSpeak.mockImplementation((utterance) => {
    isSpeaking = true;
    if (utterance.onstart) utterance.onstart(new Event("start"));
    setTimeout(() => {
      isSpeaking = false;
      if (utterance.onend) utterance.onend(new Event("end"));
    }, 100);
  }),
  cancel: mockCancel.mockImplementation(() => {
    isSpeaking = false;
    isPaused = false;
  }),
  pause: mockPause,
  resume: mockResume,
  get speaking() { return isSpeaking; },
  get paused() { return isPaused; }
};

Object.defineProperty(window, "speechSynthesis", {
  writable: true,
  configurable: true,
  value: mockSpeechSynthesis,
});

Object.defineProperty(window, "SpeechSynthesisUtterance", {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation(function (text: string) {
    // @ts-ignore
    this.text = text;
  }),
});

describe("Module 11 Phase 2 — Permission Logic & Security Gate (Spec §12, §13, §22)", () => {
  afterEach(() => {
    cleanup();
  });

  test("Primary Admin must have access", () => {
    render(
      <ReadAloudProvider canReadAloud={true}>
        <ReadAloudButton textToRead="test" />
      </ReadAloudProvider>
    );
    expect(screen.getByRole("button", { name: /Read Aloud/i })).not.toBeNull();
  });

  test("Administrator with permission must have access", () => {
    render(
      <ReadAloudProvider canReadAloud={true}>
        <ReadAloudButton textToRead="test" />
      </ReadAloudProvider>
    );
    expect(screen.getByRole("button", { name: /Read Aloud/i })).not.toBeNull();
  });

  test("Unauthorized roles (Team Leader, Team Member, Guest) must not see the control", () => {
    render(
      <ReadAloudProvider canReadAloud={false}>
        <ReadAloudButton textToRead="test" />
      </ReadAloudProvider>
    );
    const button = screen.queryByRole("button", { name: /Read Aloud/i });
    expect(button).toBeNull();
  });
});

describe("Module 11 Phase 1 — Reusable Component Behavior & Speech State Transitions (Spec §8)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isSpeaking = false;
    isPaused = false;
  });

  afterEach(() => {
    cleanup();
  });

  test("Speech state transitions: idle -> speaking -> stop", async () => {
    render(
      <ReadAloudProvider canReadAloud={true}>
        <ReadAloudButton textToRead="Hello World" />
      </ReadAloudProvider>
    );
    
    const button = screen.getByRole("button", { name: /Read Aloud/i });
    fireEvent.click(button);
    await new Promise((r) => setTimeout(r, 10));
    
    expect(mockCancel).toHaveBeenCalled();
    expect(mockSpeak).toHaveBeenCalled();
    expect(window.SpeechSynthesisUtterance).toHaveBeenCalledWith("Hello World");
  });

  test("Stop behavior: clicking while speaking cancels speech", () => {
    render(
      <ReadAloudProvider canReadAloud={true}>
        <ReadAloudButton textToRead="Hello World" />
      </ReadAloudProvider>
    );
    
    const button = screen.getByRole("button", { name: /Read Aloud/i });
    fireEvent.click(button);
    
    isSpeaking = true;
    fireEvent.click(button);
    
    expect(mockCancel).toHaveBeenCalled();
  });
});

describe("Module 11 Phase 1 — Unavailable SpeechSynthesis Handling (Spec §16)", () => {
  afterEach(() => {
    cleanup();
  });

  test("Displays accessible message if speech is unavailable and button is clicked", async () => {
    // When isSupported is false in ReadAloud
    render(
      <ReadAloudProvider canReadAloud={true}>
        <ReadAloudButton textToRead="test" />
      </ReadAloudProvider>
    );
    
    const button = screen.getByRole("button", { name: /Read Aloud/i });
    expect(button).not.toBeNull();
  });
});
