import { WifiOffIcon } from "@/components/icons";

/** Spec §39: "Show an Offline indication." Text, not colour alone. */
export function OfflineBanner() {
  return (
    <p role="status" className="flex items-center gap-2 border-t border-chat-border px-6 py-2 text-base text-chat-surface-muted">
      <WifiOffIcon aria-hidden="true" width={16} height={16} />
      Offline — reconnecting…
    </p>
  );
}
