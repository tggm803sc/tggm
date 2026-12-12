import { NextResponse } from 'next/server';
import { requireFlowOperator } from '@/lib/flow/auth';
import { videoAiProxyTarget } from '@/lib/video-ai/proxy-target';

const INTERNAL_TOKEN = () => process.env.TGG_VIDEO_AI_INTERNAL_TOKEN ?? '';
const INTERNAL_BASE = () => process.env.TGG_VIDEO_AI_INTERNAL_URL ?? 'http://video-ai:10050';
const REQUEST_HEADERS = ['accept','content-type','range','x-tgg-asset-name','x-tgg-asset-type','x-tgg-duration-ms'];
const RESPONSE_HEADERS = ['accept-ranges','content-disposition','content-length','content-range','content-type','etag','last-modified','x-tgg-owner','x-tgg-service'];

async function proxy(request: Request): Promise<Response> {
  const denied = await requireFlowOperator(request);
  if (denied) return denied;
  const token = INTERNAL_TOKEN();
  if (Buffer.byteLength(token, 'utf8') < 32) {
    return NextResponse.json({ ok: false, error: 'video_ai_internal_auth_not_configured' }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
  let target: URL | null;
  try {
    target = videoAiProxyTarget(new URL(request.url), INTERNAL_BASE());
  } catch {
    return NextResponse.json({ ok: false, error: 'video_ai_internal_url_invalid' }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
  if (!target) {
    return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404, headers: { 'cache-control': 'no-store' } });
  }

  const headers = new Headers();
  headers.set('authorization', `Bearer ${token}`);
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body;
  const init: RequestInit & { duplex?: 'half' } = { method: request.method, headers, cache: 'no-store', redirect: 'manual' };
  if (body) { init.body = body; init.duplex = 'half'; }
  try {
    const upstream = await fetch(target, init);
    const responseHeaders = new Headers();
    for (const name of RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    responseHeaders.set('cache-control', 'no-store');
    responseHeaders.set('x-tgg-proxy', 'authenticated');
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
  } catch {
    return NextResponse.json({ ok: false, error: 'video_ai_unavailable' }, { status: 502, headers: { 'cache-control': 'no-store' } });
  }
}
export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
