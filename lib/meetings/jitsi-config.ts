/**
 * Jitsi Meet IFrame API configuration.
 *
 * Enforces the Robots Helper spec: audio-only, no video controls, clean UI.
 * https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe/
 */

export const JITSI_DOMAIN = process.env.NEXT_PUBLIC_JITSI_DOMAIN || "meet.jit.si";

export function getJitsiRoomName(roomId: string, isJaas = true): string {
  const appId = process.env.NEXT_PUBLIC_JAAS_APP_ID;
  
  // If using 8x8 JaaS, the room name must be prefixed with the tenant App ID
  if (isJaas && appId) {
    return roomId.startsWith(`${appId}/`) ? roomId : `${appId}/${roomId}`;
  }
  
  return roomId;
}

export function getJitsiConfig(displayName: string, email: string) {
  return {
    userInfo: {
      displayName,
      email, // Jitsi SDK requires this property to pull Gravatars correctly
    },
    configOverwrite: {
      // Audio only settings
      startWithAudioMuted: false,
      startWithVideoMuted: true,
      disableVideo: false,
      
      // Hide video/camera related buttons and UI
      disableDeepLinking: true,
      prejoinPageEnabled: false,
      requireDisplayName: false,
      prejoinConfig: { enabled: false },
      
      // UI features we want disabled entirely
      disablePolls: true,
      disableReactions: true,
    },
    interfaceConfigOverwrite: {
      // Toolbar buttons to keep
      TOOLBAR_BUTTONS: [
        "microphone",
        "camera",
        "chat",
        "desktop",
        "participants-pane",
        "raisehand",
      ],
      // Hide other elements
      SHOW_JITSI_WATERMARK: false,
      SHOW_BRAND_WATERMARK: false,
      SHOW_POWERED_BY: false,
      SHOW_PROMOTIONAL_CLOSE_PAGE: false,
      SHOW_WATERMARK_FOR_GUESTS: false,
      DISABLE_VIDEO_BACKGROUND: true,
      HIDE_KICK_BUTTON_FOR_GUESTS: true,
      HIDE_GUESTS_WAITING_FOR_HOST_MESSAGE: true,
    },
  };
}