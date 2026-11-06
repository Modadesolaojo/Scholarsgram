// Copy the approved frontend unchanged into a deployment allowlist.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist', 'site');
// No recursive delete: overwrite only known assets.
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(root, 'index.html'), path.join(out, 'index.html'));
for (const dir of ['css', 'js', 'vendor', 'brand/mascot']) {
  fs.mkdirSync(path.join(out, dir), { recursive: true });
  for (const name of fs.readdirSync(path.join(root, dir))) {
    if (dir === 'brand/mascot' && !['mascot.svg', 'mascot.webp'].includes(name)) continue;
    const src = path.join(root, dir, name);
    if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(out, dir, name));
  }
}
// Only these two public build inputs are read. Missing input disables Auth.
const authUrl = process.env.SUPABASE_URL || '';
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || '';
let config = {};
try {
  const parsed = new URL(authUrl);
  if ((parsed.protocol === 'https:' || (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)))
      && !parsed.username && !parsed.password && !parsed.search && !parsed.hash
      && publishableKey.startsWith('sb_publishable_')) config = { url: authUrl, publishableKey };
} catch {}
fs.writeFileSync(path.join(out, 'config.js'), 'window.SCHOLARSGRAM_CONFIG = ' + JSON.stringify(config).replace(/</g, '\\u003c') + ';\n');
console.log('Static frontend copied to dist/site; archives, tests, docs and database drafts are excluded.');
