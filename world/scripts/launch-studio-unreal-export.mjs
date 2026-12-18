import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// A browser-authorized save into public/models/unreal must not hot-reload the
// game and discard the current scene. Keep this setting local to export mode.
const server = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  server: {
    host: '127.0.0.1',
    port: 4174,
    strictPort: true,
    hmr: false,
    open: '/world.html?unrealExport=1',
  },
});
try {
  await server.listen();
  server.printUrls();
} catch (error) {
  await server.close();
  throw error;
}
