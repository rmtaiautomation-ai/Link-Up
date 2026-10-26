import { PhoneIcon } from "@/components/icons";

export function CallingPlaceholder() {
  return <div role="status" className="flex flex-1 flex-col items-center justify-center bg-[#090f1d] p-6 text-center text-white">
    <div aria-hidden="true" className="mb-8 flex h-28 w-28 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/10 text-blue-300 motion-safe:animate-pulse"><PhoneIcon width={36} height={36} /></div>
    <h2 className="mb-2 text-2xl font-semibold tracking-tight">Calling…</h2>
    <p className="text-slate-400">Placing your call…</p>
  </div>;
}
