import { db } from '@/lib/db';
import { verifyPlayerSessionToken } from './session';

/** Signed, httpOnly cookie set only after Steam identity verification. */
export const PLAYER_COOKIE = 'tgg_player_id';

export interface SessionPlayer {
  id: string;
}

/** Resolve a player only from a valid, signed, time-limited server session. */
export async function requirePlayer(request: Request): Promise<SessionPlayer | null> {
  const cookie = request.headers.get('cookie')?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${PLAYER_COOKIE}=`));
  const token = cookie?.slice(PLAYER_COOKIE.length + 1);
  const id = verifyPlayerSessionToken(token);
  if (!id) return null;
  const player = await db.tggPlayer.findUnique({ where: { id }, select: { id: true } });
  return player ?? null;
}
