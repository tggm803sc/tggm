const API_PREFIX = '/api/video-ai';

export function videoAiProxyTarget(incoming: URL, internalBase: string): URL | null {
  const target = URL.parse(internalBase);
  if (!target || !['http:', 'https:'].includes(target.protocol) || target.username || target.password) {
    throw new Error('video_ai_internal_url_invalid');
  }

  if (!incoming.pathname.startsWith(API_PREFIX + '/')) return null;
  const pathname = incoming.pathname.slice(API_PREFIX.length);
  if (pathname.startsWith('//')) return null;

  target.pathname = pathname;
  target.search = incoming.search;
  target.hash = '';
  return target;
}
