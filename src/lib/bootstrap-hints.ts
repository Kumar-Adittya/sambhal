/** Whether /login may show empty-DB dump credential hints. */
export function showBootstrapLoginHints() {
  const raw = process.env.SHOW_BOOTSTRAP_LOGINS?.trim().toLowerCase();
  if (raw === "1" || raw === "true" || raw === "yes" || raw === "on") return true;
  if (raw === "0" || raw === "false" || raw === "no" || raw === "off") return false;
  return process.env.NODE_ENV !== "production";
}
