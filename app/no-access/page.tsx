import type { Metadata } from "next";
import { StatusScreen } from "@/components/StatusScreen";
import { LockIcon } from "@/components/icons";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <StatusScreen
      icon={<LockIcon />}
      title="No access"
      message="You don't have access to Robots Helper yet."
      detail="Please contact your administrator to request access. If you have access through another account, sign out and use that account."
    />
  );
}
