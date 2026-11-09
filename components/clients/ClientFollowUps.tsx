"use client";

import { useState } from "react";
import { LocalizedTime } from "@/components/ui/LocalizedTime";
import type { ClientFollowUp } from "@/lib/clients/types";
import { addFollowUp, updateFollowUpStatus, updateFollowUpAssignee } from "@/lib/clients/actions";
import { CheckCircleIcon } from "@/components/icons";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

export function ClientFollowUps({ 
  clientId, 
  followUps, 
  orgMembers 
}: { 
  clientId: string; 
  followUps: ClientFollowUp[];
  orgMembers: { id: string; name: string }[];
}) {
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [isPending, setIsPending] = useState(false);

  const handleAdd = async () => {
    if (!title || !dueDate) return;
    setIsPending(true);
    await addFollowUp(clientId, title, dueDate, assignedToId || null);
    setTitle("");
    setDueDate("");
    setAssignedToId("");
    setIsAdding(false);
    setIsPending(false);
  };

  const handleStatusChange = async (taskId: string, status: "not_started" | "in_progress" | "completed" | "cancelled") => {
    setIsPending(true);
    await updateFollowUpStatus(clientId, taskId, status);
    setIsPending(false);
  };

  const handleAssigneeChange = async (taskId: string, newAssigneeId: string) => {
    if (!newAssigneeId) return;
    setIsPending(true);
    await updateFollowUpAssignee(clientId, taskId, newAssigneeId);
    setIsPending(false);
  };

  return (
    <section aria-label="Follow-Up Tasks" className="group flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-followups/15 text-card-followups"
          >
            <CheckCircleIcon />
          </span>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold uppercase tracking-wide text-text">
              Follow-Up Tasks
            </h2>
            <ReadAloudButton
              textToRead={`Follow up tasks. ${followUps.length === 0 ? "No follow-up tasks yet." : `${followUps.length} tasks: ` + followUps.map(t => `${t.title}, due ${new Date(t.dueDate).toLocaleDateString()}, status ${t.status.replace('_', ' ')}`).join('. ')}`}
            />
          </div>
        </div>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[var(--radius-control)] border-2 border-border bg-surface text-text text-sm font-bold uppercase tracking-wider hover:bg-surface-raised transition-colors"
        >
          {isAdding ? "Cancel" : "+ Add Task"}
        </button>
      </div>

      <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border">
        {isAdding && (
          <div className="mb-6 p-4 border-2 border-border bg-surface rounded-lg space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5">Task Title</label>
              <input 
                type="text" 
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-surface-raised border-2 border-border rounded-md px-3 py-2 text-base text-text font-medium focus:ring-2 focus:ring-focus focus:outline-none" 
                placeholder="E.g. Send updated proposal" 
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5">Due Date</label>
                <input 
                  type="date" 
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full bg-surface-raised border-2 border-border rounded-md px-3 py-2 text-base text-text font-medium focus:ring-2 focus:ring-focus focus:outline-none" 
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5">Assign To</label>
                <select 
                  value={assignedToId}
                  onChange={(e) => setAssignedToId(e.target.value)}
                  className="w-full bg-surface-raised border-2 border-border rounded-md px-3 py-2 text-base text-text font-medium focus:ring-2 focus:ring-focus focus:outline-none cursor-pointer"
                >
                  <option value="">Auto-assign to responsible person</option>
                  {orgMembers.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button 
                onClick={handleAdd}
                disabled={isPending || !title || !dueDate}
                className="bg-accent hover:bg-accent-hover text-accent-fg px-4 py-2 rounded-md text-sm font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
              >
                {isPending ? "Saving..." : "Save Task"}
              </button>
            </div>
          </div>
        )}

        {followUps.length === 0 ? (
          <p className="text-base text-muted font-medium">No follow-up tasks yet.</p>
        ) : (
          <div className="space-y-3">
            {followUps.map(task => (
              <div key={task.id} className="group p-4 rounded-lg bg-surface border-2 border-border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-text text-base">{task.title}</div>
                  <div className="text-xs text-muted mt-1.5 flex flex-wrap items-center gap-1.5 font-medium">
                    <span>Due: <LocalizedTime value={task.dueDate} dateOnly /> • Assigned to:</span>
                    <select
                      disabled={isPending}
                      value={task.assignedToId || ""}
                      onChange={(e) => handleAssigneeChange(task.id, e.target.value)}
                      className="bg-transparent text-text font-bold border-none focus:ring-0 p-0 m-0 text-xs cursor-pointer underline decoration-dotted"
                    >
                      <option value="" className="bg-surface text-text">Unassigned</option>
                      {orgMembers.map(m => (
                        <option key={m.id} value={m.id} className="bg-surface text-text">{m.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <select
                    disabled={isPending}
                    value={task.status}
                    onChange={(e) => handleStatusChange(task.id, e.target.value as any)}
                    className={`text-xs px-3 py-1.5 rounded-md font-bold uppercase tracking-wider border-2 border-border focus:ring-2 focus:ring-focus disabled:opacity-50 cursor-pointer ${
                      task.status === 'completed' 
                        ? 'bg-success/20 text-success border-success/40' 
                        : task.status === 'cancelled'
                          ? 'bg-muted/20 text-muted' 
                          : 'bg-warning/20 text-warning border-warning/40'
                    }`}
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <div>
                    <ReadAloudButton textToRead={`Task: ${task.title}. Due ${new Date(task.dueDate).toLocaleDateString()}. Status: ${task.status.replace('_', ' ')}.`} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
