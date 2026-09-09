"use client";

import { useState, useTransition } from "react";
import type { NotificationPreferences } from "@/lib/notifications/types";
import { updateNotificationPreferences } from "@/lib/notifications/actions";

type Props = {
  preferences: NotificationPreferences;
  onClose?: () => void;
};

export function NotificationPreferencesCard({ preferences: initial, onClose }: Props) {
  const [prefs, setPrefs] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  function handleToggle(key: "messages" | "meetingReminders" | "clientBookings") {
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    setSavedMessage(null);

    startTransition(async () => {
      const result = await updateNotificationPreferences({
        [key]: updated[key],
      });
      if (result.ok) {
        setSavedMessage("Settings saved.");
        setTimeout(() => setSavedMessage(null), 3000);
      }
    });
  }

  return (
    <div
      id="notification-preferences-panel"
      className="flex flex-col gap-5 rounded-[var(--radius-card)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
    >
      <div className="flex items-center justify-between border-b border-border pb-3">
        <div>
          <h2 className="text-lg font-semibold text-text">Notification Preferences</h2>
          <p className="text-sm text-muted">
            Choose which notifications you receive across the app.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-surface hover:text-text"
          >
            ✕
          </button>
        )}
      </div>

      <div className="flex flex-col divide-y divide-border">
        {/* Messages Toggle */}
        <div className="flex items-center justify-between py-3">
          <div className="flex flex-col pr-4">
            <span id="pref-messages-label" className="text-base font-medium text-text">
              Direct & Team Messages
            </span>
            <span className="text-sm text-muted">
              Get notified when someone sends you a message in chat.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            id="toggle-messages"
            aria-labelledby="pref-messages-label"
            aria-checked={prefs.messages}
            disabled={pending}
            onClick={() => handleToggle("messages")}
            className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 focus:outline-hidden focus:ring-2 focus:ring-primary ${
              prefs.messages ? "bg-primary" : "bg-border"
            }`}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                prefs.messages ? "translate-x-6" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Meeting Reminders Toggle */}
        <div className="flex items-center justify-between py-3">
          <div className="flex flex-col pr-4">
            <span id="pref-meetings-label" className="text-base font-medium text-text">
              Meeting Reminders
            </span>
            <span className="text-sm text-muted">
              Alerts for upcoming scheduled meetings and sessions.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            id="toggle-meeting-reminders"
            aria-labelledby="pref-meetings-label"
            aria-checked={prefs.meetingReminders}
            disabled={pending}
            onClick={() => handleToggle("meetingReminders")}
            className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 focus:outline-hidden focus:ring-2 focus:ring-primary ${
              prefs.meetingReminders ? "bg-primary" : "bg-border"
            }`}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                prefs.meetingReminders ? "translate-x-6" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Client Bookings Toggle */}
        <div className="flex items-center justify-between py-3">
          <div className="flex flex-col pr-4">
            <span id="pref-bookings-label" className="text-base font-medium text-text">
              Client Bookings & Leads
            </span>
            <span className="text-sm text-muted">
              Updates when clients book appointments or submit quotes.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            id="toggle-client-bookings"
            aria-labelledby="pref-bookings-label"
            aria-checked={prefs.clientBookings}
            disabled={pending}
            onClick={() => handleToggle("clientBookings")}
            className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 focus:outline-hidden focus:ring-2 focus:ring-primary ${
              prefs.clientBookings ? "bg-primary" : "bg-border"
            }`}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                prefs.clientBookings ? "translate-x-6" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      </div>

      {savedMessage && (
        <p className="text-sm font-medium text-success" role="status">
          {savedMessage}
        </p>
      )}
    </div>
  );
}
