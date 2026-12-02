import { NextRequest, NextResponse } from 'next/server';
import { requirePlayer } from '@/lib/world/auth';
import { isFlowOperatorAllowed } from './auth-policy';

/**
 * Require a signed-in player AND explicit operator allowlisting before exposing
 * the global TGG FLOW control plane. Authentication alone is not authorization.
 */
export async function requireFlowOperator(request: NextRequest): Promise<NextResponse | null> {
  const player = await requirePlayer(request);
  if (!player) {
    return NextResponse.json(
      { error: 'unauthenticated' },
      { status: 401, headers: { 'cache-control': 'no-store' } },
    );
  }
  if (!isFlowOperatorAllowed(player.id)) {
    return NextResponse.json(
      { error: 'forbidden' },
      { status: 403, headers: { 'cache-control': 'no-store' } },
    );
  }
  return null;
}
