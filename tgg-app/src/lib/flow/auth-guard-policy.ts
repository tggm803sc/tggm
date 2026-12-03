export type FlowOperatorDenial = {
  status: 401 | 403;
  error: 'unauthenticated' | 'forbidden';
};

/** Pure authorization decision shared by the HTTP guard and unit tests. */
export function flowOperatorDenial(
  player: { id: string } | null | undefined,
  isAllowed: (playerId: string) => boolean,
): FlowOperatorDenial | null {
  if (!player?.id) return { status: 401, error: 'unauthenticated' };
  if (!isAllowed(player.id)) return { status: 403, error: 'forbidden' };
  return null;
}
