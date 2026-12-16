// This guard is opt-in for the fixed-loopback acceptance batch only.
export function localQaLaunchMode(env = process.env) {
  return env.TGG_QA_LOCAL_BATCH === '1' ? { headless: env.TGG_QA_SHOW !== '1' } : {};
}

export function stopLocalQaBrowser(browser) {
  if (process.env.TGG_QA_LOCAL_BATCH !== '1') return;
  let stopping = false;
  const close = async () => {
    if (stopping) return;
    stopping = true;
    process.exitCode = 2;
    await browser.close().catch(() => {});
  };
  process.on('disconnect', close);
  process.on('message', message => { if (message?.tggQaCancel === true) void close(); });
  process.channel?.unref();
  if (!process.connected) void close();
}

export async function protectLocalQaPage(page, target) {
  if (process.env.TGG_QA_LOCAL_BATCH !== '1') return;
  const origin = new URL(target).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Expected the guarded loopback origin.');
  if (process.env.TGG_QA_SHOW === '1') {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => { document.title = 'TGG World Local QA'; }, { once: true });
    });
  }
  const context = page.context();
  await context.routeWebSocket('**/*', socket => socket.close());
  await context.route('**/*', async route => {
    try {
      const request = route.request();
      if (new URL(request.url()).origin !== origin || !['GET', 'HEAD'].includes(request.method())) return await route.abort();
      const response = await route.fetch({ maxRedirects: 0, timeout: 15000 });
      if (response.status() >= 300 && response.status() < 400) return await route.abort();
      await route.fulfill({ response });
    } catch {
      await route.abort().catch(() => {});
    }
  });
}
