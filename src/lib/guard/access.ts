/**
 * Who may see Guard controls.
 *
 * Normal visitors and customers only ever see that a guard is on duty
 * (shield badge + one status line). Scan controls, scores, findings and
 * the Guard panel are admin-only. NOTE: hiding UI is presentation, not
 * the security boundary — every Guard server function re-verifies the
 * caller's admin role server-side from user_roles.
 */
export function canSeeGuardPanel(isAdmin: boolean | undefined): boolean {
  return isAdmin === true;
}
export function guardNavVisible(isAdmin: boolean | undefined): boolean {
  return isAdmin === true;
}
export type GuardHomeVariant = "status-strip" | "admin-panel";
export function guardHomeVariant(isAdmin: boolean | undefined): GuardHomeVariant {
  return isAdmin === true ? "admin-panel" : "status-strip";
}
