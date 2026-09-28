"use client";

import { useState, useTransition } from "react";
import { toggleIntegration } from "@/lib/settings/actions";

type Provider = {
  id: string;
  name: string;
  description: string;
};

const PROVIDERS: Provider[] = [
  {
    id: "google_auth",
    name: "Google Workspace",
    description: "Connect to Google for single sign-on and directory sync.",
  },
  {
    id: "google_drive",
    name: "Google Drive",
    description: "Store and access client files directly in Google Drive.",
  },
  {
    id: "cal_com",
    name: "Cal.com",
    description: "Sync calendar availability and automate meeting bookings.",
  },
  {
    id: "jitsi",
    name: "Jitsi",
    description: "Use Jitsi Meet for embedded team and client video calls.",
  },
];

export function IntegrationsManager({ initialStatuses }: { initialStatuses: Record<string, boolean> }) {
  const [statuses, setStatuses] = useState(initialStatuses);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleToggle(provider: string, current: boolean) {
    setError(null);
    const next = !current;
    
    // Optimistic update
    setStatuses(prev => ({ ...prev, [provider]: next }));
    
    startTransition(async () => {
      try {
        const res = await toggleIntegration(provider, next);
        if (!res.success) {
          // Revert on error
          setStatuses(prev => ({ ...prev, [provider]: current }));
          setError("Failed to update integration status.");
        }
      } catch (err: any) {
        setStatuses(prev => ({ ...prev, [provider]: current }));
        setError(err.message || "An error occurred.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="text-base text-danger">{error}</p>}
      
      <div className="flex flex-col gap-4">
        {PROVIDERS.map((provider) => {
          const isConnected = statuses[provider.id] || false;
          
          return (
            <div 
              key={provider.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
            >
              <div className="flex flex-col gap-1">
                <span className="text-lg font-semibold tracking-tight text-text">
                  {provider.name}
                </span>
                <span className="text-base text-muted">
                  {provider.description}
                </span>
              </div>
              
              <div className="flex items-center gap-4 shrink-0">
                <span className={`text-sm font-medium ${isConnected ? "text-success" : "text-muted"}`}>
                  {isConnected ? "Connected" : "Disconnected"}
                </span>
                <button
                  onClick={() => handleToggle(provider.id, isConnected)}
                  disabled={isPending}
                  className={`min-h-11 rounded-[var(--radius-control)] px-4 text-base font-semibold transition-colors ${
                    isConnected 
                      ? "border border-border bg-surface-raised text-text hover:bg-surface-raised/80" 
                      : "bg-primary text-primary-inverse hover:bg-primary-hover"
                  }`}
                >
                  {isConnected ? "Disconnect" : "Connect"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
