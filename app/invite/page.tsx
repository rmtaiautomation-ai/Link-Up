import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { StatusScreen } from "@/components/StatusScreen";
import { SendIcon } from "@/components/icons";
import { acceptInvitation } from "@/lib/invitations/actions";

export default async function InvitePage(props: { searchParams: Promise<{ token?: string }> }) {
  const searchParams = await props.searchParams;
  const token = searchParams.token;
  
  if (!token) {
    return (
      <StatusScreen
        icon={<SendIcon />}
        title="Invalid Invitation"
        message="This invitation link is missing a token."
        detail="Please ask your administrator for a new invitation link."
      />
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    // Redirect to login, then back to this page
    redirect(`/login?next=${encodeURIComponent(`/invite?token=${token}`)}`);
  }

  // Check invitation validity
  const { data: inv, error } = await supabase
    .from("invitations")
    .select("*, organizations(name)")
    .eq("token", token)
    .single();

  if (error || !inv) {
    return (
      <StatusScreen
        icon={<SendIcon />}
        title="Invalid Invitation"
        message="We could not find this invitation."
        detail="It may have been deleted, or the link is incorrect."
      />
    );
  }

  if (inv.revoked_at) {
    return (
      <StatusScreen
        icon={<SendIcon />}
        title="Invitation Revoked"
        message="This invitation has been revoked."
        detail="You cannot use this link to join the organization."
      />
    );
  }

  if (new Date(inv.expires_at) < new Date()) {
    return (
      <StatusScreen
        icon={<SendIcon />}
        title="Invitation Expired"
        message="This invitation has expired."
        detail="Please ask your administrator for a new invitation link."
      />
    );
  }

  if (inv.accepted_at) {
    return (
      <StatusScreen
        icon={<SendIcon />}
        title="Already Accepted"
        message="This invitation has already been used."
        detail="If you accepted it, you can just go to the dashboard."
      />
    );
  }

  const orgName = (inv.organizations as any)?.name ?? "the organization";

  return (
    <div className="flex min-h-[100dvh] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[var(--radius-panel)] border border-border bg-surface-raised p-8 shadow-[var(--shadow-card)] text-center flex flex-col items-center">
        <div className="mb-4 text-accent">
          <SendIcon width={48} height={48} />
        </div>
        <h1 className="mb-2 text-2xl font-bold tracking-tight text-text">
          Join {orgName}
        </h1>
        <p className="mb-8 text-base text-muted">
          You have been invited to join as a {inv.role.replace('_', ' ')}.
        </p>
        
        <form
          action={async () => {
            "use server";
            await acceptInvitation(token);
            redirect("/");
          }}
          className="w-full"
        >
          <button
            type="submit"
            className="w-full flex min-h-12 items-center justify-center rounded-[var(--radius-control)] bg-primary px-4 text-base font-semibold text-primary-inverse transition-colors hover:bg-primary-hover"
          >
            Accept Invitation
          </button>
        </form>
      </div>
    </div>
  );
}
