"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useId } from "react";
import { SpeakerIcon } from "@/components/icons";

type ReadAloudContextType = {
  canReadAloud: boolean;
  activeId: string | null;
  speak: (id: string, text: string) => void;
  stop: () => void;
  status: "idle" | "speaking" | "paused";
  isSupported: boolean;
};

const ReadAloudContext = createContext<ReadAloudContextType | null>(null);

export function ReadAloudProvider({
  canReadAloud,
  children,
}: {
  canReadAloud: boolean;
  children: React.ReactNode;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "speaking" | "paused">("idle");
  const [isSupported] = useState(() => {
    if (typeof window !== "undefined") {
      return "speechSynthesis" in window;
    }
    return true;
  });

  // Sync state with speechSynthesis
  useEffect(() => {
    if (!isSupported || !canReadAloud) return;

    const interval = setInterval(() => {
      if (window.speechSynthesis.speaking) {
        setStatus(window.speechSynthesis.paused ? "paused" : "speaking");
      } else {
        setStatus("idle");
        setActiveId(null);
      }
    }, 500);
    return () => clearInterval(interval);
  }, [isSupported, canReadAloud]);

  const speak = useCallback(
    (id: string, text: string) => {
      if (!canReadAloud) return;
      if (!isSupported) return;
      
      window.speechSynthesis.cancel();
      
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.onend = () => {
        setStatus("idle");
        setActiveId(null);
      };
      utterance.onerror = () => {
        setStatus("idle");
        setActiveId(null);
      };
      
      setActiveId(id);
      setStatus("speaking");
      window.speechSynthesis.speak(utterance);
    },
    [canReadAloud, isSupported]
  );

  const stop = useCallback(() => {
    if (!canReadAloud || !isSupported) return;
    window.speechSynthesis.cancel();
    setStatus("idle");
    setActiveId(null);
  }, [canReadAloud, isSupported]);

  useEffect(() => {
    if (status === "idle" || !canReadAloud) return;

    const stopOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") stop();
    };

    window.addEventListener("keydown", stopOnEscape);
    return () => window.removeEventListener("keydown", stopOnEscape);
  }, [canReadAloud, status, stop]);

  return (
    <ReadAloudContext.Provider value={{ canReadAloud, activeId, speak, stop, status, isSupported }}>
      {children}
    </ReadAloudContext.Provider>
  );
}

export function useReadAloud() {
  const context = useContext(ReadAloudContext);
  if (!context) {
    return {
      canReadAloud: false,
      activeId: null,
      speak: () => {},
      stop: () => {},
      status: "idle" as const,
      isSupported: false,
    };
  }
  return context;
}

export function ReadAloudButton({
  textToRead,
  className = "",
  size = 44,
  iconSize = 22,
  hoverOnly = true,
}: {
  textToRead: string | (() => string) | (() => Promise<string | null | undefined>) | Promise<string | null | undefined>;
  className?: string;
  size?: number;
  iconSize?: number;
  hoverOnly?: boolean;
}) {
  const { canReadAloud, speak, stop, activeId, status, isSupported } = useReadAloud();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Unauthorized users must not see a disabled Read Aloud button.
  if (!canReadAloud) return null;

  const isSpeakingThis = activeId === id && status === "speaking";
  const targetSize = Math.max(44, size);

  const handleClick = async () => {
    if (error) setError(null);
    
    if (isSpeakingThis || isLoading) {
      stop();
      setIsLoading(false);
      return;
    }

    if (!isSupported) {
      setError("Read Aloud unavailable in this browser.");
      return;
    }

    setIsLoading(true);
    try {
      let text: string | null | undefined;
      const raw = typeof textToRead === "function" ? textToRead() : textToRead;
      if (raw instanceof Promise) {
        text = await raw;
      } else {
        text = raw;
      }
      if (text) {
        speak(id, text);
      }
    } catch {
      setError("Could not read text.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`relative inline-flex items-center shrink-0 transition-opacity duration-200 ${
        hoverOnly && !isSpeakingThis
          ? "opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 lg:focus-within:opacity-100"
          : "opacity-100"
      }`}
      data-read-aloud-state={isSpeakingThis ? "speaking" : "idle"}
    >
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); void handleClick(); e.preventDefault(); }}
        aria-label={isSpeakingThis ? "Stop speaking" : "Read Aloud"}
        title={isSpeakingThis ? "Stop" : "Read Aloud"}
        data-read-aloud-control
        className={`flex items-center justify-center rounded-[var(--radius-control)] border-2 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          isSpeakingThis
            ? "border-amber-400 bg-amber-500/25 text-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.5)] animate-pulse"
            : "border-border bg-surface text-text hover:bg-text hover:text-surface hover:border-text shadow-xs"
        } ${className}`}
        style={{ minWidth: targetSize, minHeight: targetSize, width: targetSize, height: targetSize }}
      >
        {isLoading ? (
          <span className="flex h-4 w-4 rounded-full border-2 border-current/40 border-t-current animate-spin" />
        ) : isSpeakingThis ? (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="6" width="12" height="12" rx="2.5" />
          </svg>
        ) : (
          <SpeakerIcon width={iconSize} height={iconSize} strokeWidth={2.25} />
        )}
      </button>
      {error && (
        <span role="status" className="absolute left-full ml-2 whitespace-nowrap text-xs text-danger bg-bg px-2.5 py-1 rounded shadow-md border border-danger/30 z-50">
          {error}
        </span>
      )}
    </div>
  );
}
