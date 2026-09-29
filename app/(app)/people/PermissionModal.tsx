"use client";

import { useEffect, useState, useTransition } from "react";
import { getMemberPermissions, updateMemberPermissions } from "@/lib/members/actions";

const TEAM_LEADER_PERMISSIONS = [
  { key: "teams.manage_members", label: "Manage Team Members" },
  { key: "teams.create", label: "Create Teams" },
  { key: "teams.rename", label: "Rename Teams" },
  { key: "teams.archive", label: "Archive Teams" },
  { key: "teams.manage_clients", label: "Manage Team Clients" },
  { key: "teams.manage_follow_ups", label: "Manage Follow-Ups" },
];

export function PermissionModal({
  isOpen,
  onClose,
  memberId,
  memberName,
}: {
  isOpen: boolean;
  onClose: () => void;
  memberId: string;
  memberName: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadingInitial(true);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(null);
      getMemberPermissions(memberId)
        .then((existing: Record<string, boolean>) => {
          if (!active) return;
          const initial = { ...existing };
          for (const perm of TEAM_LEADER_PERMISSIONS) {
            if (initial[perm.key] === undefined) {
              initial[perm.key] = false;
            }
          }
          setPermissions(initial);
        })
        .catch((err: Error) => {
          if (active) setError("Failed to load permissions.");
        })
        .finally(() => {
          if (active) setLoadingInitial(false);
        });
    }

    return () => {
      active = false;
    };
  }, [isOpen, memberId]);

  if (!isOpen) return null;

  function togglePermission(key: string) {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleSave() {
    setError(null);
    startTransition(async () => {
      const res = await updateMemberPermissions(memberId, permissions);
      if (res.ok) {
        onClose();
      } else {
        setError(res.error || "Failed to update permissions.");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-xl relative max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-semibold tracking-tight mb-2">Permissions</h2>
        <p className="text-sm text-muted mb-6">
          Assign specific capabilities to Team Leader {memberName}.
        </p>

        {loadingInitial ? (
          <div className="py-8 text-center text-muted">Loading permissions...</div>
        ) : (
          <div className="flex flex-col gap-4">
            {error && <p className="text-sm text-danger">{error}</p>}

            <div className="flex flex-col gap-3">
              {TEAM_LEADER_PERMISSIONS.map((perm) => (
                <label
                  key={perm.key}
                  className="flex items-center gap-3 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-3 cursor-pointer hover:bg-surface-raised/80"
                >
                  <input
                    type="checkbox"
                    checked={permissions[perm.key] || false}
                    onChange={() => togglePermission(perm.key)}
                    disabled={isPending}
                    className="h-5 w-5 rounded border-border-strong text-primary focus:ring-primary"
                  />
                  <span className="text-base font-medium">{perm.label}</span>
                </label>
              ))}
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
                type="button"
                onClick={handleSave}
                disabled={isPending}
                className="min-h-11 rounded-[var(--radius-control)] bg-primary px-4 text-base font-semibold text-primary-inverse hover:bg-primary-hover"
              >
                {isPending ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
