"use client";

import { useState } from "react";

type LogEntry = {
  id: number;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: any;
  createdAt: string;
  actorName: string;
};

// Map DB action names to human-readable ones
function formatAction(action: string) {
  const map: Record<string, string> = {
    "member.role_changed": "Member Role Changed",
    "member.suspended": "Member Suspended",
    "member.activated": "Member Activated",
    "member.removed": "Member Removed",
    "member.force_sign_out": "Force Sign Out",
    "member.permissions_changed": "Permissions Changed",
    "team.created": "Team Created",
    "team.renamed": "Team Renamed",
    "team.archived": "Team Archived",
    "team.restored": "Team Restored",
  };
  return map[action] || action.split(".").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

export function AuditLogViewer({ logs }: { logs: LogEntry[] }) {
  const [filterActor, setFilterActor] = useState("");
  const [filterAction, setFilterAction] = useState("");
  
  const actions = Array.from(new Set(logs.map(l => l.action))).sort();
  const actors = Array.from(new Set(logs.map(l => l.actorName))).sort();

  const filteredLogs = logs.filter(log => {
    if (filterActor && log.actorName !== filterActor) return false;
    if (filterAction && log.action !== filterAction) return false;
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-4 flex-wrap">
        <select
          value={filterActor}
          onChange={(e) => setFilterActor(e.target.value)}
          className="min-h-11 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-4 text-base"
        >
          <option value="">All Actors</option>
          {actors.map(actor => (
            <option key={actor} value={actor}>{actor}</option>
          ))}
        </select>
        
        <select
          value={filterAction}
          onChange={(e) => setFilterAction(e.target.value)}
          className="min-h-11 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-4 text-base"
        >
          <option value="">All Actions</option>
          {actions.map(action => (
            <option key={action} value={action}>{formatAction(action)}</option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-border bg-surface shadow-[var(--shadow-card)]">
        <table className="w-full text-left text-base">
          <thead className="border-b border-border-strong bg-surface-raised text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Date & Time</th>
              <th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted">
                  No logs found matching those filters.
                </td>
              </tr>
            ) : (
              filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-surface-raised/50">
                  <td className="px-4 py-3 whitespace-nowrap text-muted">
                    {new Date(log.createdAt).toLocaleString(undefined, { 
                      dateStyle: 'medium', 
                      timeStyle: 'short' 
                    })}
                  </td>
                  <td className="px-4 py-3 font-medium">{log.actorName}</td>
                  <td className="px-4 py-3">{formatAction(log.action)}</td>
                  <td className="px-4 py-3 font-mono text-sm break-all text-muted">
                    {log.targetType && log.targetId && (
                      <div>Target: {log.targetType} ({log.targetId.substring(0, 8)}...)</div>
                    )}
                    {log.metadata && Object.keys(log.metadata).length > 0 && (
                      <div>{JSON.stringify(log.metadata)}</div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
