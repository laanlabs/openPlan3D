import { closeSync, createReadStream, fstatSync, openSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Explicit opt-in, loopback-only development asset. Never emitted into builds. */
export function renderLabAsset(): Plugin {
  return {
    name: 'local-render-lab-asset',
    apply: 'serve',
    configureServer(server) {
      const file = process.env.OPENPLAN3D_RENDER_LAB_ASSET;
      server.middlewares.use('/__render-lab/scene.glb', (req, res, next) => {
        if (!file) return next();
        const address = req.socket.remoteAddress;
        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address ?? '')) {
          res.statusCode = 403; res.end(); return;
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; res.end(); return; }
        let fd: number | undefined;
        try {
          // One open file for the size and the bytes, so the file cannot be swapped in between.
          fd = openSync(file, 'r');
          const size = fstatSync(fd).size;
          if (size > 128 * 1024 * 1024) throw new Error('Asset too large');
          res.setHeader('Content-Type', 'model/gltf-binary');
          res.setHeader('Content-Length', size);
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
          if (req.method === 'HEAD' || size === 0) { closeSync(fd); fd = undefined; res.end(); return; }
          // The stream owns the descriptor from here and closes it when it ends or fails.
          // `end` holds a file that grew meanwhile to the length already announced.
          const stream = createReadStream('', { fd, start: 0, end: size - 1 });
          fd = undefined;
          stream.on('error', () => res.destroy()).pipe(res);
        } catch {
          if (fd !== undefined) try { closeSync(fd); } catch { /* already closed */ }
          res.statusCode = 404; res.end();
        }
      });
    }
  };
}
