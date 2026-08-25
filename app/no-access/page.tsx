import type { Metadata } from "next";
import { StatusScreen } from "@/components/StatusScreen";
import { LockIcon } from "@/components/icons";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <StatusScreen
      icon={<LockIcon />}
      title="No access"
      message="Your account is not yet part of Robots Helper."
      detail="Signing in worked — you simply are not a member of this organization yet. Robots Helper is invitation-only, so ask an administrator to add you."
    />
  );
}
