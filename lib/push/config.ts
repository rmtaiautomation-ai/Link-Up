import "server-only";
export function pushConfig() {
  const publicKey = process.env.CALL_PUSH_PUBLIC_KEY;
  const privateKey = process.env.CALL_PUSH_PRIVATE_KEY;
  const subject = process.env.CALL_PUSH_SUBJECT;
  if (process.env.CALL_PUSH_ENABLED !== "true" || !publicKey || !privateKey || !subject) return null;
  if (!/^B[A-Za-z0-9_-]{86}$/.test(publicKey) || !/^[A-Za-z0-9_-]{43}$/.test(privateKey)
    || !/^https:\/\/[^\s]+$/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}
