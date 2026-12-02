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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireFlowOperator(req);
  if (authError) return authError;
  const { id } = await params;
  return proxy(`/v1/flow/agents/${encodeURIComponent(id)}`);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireFlowOperator(req);
  if (authError) return authError;
  const { id } = await params;
  const body = await req.json();
  return proxy(`/v1/flow/agents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireFlowOperator(req);
  if (authError) return authError;
  const { id } = await params;
  const body = await req.json();
  return proxy(`/v1/flow/agents/${encodeURIComponent(id)}/heartbeat`, {
    method: 'POST',
    body,
  });
}
