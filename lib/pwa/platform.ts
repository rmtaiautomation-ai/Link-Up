export type InstallPlatform = "android" | "ios" | "desktop";

export function detectInstallPlatform(userAgent: string, platform: string, maxTouchPoints: number): InstallPlatform {
  if (/iPad|iPhone|iPod/i.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "desktop";
}
