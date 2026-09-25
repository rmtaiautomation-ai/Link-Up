"use client";

import { useState } from "react";
import type { ClientFollowUp } from "@/lib/clients/types";
import { addFollowUp, updateFollowUpStatus, updateFollowUpAssignee } from "@/lib/clients/actions";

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
    <div className="bg-slate-900/50 rounded-xl p-6 border border-slate-800">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-slate-200">Follow-Up Tasks</h2>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className="text-sm bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 px-3 py-1.5 rounded-md transition-colors"
        >
          {isAdding ? "Cancel" : "+ Add Task"}
        </button>
      </div>

      {isAdding && (
        <div className="mb-6 p-4 border border-slate-700 bg-slate-800/50 rounded-lg space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Task Title</label>
            <input 
              type="text" 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 focus:ring-1 focus:ring-blue-500" 
              placeholder="E.g. Send updated proposal" 
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Due Date</label>
              <input 
                type="date" 
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 focus:ring-1 focus:ring-blue-500" 
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Assign To</label>
              <select 
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 focus:ring-1 focus:ring-blue-500"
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
              className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-1.5 rounded-md text-sm font-medium transition-colors disabled:opacity-50"
            >
              {isPending ? "Saving..." : "Save Task"}
            </button>
          </div>
        </div>
      )}

      {followUps.length === 0 ? (
        <p className="text-slate-500 text-sm">No follow-up tasks.</p>
      ) : (
        <div className="space-y-3">
          {followUps.map(task => (
            <div key={task.id} className="p-4 rounded-lg bg-slate-800/50 border border-slate-700 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <div className="font-medium text-slate-200 text-sm">{task.title}</div>
                <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                  <span>Due: {new Date(task.dueDate).toLocaleDateString()} • Assigned to:</span>
                  <select
                    disabled={isPending}
                    value={task.assignedToId}
                    onChange={(e) => handleAssigneeChange(task.id, e.target.value)}
                    className="bg-transparent text-slate-300 border-none focus:ring-0 p-0 m-0 text-xs cursor-pointer hover:text-slate-100"
                  >
                    {orgMembers.map(m => (
                      <option key={m.id} value={m.id} className="bg-slate-800 text-slate-200">{m.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <select
                disabled={isPending}
                value={task.status}
                onChange={(e) => handleStatusChange(task.id, e.target.value as any)}
                className={`text-xs px-2 py-1.5 rounded font-medium border-0 focus:ring-1 focus:ring-blue-500 disabled:opacity-50 ${
                  task.status === 'completed' 
                    ? 'bg-emerald-500/20 text-emerald-400' 
                    : task.status === 'cancelled'
                      ? 'bg-slate-700 text-slate-400'
                      : 'bg-amber-500/20 text-amber-400'
                }`}
              >
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
