"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

type ToastMessage = {
  id: string;
  senderName: string;
  body: string;
  conversationId: string;
};

export function IncomingMessageToast({ viewerId }: { viewerId: string }) {
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const handleFirstInteraction = () => {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContextClass();
      }
      
      if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume();
      }

      if (audioCtxRef.current.state === "running") {
        window.removeEventListener("click", handleFirstInteraction);
        window.removeEventListener("keydown", handleFirstInteraction);
        window.removeEventListener("touchstart", handleFirstInteraction);
      }
    };

    window.addEventListener("click", handleFirstInteraction);
    window.addEventListener("keydown", handleFirstInteraction);
    window.addEventListener("touchstart", handleFirstInteraction);

    return () => {
      window.removeEventListener("click", handleFirstInteraction);
      window.removeEventListener("keydown", handleFirstInteraction);
      window.removeEventListener("touchstart", handleFirstInteraction);
    };
  }, []);

  const playDing = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== "running") return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      // A pleasant "ding" sound
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.5);
      
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.5);
    } catch (err) {
      console.error("Audio API error:", err);
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();
    
    const channel = supabase
      .channel(`global_incoming_messages_${viewerId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        async (payload) => {
          const row = payload.new as {
            id: string;
            sender_id: string;
            body: string;
            conversation_id: string;
          };
          
          if (row.sender_id === viewerId) return; // Ignore own messages

          // Check if we are already viewing this conversation
          if (window.location.pathname === "/chats" && window.location.search.includes(row.conversation_id)) {
             return; // Don't toast if we're actively looking at the chat
          }
          
          const { data: senderRow } = await supabase
            .from("profiles")
            .select("full_name, email")
            .eq("id", row.sender_id)
            .maybeSingle();

          const senderName = senderRow?.full_name ?? senderRow?.email ?? "Someone";

          const newToast: ToastMessage = {
            id: row.id,
            senderName,
            body: row.body,
            conversationId: row.conversation_id,
          };
          
          setMessages((prev) => [...prev, newToast]);
          playDing();
          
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
  }, [viewerId, playDing]);

  if (messages.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-3 pointer-events-none">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className="pointer-events-auto flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-xl bg-slate-900 border border-slate-700 p-4 shadow-2xl animate-in slide-in-from-right-10 fade-in cursor-pointer hover:bg-slate-800 transition-colors"
          onClick={() => {
            setMessages((prev) => prev.filter((m) => m.id !== msg.id));
            const url = `/chats?c=${msg.conversationId}`;
            // Route to a different tab or message tab
            window.open(url, '_blank');
          }}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white font-bold shadow-lg">
              {msg.senderName.charAt(0).toUpperCase()}
            </div>
            <div className="flex flex-col min-w-0">
              <p className="text-sm font-bold text-white truncate">{msg.senderName}</p>
              <p className="text-xs text-slate-400 truncate mt-0.5">{msg.body || "Sent a message"}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
