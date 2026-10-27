/** Shared publish allowlist. Screen capture is opt-in; camera and screen audio stay blocked. */
export const DAILY_SEND_PERMISSIONS = ["audio", "screenVideo"] as const;

export function hasDailySendPermissions(values: readonly string[]) {
  return values.length === DAILY_SEND_PERMISSIONS.length &&
    DAILY_SEND_PERMISSIONS.every(value => values.includes(value));
}
