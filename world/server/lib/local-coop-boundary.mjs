/** An explicitly enabled, direct-loopback route for the existing private co-op relay. */
const pathPattern = /^\/__tgg\/coop\/(?:create|join|pulse|leave)$/;
const proxyHeader = /^(?:forwarded|via|x-real-ip|x-forwarded-.*)$/i;

function reject(res, status, error) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify({ error }));
}

/** This is a local preview only; no reverse proxy or public application host is supported. */
export function createLocalCoopBoundary({ bind, port, controlOrigin, appOrigin, handler } = {}) {
  if (handler === null || handler === undefined) return null;
  const exactHost = '127.0.0.1:' + port;
  const exactOrigin = 'http://' + exactHost;
  if (typeof handler !== 'function' || bind !== '127.0.0.1' || !Number.isSafeInteger(port) ||
      port < 1024 || port > 65535 || controlOrigin !== 'http://localhost:' + port || appOrigin !== exactOrigin) {
    throw new Error('Local co-op requires explicitly separate literal loopback app and control origins.');
  }

  return async function route(req, res, pathname) {
    if (!pathname.startsWith('/__tgg/coop/')) return false;
    if (!pathPattern.test(pathname) || req.url !== pathname) {
      reject(res, 404, 'Room route not found.');
      return true;
    }
    const headers = req.headers || {};
    if (req.socket?.remoteAddress !== '127.0.0.1' || headers.host !== exactHost ||
        headers.origin !== exactOrigin ||
        (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin') ||
        Object.keys(headers).some(key => proxyHeader.test(key)) ||
        headers.authorization !== undefined || headers.cookie !== undefined) {
      reject(res, 403, 'Private room preview requires a direct application-origin request.');
      return true;
    }
    if (req.method !== 'POST') {
      reject(res, 405, 'POST only.');
      return true;
    }
    if (headers['content-type'] !== 'application/json') {
      reject(res, 415, 'Expected JSON.');
      return true;
    }
    res.setHeader('cache-control', 'no-store');
    // #421 owns the existing room code, message, lease/expiry and payload validation.
    // Never proxy this request elsewhere or supply administrative credentials.
    await handler(req, res, () => reject(res, 404, 'Room handler did not recognize this route.'));
    return true;
  };
}
