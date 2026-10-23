export function CallingPlaceholder() {
  return <div role="status" className="flex flex-1 flex-col items-center justify-center bg-slate-900 p-6 text-center text-white">
    <div aria-hidden="true" className="mb-8 flex h-32 w-32 items-center justify-center rounded-full bg-blue-600/20 text-4xl motion-safe:animate-pulse">☎</div>
    <h2 className="mb-2 text-2xl font-semibold">Calling…</h2>
    <p className="text-slate-400">Placing your call…</p>
  </div>;
}
