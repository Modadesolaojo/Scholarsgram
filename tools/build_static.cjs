// Copy the approved frontend unchanged into a deployment allowlist.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist', 'site');
// No recursive delete: overwrite only known assets.
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(root, 'index.html'), path.join(out, 'index.html'));
for (const dir of ['css', 'js', 'vendor', 'brand/mascot', 'images']) {
  fs.mkdirSync(path.join(out, dir), { recursive: true });
  for (const name of fs.readdirSync(path.join(root, dir))) {
    if (dir === 'brand/mascot' && !['mascot.svg', 'mascot.webp'].includes(name)) continue;
    if (dir === 'images' && !['scholarsgram-mascot-email.jpg', 'scholarsgram-og.png'].includes(name)) continue;
    const src = path.join(root, dir, name);
    if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(out, dir, name));
  }
}
// Search Console ownership files (google<hex>.html) are copied to the site root exactly as they are.
for (const name of fs.readdirSync(root)) if (/^google[0-9a-f]{16}\.html$/.test(name)) fs.copyFileSync(path.join(root, name), path.join(out, name));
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
const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
const assets = ['/index.html', '/brand/mascot/mascot.svg', '/brand/mascot/mascot.webp',
  ...Array.from(html.matchAll(/(?:src|href)="((?:config\.js|(?:js|vendor|css)\/[^"]+))"/g), match => '/' + match[1])]
  .filter(file => fs.existsSync(path.join(out, file.slice(1))));
const worker = fs.readFileSync(path.join(root, 'tools', 'offline-worker.js'), 'utf8');
const version = createHash('sha256').update(worker);
for (const file of assets) version.update(file).update(fs.readFileSync(path.join(out, file.slice(1))));
fs.writeFileSync(path.join(out, 'sw.js'),
  'const SHELL_VERSION = ' + JSON.stringify(version.digest('hex')) + ';\n' +
  'const SHELL_ASSETS = ' + JSON.stringify(assets) + ';\n' + worker);
console.log('Static frontend copied to dist/site; archives, tests, docs and database drafts are excluded.');

// ---- Search visibility: robots.txt, sitemap.xml and a plain HTML page for each open opportunity or event ----
// Published Hub items are public, so they are read with the same publishable key the app uses. If the read fails the
// build still succeeds and the sitemap lists only the home page and the opportunities index.
const { SITE, esc, slugOf, dateOf, KIND, safeUrl, shell, itemPage } = require('./seo_pages.cjs');
(async () => {
  let items = [];
  const key = config.publishableKey;
  if (key) {
    try {
      const res = await fetch(config.url + '/rest/v1/rpc/hub_list', { method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_limit: 200 }) });
      const data = res.ok ? await res.json() : [];
      items = (Array.isArray(data) ? data : []).filter(it => (it.type === 'opportunity' || it.type === 'event') && it.id && it.title && (!it.deadline || it.deadline > Date.now()) && (it.type !== 'event' || !it.eventAt || it.eventAt > Date.now()));
    } catch (e) { console.warn('SEO pages: could not read the Hub (' + e.message + '). Building without opportunity pages.'); }
  }
  const urls = [{ loc: SITE + '/' }];
  const write = (rel, text) => { const f = path.join(out, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  for (const it of items) {
    const pg = itemPage(it);
    write('opportunities/' + pg.slug + '/index.html', pg.html);
    urls.push({ loc: SITE + pg.path });
  }
  write('opportunities/index.html', shell('Current scholarships, jobs and opportunities | ScholarsGram', 'Reviewed scholarships, admissions, jobs and grants with deadlines, listed by ScholarsGram.', '/opportunities/',
    `<nav><a href="/">ScholarsGram</a></nav><h1>Current opportunities</h1><p class="meta">Reviewed before publishing. Closing soonest first.</p>` +
    (items.length ? items.map(it => `<div class="card"><a href="/opportunities/${slugOf(it)}/"><b>${esc(it.title)}</b></a><div class="meta">${esc(it.type === 'event' ? 'Event' : KIND[it.oppType] || 'Opportunity')}${it.org ? ' · ' + esc(it.org) : ''}${it.deadline ? ' · closes ' + esc(dateOf(it.deadline)) : ''}</div></div>`).join('') : '<div class="card">New opportunities are added often. <a href="/#/hub">Open the Hub</a> to see what is live.</div>') +
    `<p><a class="btn" href="/#/hub">Open the Hub in ScholarsGram</a></p>`));
  urls.splice(1, 0, { loc: SITE + '/opportunities/' });
  write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.map(u => '<url><loc>' + esc(u.loc) + '</loc></url>').join('\n') + '\n</urlset>\n');
  write('robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + SITE + '/sitemap.xml\n');
  console.log('SEO: robots.txt, sitemap.xml and ' + items.length + ' opportunity page' + (items.length === 1 ? '' : 's') + ' written.');
})();
