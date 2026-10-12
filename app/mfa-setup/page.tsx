import { redirect } from "next/navigation";

/** Saved MFA links now pass through the normal member-only application gate. */
export default function RetiredMfaPage() {
  redirect("/");
}
