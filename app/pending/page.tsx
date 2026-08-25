import type { Metadata } from "next";
import { StatusScreen } from "@/components/StatusScreen";
import { ClockIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Invitation pending" };

export default function PendingPage() {
  return (
    <StatusScreen
      icon={<ClockIcon />}
      title="Invitation pending"
      message="You have been invited to Robots Helper, but your membership is not active yet."
      detail="An administrator needs to activate it before you can use the application. Nothing is wrong with your account — you are simply waiting."
    />
  );
}
