"use client";

import { useTransition } from "react";
import { updateUserPreferences } from "@/lib/settings/actions";
import type { UserPreferences } from "@/lib/settings/queries";

export function AccountPreferences({ 
  initialPreferences 
}: { 
  initialPreferences: UserPreferences 
}) {
  const [isPending, startTransition] = useTransition();

  function handleChange(
    field: keyof UserPreferences, 
    value: boolean | string | number
  ) {
    startTransition(() => {
      // Optimistically update theme directly if it's the theme field
      if (field === "theme" && (value === "light" || value === "dark")) {
        document.documentElement.setAttribute("data-theme", value);
        try {
          localStorage.setItem("rh-theme", value);
          window.dispatchEvent(new Event("rh-theme-change"));
        } catch {}
      }
      
      updateUserPreferences({ [field]: value });
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Theme Preference */}
      <div className="flex flex-col gap-3">
        <h3 className="text-base font-semibold text-text">Theme</h3>
        <select
          defaultValue={initialPreferences.theme}
          disabled={isPending}
          onChange={(e) => handleChange("theme", e.target.value)}
          className="h-11 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-base text-text outline-hidden focus:ring-2 focus:ring-primary"
        >
          <option value="light">Light Mode</option>
          <option value="dark">Dark Mode</option>
          <option value="system">System (Default)</option>
        </select>
      </div>

      <hr className="border-border" />

      {/* Notification Preferences */}
      <div className="flex flex-col gap-4">
        <h3 className="text-base font-semibold text-text">Notifications</h3>
        
        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <span className="text-base text-text">Messages</span>
          <input
            type="checkbox"
            disabled={isPending}
            defaultChecked={initialPreferences.notify_messages}
            onChange={(e) => handleChange("notify_messages", e.target.checked)}
            className="h-5 w-5 rounded border-border-strong text-primary focus:ring-primary"
          />
        </label>
        
        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <span className="text-base text-text">Meeting reminders</span>
          <input
            type="checkbox"
            disabled={isPending}
            defaultChecked={initialPreferences.notify_meetings}
            onChange={(e) => handleChange("notify_meetings", e.target.checked)}
            className="h-5 w-5 rounded border-border-strong text-primary focus:ring-primary"
          />
        </label>
        
        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <span className="text-base text-text">Client booking alerts</span>
          <input
            type="checkbox"
            disabled={isPending}
            defaultChecked={initialPreferences.notify_client_bookings}
            onChange={(e) => handleChange("notify_client_bookings", e.target.checked)}
            className="h-5 w-5 rounded border-border-strong text-primary focus:ring-primary"
          />
        </label>
        
        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <span className="text-base text-text">Follow-up reminders</span>
          <input
            type="checkbox"
            disabled={isPending}
            defaultChecked={initialPreferences.notify_follow_ups}
            onChange={(e) => handleChange("notify_follow_ups", e.target.checked)}
            className="h-5 w-5 rounded border-border-strong text-primary focus:ring-primary"
          />
        </label>
      </div>

      <hr className="border-border" />

      {/* Meeting Reminder Timings */}
      <div className="flex flex-col gap-3">
        <h3 className="text-base font-semibold text-text">Meeting Reminder Timing</h3>
        <p className="text-sm text-muted">When should we remind you of an upcoming meeting?</p>
        <select
          defaultValue={initialPreferences.meeting_reminder_timing}
          disabled={isPending}
          onChange={(e) => handleChange("meeting_reminder_timing", parseInt(e.target.value, 10))}
          className="h-11 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-base text-text outline-hidden focus:ring-2 focus:ring-primary"
        >
          <option value={60}>60 minutes before</option>
          <option value={35}>30 minutes before (Default)</option>
          <option value={15}>15 minutes before</option>
          <option value={5}>5 minutes before</option>
          <option value={0}>At meeting time</option>
        </select>
      </div>
    </div>
  );
}
