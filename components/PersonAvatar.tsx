/**
 * A person's photo when we have one, their initials when we don't.
 *
 * Server Component — no interactivity. The image is decorative next to the name that
 * always sits beside it, so `alt` is empty and the initials fallback is `aria-hidden`;
 * screen readers read the name, not "AL".
 */
function initials(name: string | null, email: string): string {
  const source = name?.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  const letters = (parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "");
  return letters.toUpperCase() || "?";
}

export function PersonAvatar({
  name,
  email,
  avatarUrl,
  size = 40,
}: {
  name: string | null;
  email: string;
  avatarUrl: string | null;
  size?: number;
}) {
  if (avatarUrl) {
    return (
      // A plain <img>, not next/image: avatar URLs come from arbitrary OAuth providers
      // (Google, etc.), which would each need a remotePatterns entry in next.config, and
      // a 40px avatar gains nothing from the optimizer.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full border border-border object-cover"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-base font-bold text-white shadow-sm"
    >
      {initials(name, email)}
    </span>
  );
}
