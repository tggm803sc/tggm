import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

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

const previewHosts = (process.env.TGG_PREVIEW_HOSTS || process.env.TGG_PREVIEW_HOST || '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
  base: './',
  plugins: [assetFilesAreFiles()],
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
        play: 'play.html',
        specialists: 'specialists.html',
        builder: 'builder.html',
        identity: 'identity.html',
        forge: 'forge.html',
        engineering: 'engineering.html',
        projectforge: 'projectforge.html',
        workbench: 'workbench.html',
        graphics: 'graphics.html',
        vehicleStudio: 'vehicle-studio.html',
        cloud: 'cloud.html',
        animatorsSupervisor: 'animators-supervisor/index.html',
        gameSupervisor: 'game-studio/index.html',
        digitalProductionSupervisor: 'film-studio/digital-production.html',
        conceptDesignerSupervisor: 'film-studio/concept-designer.html',
      },
    },
  },
  assetsInclude: ['**/*.glb', '**/*.gltf', '**/*.hdr'],
});
