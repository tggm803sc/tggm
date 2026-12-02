import { NextRequest, NextResponse } from 'next/server';
import { requireFlowOperator } from '@/lib/flow/auth';

const FLOW_URL = process.env.TGG_FLOW_URL ?? 'http://127.0.0.1:10060';

async function proxy(pathname: string, init?: RequestInit) {
  const res = await fetch(`${FLOW_URL}${pathname}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.ok ? 200 : res.status });
}

export async function GET(req: NextRequest) {
  const authError = await requireFlowOperator(req);
  if (authError) return authError;
  return proxy('/v1/flow/projects');
}

export async function POST(req: NextRequest) {
  const authError = await requireFlowOperator(req);
  if (authError) return authError;
  const body = await req.json();
  return proxy('/v1/flow/projects', { method: 'POST', body });
}