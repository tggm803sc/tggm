import { NextRequest, NextResponse } from 'next/server';
import { requirePlayer } from '@/lib/world/auth';

/** Require an authenticated TGG player before exposing the private FLOW control plane. */
export async function requireFlowPlayer(request: NextRequest): Promise<NextResponse | null> {
  const player = await requirePlayer(request);
  if (!player) {
    return NextResponse.json(
      { error: 'unauthenticated' },
      { status: 401, headers: { 'cache-control': 'no-store' } },
    );
  }
  return null;
}
