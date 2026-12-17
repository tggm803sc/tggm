import assert from 'node:assert/strict';
import test from 'node:test';
import { videoAiProxyTarget } from '../src/lib/video-ai/proxy-target.ts';

test('Video AI proxy keeps the configured origin and forwards the API path and query', () => {
  const incoming = new URL('https://hub.example/api/video-ai/v1/projects/project%201/state?format=short');
  const target = videoAiProxyTarget(incoming, 'https://video.service.example:8443');
  assert.equal(target?.origin, 'https://video.service.example:8443');
  assert.equal(target?.pathname, '/v1/projects/project%201/state');
  assert.equal(target?.search, '?format=short');
});

test('Video AI proxy accepts only its route prefix', () => {
  const incoming = new URL('https://hub.example/api/video-ai-disabled/v1/jobs');
  assert.equal(videoAiProxyTarget(incoming, 'http://video-ai:10050'), null);
});

test('Video AI proxy rejects invalid and non-HTTP service configuration', () => {
  const incoming = new URL('https://hub.example/api/video-ai/health');
  for (const config of ['', 'video-ai', 'file:///video-ai', 'https://user@video-ai']) {
    assert.throws(() => videoAiProxyTarget(incoming, config), /video_ai_internal_url_invalid/);
  }
});
