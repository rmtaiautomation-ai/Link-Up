import type { Metadata } from "next";
import { StatusScreen } from "@/components/StatusScreen";
import { LockIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Account disabled" };

export default function AccountDisabledPage() {
  return (
    <StatusScreen
      icon={<LockIcon />}
      title="Account disabled"
      message="Your Robots Helper account has been suspended."
      detail="Your records have not been deleted and nothing has been lost. Contact an administrator if you think this is a mistake."
    />
  );
}
