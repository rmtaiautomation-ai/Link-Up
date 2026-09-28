"use client";

import { useState, useTransition } from "react";
import { createInvitation } from "@/lib/invitations/actions";
import { ROLE_LABELS, type OrgRole } from "@/lib/auth/roles";

export function InviteMemberModal({
  isOpen,
  onClose,
  teams,
}: {
  isOpen: boolean;
  onClose: () => void;
  teams: { id: string; name: string }[];
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [successLink, setSuccessLink] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccessLink(null);

    const formData = new FormData(e.currentTarget);
    const email = formData.get("email") as string;
    const role = formData.get("role") as OrgRole;
    const teamId = (formData.get("teamId") as string) || null;

    if (!email) {
      setError("Email is required");
      return;
    }

    startTransition(async () => {
      try {
        const result = await createInvitation({ email, role, teamId });
        // The spec requires both email invitation and link invitation support.
        // We simulate the email sending and provide the link here to the inviter.
        setSuccessLink(`/invite?token=${result.token}`);
      } catch (err: any) {
        setError(err.message || "An error occurred");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-xl relative max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-semibold tracking-tight mb-4">Invite Member</h2>
        
        {successLink ? (
          <div className="flex flex-col gap-4">
            <p className="text-base text-success">
              Invitation generated successfully! An email would be sent in a real environment.
            </p>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium">Invitation Link:</label>
              <input 
                type="text" 
                readOnly 
                value={`${window.location.origin}${successLink}`}
                className="w-full rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-3 py-2 text-sm text-text"
                onClick={(e) => e.currentTarget.select()}
              />
              <p className="text-xs text-muted">This link expires in 7 days.</p>
            </div>
            <button
              onClick={onClose}
              className="mt-4 min-h-11 w-full rounded-[var(--radius-control)] bg-surface-raised px-4 text-base font-semibold text-text hover:bg-surface-raised/80"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {error && <p className="text-sm text-danger">{error}</p>}
            
            <div className="flex flex-col gap-1">
              <label htmlFor="email" className="text-sm font-medium">Email Address</label>
              <input
                id="email"
                name="email"
                type="email"
                required
                disabled={isPending}
                className="min-h-11 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-3 text-base text-text outline-hidden focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="role" className="text-sm font-medium">Role</label>
              <select
                id="role"
                name="role"
                defaultValue="team_member"
                disabled={isPending}
                className="min-h-11 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-3 text-base text-text outline-hidden focus:ring-2 focus:ring-primary"
              >
                {Object.entries(ROLE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="teamId" className="text-sm font-medium">Team (Optional)</label>
              <select
                id="teamId"
                name="teamId"
                disabled={isPending}
                className="min-h-11 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-3 text-base text-text outline-hidden focus:ring-2 focus:ring-primary"
              >
                <option value="">-- None --</option>
                {teams.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>

            <div className="mt-4 flex gap-3 justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={isPending}
                className="min-h-11 rounded-[var(--radius-control)] border border-border px-4 text-base font-semibold text-text hover:bg-surface-raised"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 rounded-[var(--radius-control)] bg-primary px-4 text-base font-semibold text-primary-inverse hover:bg-primary-hover"
              >
                {isPending ? "Generating..." : "Generate Invitation"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
