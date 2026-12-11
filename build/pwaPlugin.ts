// ビルドのたびに、版ごとの印（BUILD_ID）を決め、dist/sw.js と dist/version.json を書き出す
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function pwaPlugin(opts: { buildId: string; version: string }): Plugin {
  return {
    name: 'mnt-pwa',
    apply: 'build',
    generateBundle(_o, bundle) {
      const pub = join(process.cwd(), 'public');
      const publicFiles = walk(pub)
        .map((p) => relative(pub, p).split('\\').join('/'))
        .filter((p) => p !== '_headers');
      const assets = ['./', './index.html', ...Object.keys(bundle).map((f) => `./${f}`), ...publicFiles.map((f) => `./${f}`)];
      const sw = readFileSync(join(process.cwd(), 'build/sw-template.js'), 'utf8')
        .replace('__BUILD__', opts.buildId)
        .replace('__ASSETS__', JSON.stringify([...new Set(assets)], null, 2));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: opts.version, build: opts.buildId }) + '\n' });
    },
  };
}
