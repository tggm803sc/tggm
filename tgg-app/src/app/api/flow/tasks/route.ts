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
  const status = searchParams.get('status') || undefined;
  const assigned_agent = searchParams.get('assigned_agent') || undefined;
  const limit = searchParams.get('limit') || undefined;
  const qs = new URLSearchParams();
  if (execution_id) qs.set('execution_id', execution_id);
  if (status) qs.set('status', status);
  if (assigned_agent) qs.set('assigned_agent', assigned_agent);
  if (limit) qs.set('limit', limit);
  return proxy(`/v1/flow/tasks${qs.toString() ? '?' + qs.toString() : ''}`);
}

export async function POST(req: NextRequest) {
  const authError = await requireFlowOperator(req);
  if (authError) return authError;
  const body = await req.json();
  return proxy('/v1/flow/tasks', { method: 'POST', body });
}
