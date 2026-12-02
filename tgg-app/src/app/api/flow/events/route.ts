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
  const execution_id = searchParams.get('execution_id') || undefined;
  const task_id = searchParams.get('task_id') || undefined;
  const agent_id = searchParams.get('agent_id') || undefined;
  const type = searchParams.get('type') || undefined;
  const limit = searchParams.get('limit') || undefined;
  const qs = new URLSearchParams();
  if (execution_id) qs.set('execution_id', execution_id);
  if (task_id) qs.set('task_id', task_id);
  if (agent_id) qs.set('agent_id', agent_id);
  if (type) qs.set('type', type);
  if (limit) qs.set('limit', limit);
  return proxy(`/v1/flow/events${qs.toString() ? '?' + qs.toString() : ''}`);
}

export async function POST(req: NextRequest) {
  const authError = await requireFlowOperator(req);
  if (authError) return authError;
  const body = await req.json();
  return proxy('/v1/flow/events', { method: 'POST', body });
}
