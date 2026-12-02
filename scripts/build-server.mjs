import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();

await build({
  entryPoints: [path.join(root, 'server/src/index.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outfile: path.join(root, 'build/server.mjs'),
  external: ['node:*'],
  sourcemap: false,
  minify: false,
  legalComments: 'none',
  logLevel: 'info',
});

// 服务端在运行时直接读取 HTML 入口，便于前端单独走静态资源分发
await mkdir(path.join(root, 'build/html'), { recursive: true });
try {
  await copyFile(path.join(root, 'build/web/index.html'), path.join(root, 'build/html/index.html'));
  console.log('[build] copied index.html to build/html/');
} catch (error) {
  console.warn('[build] index.html not found, run npm run build:web first');
}
