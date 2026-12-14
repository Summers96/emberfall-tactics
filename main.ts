// Bundle builder: copies game/ and screenshots/ beside this file into
// $MAKEFUN_OUTPUT_DIR (default /output) and writes dossier.json via the
// vendored buildDossier. Node 22+, standard library only, deterministic:
// files are copied in sorted order and no timestamps are embedded.
//
// Note: buildDossier requires 3-4 screenshot images in screenshots/. If
// that directory is still empty the copy step succeeds and the dossier
// step fails with a clear message — render the ?shot= scenes first.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });

for (const name of ['game', 'screenshots']) {
  const src = join(here, name);
  if (!existsSync(src)) {
    console.error(`main.ts: missing ${name}/ beside main.ts`);
    process.exit(1);
  }
  cpSync(src, join(outDir, name), { recursive: true, force: true });
  console.log(`copied ${name}/ -> ${join(outDir, name)}`);
}

try {
  const dossier = buildDossier(here, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`wrote dossier.json (${dossier.length} bytes) -> ${join(outDir, 'dossier.json')}`);
} catch (err) {
  console.error(`main.ts: dossier build failed: ${err instanceof Error ? err.message : String(err)}`);
  console.error('game/ and screenshots/ were still copied. ' +
    'If screenshots/ is empty, render the ?shot=cover|move|combat|victory scenes into it and re-run.');
  process.exit(1);
}
