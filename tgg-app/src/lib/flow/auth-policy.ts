/**
 * FLOW is a global orchestration control plane, not a normal player resource.
 * An authenticated player is not automatically an operator. Empty or missing
 * configuration denies access by default.
 */
export function isFlowOperatorAllowed(
  playerId: string,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!playerId) return false;
  const allowed = (env.TGG_FLOW_OPERATOR_PLAYER_IDS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return allowed.includes(playerId);
}
