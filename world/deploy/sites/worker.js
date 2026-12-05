/**
 * TGG World — Living City on FreeBuff Sites.
 *
 * A Sites deployment is capped at 10 MiB in total, while the release carries
 * 60.9 MB of licensed models, textures and HDR skies. Only the app shell
 * (HTML/JS/CSS, ~4.6 MiB) is uploaded as static assets; every heavy file lives
 * byte-for-byte in the site's R2 bucket and is served here at the exact URL the
 * app requests. Seeding happens from a temporary deployment with a token; this
 * production module has no write route.
 */
import { handleBuilderApi } from './builder-api.mjs';

const HEAVY = /\.(glb|gltf|hdr|jpe?g|png|webp|ktx2|bin|json|md)$/i;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const builder = await handleBuilderApi(request, env, url);
    if (builder) return builder;

    // Heavy files live in R2 *when the bucket is bound*. An environment without
    // the FILES binding used to throw here, which is why every texture and HDR
    // answered 502 and the world rendered untextured. Without a bucket the
    // request falls through to the static assets, where the shipped 512 px PBR
    // maps actually are.
    if (HEAVY.test(url.pathname) && env.FILES) {
      try {
        const object = await env.FILES.get(url.pathname.slice(1));
        if (object) {
          return new Response(object.body, {
            headers: {
              'content-type': object.httpMetadata?.contentType || 'application/octet-stream',
              'cache-control': 'public, max-age=31536000, immutable',
            },
          });
        }
      } catch (error) {
        console.warn('[sites] R2 read failed, serving the deployment instead', url.pathname, error);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
