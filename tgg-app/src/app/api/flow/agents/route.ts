import { NextRequest, NextResponse } from 'next/server';
import { requireFlowOperator } from '@/lib/flow/auth';

const FLOW_URL = process.env.TGG_FLOW_URL ?? 'http://127.0.0.1:10060';

async function proxy(pathname: string, init?: RequestInit) {
  const res = await fetch(`${FLOW_URL}${pathname}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init?.headers || {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.ok ? 200 : res.status });
}

export async function GET(req: NextRequest) {
  const authError = await requireFlowOperator(req);
  if (authError) return authError;
  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || undefined;
  const agent_type = searchParams.get('agent_type') || undefined;
  const qs = new URLSearchParams();
  if (status) qs.set('status', status);
  if (agent_type) qs.set('agent_type', agent_type);
  return proxy(`/v1/flow/agents${qs.toString() ? '?' + qs.toString() : ''}`);
}

export async function POST(req: NextRequest) {
  const authError = await requireFlowOperator(req);
  if (authError) return authError;
  const body = await req.json();
  return proxy('/v1/flow/agents', { method: 'POST', body });
}
