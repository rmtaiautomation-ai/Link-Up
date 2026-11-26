import "server-only";
export function pushConfig() {
  const enabled = process.env.CALL_PUSH_ENABLED?.trim();
  const publicKey = process.env.CALL_PUSH_PUBLIC_KEY?.trim();
  const privateKey = process.env.CALL_PUSH_PRIVATE_KEY?.trim();
  const subject = process.env.CALL_PUSH_SUBJECT?.trim();
  if (enabled !== "true" || !publicKey || !privateKey || !subject) return null;
  if (!/^B[A-Za-z0-9_-]{86}$/.test(publicKey) || !/^[A-Za-z0-9_-]{43}$/.test(privateKey)
    || !/^https:\/\/[^\s]+$/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}
