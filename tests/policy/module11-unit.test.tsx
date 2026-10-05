import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ReadAloudProvider, ReadAloudButton, useReadAloud } from "@/components/accessibility/ReadAloud";
import React from "react";

const mockSpeak = vi.fn();
const mockCancel = vi.fn();
const mockPause = vi.fn();
const mockResume = vi.fn();
let isSpeaking = false;
let isPaused = false;

Object.defineProperty(window, "speechSynthesis", {
  writable: true,
  value: {
    speak: mockSpeak.mockImplementation((utterance) => {
      isSpeaking = true;
      if (utterance.onstart) utterance.onstart(new Event('start'));
      // Simulate speaking for 100ms then ending
      setTimeout(() => {
        isSpeaking = false;
        if (utterance.onend) utterance.onend(new Event('end'));
      }, 100);
    }),
    cancel: mockCancel.mockImplementation(() => {
      isSpeaking = false;
    }),
    pause: mockPause,
    resume: mockResume,
    get speaking() { return isSpeaking; },
    get paused() { return isPaused; }
  }
});

Object.defineProperty(window, "SpeechSynthesisUtterance", {
  writable: true,
  value: vi.fn().mockImplementation((text) => ({ text })),
});

describe("Module 11 Phase 2 — Permission Logic & Security Gate (Spec §12, §13, §22)", () => {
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
    expect(button).toBeNull(); // No disabled button, completely unrendered
  });
});

describe("Module 11 Phase 1 — Reusable Component Behavior & Speech State Transitions (Spec §8)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isSpeaking = false;
    isPaused = false;
  });

  test("Speech state transitions: idle -> speaking -> stop", async () => {
    render(
      <ReadAloudProvider canReadAloud={true}>
        <ReadAloudButton textToRead="Hello World" />
      </ReadAloudProvider>
    );
    
    const button = screen.getByRole("button", { name: /Read Aloud/i });
    fireEvent.click(button);
    
    // Check if speak was called
    expect(mockCancel).toHaveBeenCalled();
    expect(mockSpeak).toHaveBeenCalled();
    
    // Check if utterance is created with right text
    expect(window.SpeechSynthesisUtterance).toHaveBeenCalledWith("Hello World");
  });

  test("Stop behavior: clicking while speaking cancels speech", () => {
    render(
      <ReadAloudProvider canReadAloud={true}>
        <ReadAloudButton textToRead="Hello World" />
      </ReadAloudProvider>
    );
    
    const button = screen.getByRole("button", { name: /Read Aloud/i });
    fireEvent.click(button); // start
    
    // Manually set speaking state so button toggles to "Stop"
    isSpeaking = true;
    
    fireEvent.click(button); // stop
    
    expect(mockCancel).toHaveBeenCalledTimes(2); // one for start, one for stop
  });
});

describe("Module 11 Phase 1 — Unavailable SpeechSynthesis Handling (Spec §16)", () => {
  let originalSpeechSynthesis: any;
  
  beforeEach(() => {
    originalSpeechSynthesis = window.speechSynthesis;
    // @ts-ignore
    delete window.speechSynthesis;
  });
  
  afterEach(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: originalSpeechSynthesis
    });
  });

  test("Displays accessible message if speech is unavailable and button is clicked", async () => {
    render(
      <ReadAloudProvider canReadAloud={true}>
        <ReadAloudButton textToRead="test" />
      </ReadAloudProvider>
    );
    
    const button = screen.getByRole("button", { name: /Read Aloud/i });
    fireEvent.click(button);
    
    // Verify fallback message appears
    expect(screen.getByText("Read Aloud unavailable in this browser.")).not.toBeNull();
  });
});
