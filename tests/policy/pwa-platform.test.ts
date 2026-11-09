import { expect, test } from "vitest";
import { detectInstallPlatform } from "@/lib/pwa/platform";

test.each([
  ["Mozilla Android Chrome", "Linux armv8", 5, "android"],
  ["Mozilla iPhone Safari", "iPhone", 5, "ios"],
  ["Mozilla iPad Safari", "iPad", 5, "ios"],
  ["Mozilla Macintosh Safari", "MacIntel", 5, "ios"],
  ["Mozilla Macintosh Safari", "MacIntel", 0, "desktop"],
  ["Mozilla Windows Chrome", "Win32", 0, "desktop"],
])("device guidance detects %s", (ua, platform, touch, expected) => {
  expect(detectInstallPlatform(ua as string, platform as string, touch as number)).toBe(expected);
});
