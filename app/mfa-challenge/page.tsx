import { MfaChallengeClient } from "./MfaChallengeClient";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "2FA Verification" };

export default function MfaChallengePage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-bg">
      <MfaChallengeClient />
    </div>
  );
}
