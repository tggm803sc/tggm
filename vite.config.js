import { defineConfig } from 'vite';

const previewHost = process.env.TGG_PREVIEW_HOST;

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: previewHost ? [previewHost] : undefined,
    proxy: {
      '/builder-api': { target: 'http://127.0.0.1:8788', changeOrigin: true },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: previewHost ? [previewHost] : undefined,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      input: {
        main: 'index.html',
        world: 'world.html',
        play: 'play.html',
        specialists: 'specialists.html',
        builder: 'builder.html',
        identity: 'identity.html',
        forge: 'forge.html',
        engineering: 'engineering.html',
        projectforge: 'projectforge.html',
      },
    },
  },
  assetsInclude: ['**/*.glb', '**/*.gltf', '**/*.hdr'],
});
