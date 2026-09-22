"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { setupAudioUnlock, playNotificationSound, playMessageSound } from "@/lib/audio";

type ToastMessage = {
  id: string;
  title: string;
  body: string;
  kind: string;
  relatedId: string | null;
};

export function IncomingMessageToast({ viewerId }: { viewerId: string }) {
  const [messages, setMessages] = useState<ToastMessage[]>([]);

  useEffect(() => {
    setupAudioUnlock();
  }, []);

  useEffect(() => {
    const supabase = createClient();
    
    const channel = supabase
      .channel(`global_notifications_${viewerId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${viewerId}`, // Only listen to notifications for this user!
        },
        async (payload) => {
          const row = payload.new as {
            id: string;
            user_id: string;
            kind: string;
            title: string;
            body: string;
            related_id: string | null;
            actor_id: string | null;
          };
          
          if (row.actor_id === viewerId) return; // Ignore if we somehow triggered it ourselves

          const isMsg = row.kind === "message" || row.kind === "team_message";

          // If it's a message and we are looking at the chat AND the window is focused, play sound but ignore pop-up
          if (isMsg) {
            if (
              window.location.pathname === "/chats" &&
              window.location.search.includes(row.related_id || "") &&
              document.hasFocus()
            ) {
               playMessageSound();
               return; 
            }
          }

          if (isMsg) {
            playMessageSound();
          } else {
            playNotificationSound();
          }

          const newToast: ToastMessage = {
            id: row.id,
            title: row.title || "New Notification",
            body: row.body || "",
            kind: row.kind,
            relatedId: row.related_id,
          };
          
          setMessages((prev) => [...prev, newToast]);
          
          // Auto-dismiss after 7 seconds
          setTimeout(() => {
            setMessages((prev) => prev.filter((m) => m.id !== row.id));
          }, 7000);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [viewerId]);

  if (messages.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-3 pointer-events-none">
      {messages.map((msg) => {
        const isMsg = msg.kind === "message" || msg.kind === "team_message";
        const isMeeting = msg.kind === "client_booking" || msg.kind === "meeting_soon";
        
        return (
          <div
            key={msg.id}
            className="pointer-events-auto flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-xl bg-slate-900 border border-slate-700 p-4 shadow-2xl animate-in slide-in-from-right-10 fade-in cursor-pointer hover:bg-slate-800 transition-colors"
            onClick={() => {
              setMessages((prev) => prev.filter((m) => m.id !== msg.id));
              let url = "/";
              if (isMsg && msg.relatedId) url = `/chats?c=${msg.relatedId}`;
              if (msg.kind === "client_booking") url = "/meetings";
              window.open(url, '_blank');
            }}
          >
            <div className="flex items-center gap-3">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white font-bold shadow-lg ${isMeeting ? "bg-amber-600" : "bg-blue-600"}`}>
                {msg.title.charAt(0).toUpperCase()}
              </div>
              <div className="flex flex-col min-w-0">
                <p className="text-sm font-bold text-white truncate">{msg.title}</p>
                <p className="text-xs text-slate-400 truncate mt-0.5">{msg.body}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
