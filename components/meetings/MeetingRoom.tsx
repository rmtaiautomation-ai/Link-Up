"use client";

import { useEffect, useState, useRef } from "react";

import { JitsiMeeting, JaaSMeeting } from "@jitsi/react-sdk";
import { getJitsiConfig, JITSI_DOMAIN } from "@/lib/meetings/jitsi-config";
import { DailyAudioRoom } from "./DailyAudioRoom";

type MeetingRoomProps = {
  dailyEndpoint?: string;
  dailyAutoJoin?: boolean;
  roomId: string;
  displayName: string;
  email: string;
  jwt?: string | null;
  onLeave: () => void | boolean | Promise<void | boolean>;
  onJoined?: () => void;
  onDisconnected?: () => void;
  controls?: {
    isHost: boolean;
    removeParticipantEndpoint?: string;
    onEndMeeting: () => Promise<void | boolean>;
  };
};

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

interface JitsiExternalApi {
  addListener: (event: string, handler: () => void) => void;
  executeCommand: (command: string) => void;
}

export function MeetingRoom(props: MeetingRoomProps) {
  if (props.dailyEndpoint) return <DailyAudioRoom endpoint={props.dailyEndpoint} autoJoin={props.dailyAutoJoin} onLeave={props.onLeave}
    onJoined={props.onJoined} onDisconnected={props.onDisconnected} controls={props.controls} />;
  return <JitsiRoom {...props} />;
}

function JitsiRoom({
  roomId,
  displayName,
  email,
  jwt,
  onLeave,
  onJoined,
  onDisconnected,
  controls,
}: MeetingRoomProps) {
  const [duration, setDuration] = useState(0);
  const [isJoined, setIsJoined] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const endingRef = useRef(false);
  const apiRef = useRef<JitsiExternalApi | null>(null);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isJoined) {
      interval = setInterval(() => {
        setDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isJoined]);

  const handleReadyToClose = () => {
    onDisconnected?.();
    if (!endingRef.current) void onLeave();
  };

  const handleVideoConferenceJoined = () => {
    setIsJoined(true);
    onJoined?.();
  };

  const handleVideoConferenceLeft = () => {
    setIsJoined(false);
    onDisconnected?.();
    if (!endingRef.current) void onLeave();
  };

  const jitsiConfig = getJitsiConfig(displayName, email);

  const handleEndMeeting = async () => {
    if (!controls || endingRef.current) return;
    endingRef.current = true;
    setIsEnding(true);
    setEndError(null);
    try {
      if (await controls.onEndMeeting() === false) {
        setEndError("The meeting could not be marked ended. Please try again.");
        return;
      }
      apiRef.current?.executeCommand("endConference");
      await onLeave();
    } catch { setEndError("Could not finish closing the conference. Please try ending it again."); }
    finally { endingRef.current = false; setIsEnding(false); }
  };

  const handleLeave = async () => {
    if (endingRef.current) return;
    endingRef.current = true;
    setEndError(null);
    try {
      if (await onLeave() === false) { setEndError("Could not leave cleanly. Please try again."); return; }
      apiRef.current?.executeCommand("hangup");
    } catch { setEndError("Could not leave cleanly. Please try again."); }
    finally { endingRef.current = false; }
  };

  // Determine if this is a JaaS (8x8) meeting
  const jaasAppId = process.env.NEXT_PUBLIC_JAAS_APP_ID;
  const isJaas = Boolean(jwt && jaasAppId);

  // Shared props for both JitsiMeeting and JaaSMeeting
  const sharedProps = {
    configOverwrite: jitsiConfig.configOverwrite,
    interfaceConfigOverwrite: jitsiConfig.interfaceConfigOverwrite,
    userInfo: jitsiConfig.userInfo,
    jwt: jwt || undefined,
    onApiReady: (externalApi: JitsiExternalApi) => {
      apiRef.current = externalApi;
      externalApi.addListener("readyToClose", handleReadyToClose);
      externalApi.addListener("videoConferenceJoined", handleVideoConferenceJoined);
      externalApi.addListener("videoConferenceLeft", handleVideoConferenceLeft);
    },
    getIFrameRef: (iframeRef: HTMLDivElement) => {
      iframeRef.style.height = "100%";
      iframeRef.style.width = "100%";
      iframeRef.style.border = "none";
    },
    spinner: () => (
      <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-900 text-white backdrop-blur-md">
        <div className="flex h-32 w-32 items-center justify-center rounded-full bg-blue-600/20 mb-8 animate-pulse">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-blue-600 shadow-xl">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-white border-t-transparent" />
          </div>
        </div>
        <h2 className="text-2xl font-semibold mb-2">Initializing...</h2>
        <p className="text-slate-400 flex items-center gap-2">
          Connecting to meeting
        </p>
      </div>
    ),
  };

  return (
    <div className="flex flex-col h-full w-full relative bg-slate-950">
      {endError && <p role="alert" className="absolute top-16 left-4 right-4 z-50 rounded-xl bg-red-950 p-4 text-base text-red-100">{endError}</p>}
      {/* Debug Overlay */}
      <div className="absolute top-4 left-4 z-50 bg-black/75 text-white text-xs px-3 py-1.5 rounded-lg border border-white/20 font-mono select-all">
        Room: {roomId} | Mode: {isJaas ? "JaaS (8x8)" : "Jitsi"}
      </div>

      {/* Meeting IFrame */}
      <div className="flex-1 w-full bg-slate-950 overflow-hidden">
        {isJaas ? (
          /* JaaSMeeting handles domain (8x8.vc) and room name prefixing automatically */
          <JaaSMeeting
            appId={jaasAppId!}
            roomName={roomId}
            {...sharedProps}
          />
        ) : (
          /* Fallback to regular JitsiMeeting for non-JaaS deployments */
          <JitsiMeeting
            domain={JITSI_DOMAIN}
            roomName={roomId}
            {...sharedProps}
          />
        )}
      </div>

      {/* Custom Sticky Footer */}
      {isJoined && (
        <div className="sticky bottom-0 left-0 w-full bg-slate-900 border-t border-slate-800 px-6 py-4 flex items-center justify-between shadow-2xl z-20">
          <div className="flex items-center gap-4">
            <span className="font-mono text-slate-300 font-medium">
              {formatDuration(duration)}
            </span>
            <div className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
          </div>

          <div className="flex items-center gap-3">
            {controls?.isHost ? (
              <button
                onClick={handleEndMeeting}
                disabled={isEnding}
                className="rounded-lg bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors disabled:opacity-50"
              >
                {isEnding ? "Ending..." : "End Meeting for All"}
              </button>
            ) : (
              <button
                onClick={handleLeave}
                className="rounded-lg bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors"
              >
                Leave meeting
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
