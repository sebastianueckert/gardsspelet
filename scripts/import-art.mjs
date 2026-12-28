// Copies finished artwork into the game: node scripts/import-art.mjs <folder with png and json files>
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const from = process.argv[2];
if (!from) throw new Error('Give the folder with the artwork');
mkdirSync('public/art', { recursive: true });
for (const f of readdirSync(from)) {
  if (f.startsWith('app-icon')) copyFileSync(join(from, f), join('public', f));
  else if (/\.(png|json)$/.test(f)) copyFileSync(join(from, f), join('public/art', f));
}
const all = readdirSync('public/art').filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)).sort();
const isSheet = (n) => existsSync(`public/art/${n}.json`);
writeFileSync('public/art/manifest.json', JSON.stringify({ sheets: all.filter(isSheet), pictures: all.filter((n) => !isSheet(n)) }, null, 2) + '\n');
console.log(`${all.length} pictures`);
