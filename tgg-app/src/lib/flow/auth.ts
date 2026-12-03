import { NextResponse, type NextRequest } from 'next/server';
import { requirePlayer } from '@/lib/world/auth';
import { isFlowOperatorAllowed } from './auth-policy';

type FlowPlayer = { id: string };
type PlayerResolver = (request: Request) => Promise<FlowPlayer | null>;

export function createFlowOperatorGuard(options: {
  resolvePlayer?: PlayerResolver;
  isAllowed?: (playerId: string) => boolean;
} = {}) {
  const resolvePlayer = options.resolvePlayer ?? ((request) => requirePlayer(request as NextRequest));
  const isAllowed = options.isAllowed ?? isFlowOperatorAllowed;

  /** Require a signed-in player AND explicit operator allowlisting for FLOW administration. */
  return async function requireFlowOperator(request: Request): Promise<NextResponse | null> {
    const player = await resolvePlayer(request);
    if (!player) {
      return NextResponse.json(
        { error: 'unauthenticated' },
        { status: 401, headers: { 'cache-control': 'no-store' } },
      );
    }
    if (!isAllowed(player.id)) {
      return NextResponse.json(
        { error: 'forbidden' },
        { status: 403, headers: { 'cache-control': 'no-store' } },
      );
    }
    return null;
  };
}

export const requireFlowOperator = createFlowOperatorGuard();
