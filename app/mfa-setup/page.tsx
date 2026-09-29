import { MfaSetupClient } from "./MfaSetupClient";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "2FA Setup" };

export default function MfaSetupPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-bg">
      <MfaSetupClient />
    </div>
  );
}
