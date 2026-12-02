import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { verifyPlayerSessionToken } from './session';

/** Signed, httpOnly cookie set only after Steam identity verification. */
export const PLAYER_COOKIE = 'tgg_player_id';

export interface SessionPlayer {
  id: string;
}

/** Resolve a player only from a valid, signed, time-limited server session. */
export async function requirePlayer(request: NextRequest): Promise<SessionPlayer | null> {
  const token = request.cookies.get(PLAYER_COOKIE)?.value;
  const id = verifyPlayerSessionToken(token);
  if (!id) return null;
  const player = await db.tggPlayer.findUnique({ where: { id }, select: { id: true } });
  return player ?? null;
}
