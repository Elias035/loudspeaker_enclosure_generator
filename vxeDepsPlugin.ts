import { readdir, readFile } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import type { Plugin } from 'vite';

/** Folder the VituixCAD enclosure files (.vxe) a project is based on live in. */
export const VXE_DIR = 'dependencies';

const isVxeName = (name: string) => name === basename(name) && /\.vxe$/i.test(name);

/**
 * Dev server only: serves the .vxe files in dependencies/ and tells the page when one changes.
 *   GET /__vxe/list           → ["a.vxe", …]
 *   GET /__vxe/file?name=a.vxe → the file's text
 *   HMR custom event 'vxe-changed' { name } on add, change or delete.
 */
export function vxeDeps(): Plugin {
  return {
    name: 'vxe-deps',
    apply: 'serve',
    configureServer(server) {
      const dir = resolve(server.config.root, VXE_DIR);
      if (!existsSync(dir)) mkdirSync(dir);

      server.middlewares.use('/__vxe', async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://x');
        const send = (code: number, body: string, type = 'text/plain; charset=utf-8') => {
          res.statusCode = code;
          res.setHeader('Content-Type', type);
          res.setHeader('Cache-Control', 'no-store');
          res.end(body);
        };
        try {
          if (url.pathname === '/list') {
            const names = (await readdir(dir)).filter(isVxeName).sort((a, b) => a.localeCompare(b));
            return send(200, JSON.stringify(names), 'application/json');
          }
          if (url.pathname === '/file') {
            const name = url.searchParams.get('name') ?? '';
            if (!isVxeName(name)) return send(400, `not a .vxe file name: ${name}`);
            const path = resolve(dir, name);
            if (!existsSync(path)) return send(404, `${VXE_DIR}/${name} not found`);
            return send(200, await readFile(path, 'utf-8'));
          }
          send(404, 'not found');
        } catch (e) {
          send(500, (e as Error).message);
        }
      });

      server.watcher.add(dir);
      const notify = (path: string) => {
        if (resolve(path, '..') !== dir || !isVxeName(basename(path))) return;
        server.ws.send({ type: 'custom', event: 'vxe-changed', data: { name: basename(path) } });
      };
      server.watcher.on('add', notify);
      server.watcher.on('change', notify);
      server.watcher.on('unlink', notify);
    },
  };
}
