import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { createCoopMiddleware } from './server/lib/coop-rooms.mjs';

/**
 * A delivered asset is a file. Vite's dev SPA fallback answers any request whose
 * Accept carries a wildcard — exactly what an `<img>` and a GLB fetch send — with
 * index.html, so a missing `assets/...` URL would read as HTTP 200 and fail later
 * as an unreadable image. Answering 404 for an absent file under `public/assets/`
 * is what a static host, and `vite preview`, already do.
 */
function assetFilesAreFiles() {
  return {
    name: 'tgg-asset-404',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = (request.url || '').split('?')[0];
        if (!pathname.startsWith('/assets/')) return next();
        let file;
        try {
          file = join(server.config.publicDir, decodeURIComponent(pathname));
        } catch {
          return next();
        }
        if (existsSync(file)) return next();
        response.statusCode = 404;
        response.setHeader('content-type', 'text/plain');
        response.end('Not found');
      });
    },
  };
}

/**
 * The cinematic editor edits real sequences and exports the literal that goes
 * back into `cinematic-sequences.js`. Printing a literal is not enough to
 * "export back into" the file, so the file's own source is compiled in as
 * `__TGG_CINEMATIC_SEQUENCES_SOURCE__`. The editor replaces exactly one entry
 * in that text and offers the whole file back, so the surrounding comments and
 * formatting survive an edit.
 *
 * It is a define, not a raw import: `node --test` imports the same modules
 * without Vite, and the identifier simply reads as an empty source there.
 */
function cinematicSequencesSource() {
  const sourceFile = join('src', 'world', 'game', 'cinematic-sequences.js');
  return {
    name: 'tgg-cinematic-sequences-source',
    config() {
      // Read on every config load, so a dev server restarted after an edit
      // exports the file as it is now rather than as it was at boot.
      const text = existsSync(sourceFile) ? readFileSync(sourceFile, 'utf8') : '';
      return { define: { __TGG_CINEMATIC_SEQUENCES_SOURCE__: JSON.stringify(text) } };
    },
  };
}

function privateCoop() {
  const enabled = process.env.TGG_COOP === '1';
  function register(server) {
    if (enabled) server.middlewares.use(createCoopMiddleware());
  }
  return {
    name: 'tgg-private-coop',
    config: () => ({ define: { __TGG_COOP__: JSON.stringify(enabled) } }),
    configureServer: register,
    configurePreviewServer: register,
  };
}

const previewHosts = (process.env.TGG_PREVIEW_HOSTS || process.env.TGG_PREVIEW_HOST || '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);

// Pair the generated preview manifest with the JavaScript that actually loaded.
const previewIdentity=process.env.TGG_STAMPED_PREVIEW==='1' ? {
  commit:process.env.GITHUB_SHA,
  run:process.env.GITHUB_RUN_ID,
  attempt:process.env.GITHUB_RUN_ATTEMPT,
} : null;
if(previewIdentity&&(!/^[a-f0-9]{40}$/.test(previewIdentity.commit??'')||
  !/^[1-9][0-9]{0,15}$/.test(previewIdentity.run??'')||
  !/^[1-9][0-9]{0,5}$/.test(previewIdentity.attempt??''))){
  throw new Error('The preview build identity is incomplete.');
}

export default defineConfig({
  define: {__TGG_STUDIO_PREVIEW_IDENTITY__:JSON.stringify(previewIdentity)},
  base: './',
  plugins: [assetFilesAreFiles(), cinematicSequencesSource(), privateCoop()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: previewHosts.length ? previewHosts : undefined,
    proxy: {
      '/builder-api': { target: 'http://127.0.0.1:8788', changeOrigin: true },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: previewHosts.length ? previewHosts : undefined,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      input: {
        main: 'index.html',
        universe: 'universe.html',
        world: 'world.html',
        realCity: 'real-city.html',
        play: 'play.html',
        specialists: 'specialists.html',
        builder: 'builder.html',
        identity: 'identity.html',
        forge: 'forge.html',
        engineering: 'engineering.html',
        projectforge: 'projectforge.html',
        workbench: 'workbench.html',
        graphics: 'graphics.html',
        cloud: 'cloud.html',
        animatorsSupervisor: 'animators-supervisor/index.html',
        gameSupervisor: 'game-studio/index.html',
        digitalProductionSupervisor: 'film-studio/digital-production.html',
        conceptDesignerSupervisor: 'film-studio/concept-designer.html',
        studiosAssetReview: 'film-studio/asset-review.html',
      },
    },
  },
  assetsInclude: ['**/*.glb', '**/*.gltf', '**/*.hdr'],
});
