import type { Metadata } from "next";
import { StatusScreen } from "@/components/StatusScreen";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <StatusScreen
      title="No access"
      message="Your account is not yet part of Robots Helper."
      detail="Signing in worked — you just are not a member of this organization. Robots Helper is invitation-only, so ask an administrator to add you."
    />
  );
}
