// Copy the approved frontend unchanged into a deployment allowlist.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist', 'site');
// No recursive delete: overwrite only known assets.
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(root, 'index.html'), path.join(out, 'index.html'));
for (const dir of ['css', 'js', 'brand/mascot']) {
  fs.mkdirSync(path.join(out, dir), { recursive: true });
  for (const name of fs.readdirSync(path.join(root, dir))) {
    if (dir === 'brand/mascot' && !['mascot.svg', 'mascot.webp'].includes(name)) continue;
    const src = path.join(root, dir, name);
    if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(out, dir, name));
  }
}
console.log('Static frontend copied to dist/site; archives, tests, docs and database drafts are excluded.');
