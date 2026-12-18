import { NextResponse, type NextRequest } from 'next/server';
import { requirePlayer } from '@/lib/world/auth';
import { isFlowOperatorAllowed } from './auth-policy';
import { flowOperatorDenial } from './auth-guard-policy';

/** Require a signed-in player AND explicit operator allowlisting for FLOW administration. */
export async function requireFlowOperator(request: Request): Promise<NextResponse | null> {
  const player = await requirePlayer(request as NextRequest);
  const denial = flowOperatorDenial(player, isFlowOperatorAllowed);
  if (!denial) return null;
  return NextResponse.json(
    { error: denial.error },
    { status: denial.status, headers: { 'cache-control': 'no-store' } },
  );
}
