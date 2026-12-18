import { NextResponse } from 'next/server';
import { requireFlowOperator } from '@/lib/flow/auth';

export async function GET(request: Request) {
  const denied = await requireFlowOperator(request);
  if (denied) return denied;
  return NextResponse.redirect(new URL('/video-studio', request.url), { headers: { 'cache-control': 'no-store' } });
}
