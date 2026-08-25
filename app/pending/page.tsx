import type { Metadata } from "next";
import { StatusScreen } from "@/components/StatusScreen";

export const metadata: Metadata = { title: "Invitation pending" };

export default function PendingPage() {
  return (
    <StatusScreen
      title="Invitation pending"
      message="You have been invited to Robots Helper, but the invitation has not been activated yet."
      detail="An administrator needs to activate your membership before you can use the application."
    />
  );
}
