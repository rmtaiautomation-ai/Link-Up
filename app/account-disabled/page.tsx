import type { Metadata } from "next";
import { StatusScreen } from "@/components/StatusScreen";

export const metadata: Metadata = { title: "Account disabled" };

export default function AccountDisabledPage() {
  return (
    <StatusScreen
      title="Account disabled"
      message="Your Robots Helper account has been suspended."
      detail="Your records have not been deleted. Contact an administrator if you think this is a mistake."
    />
  );
}
