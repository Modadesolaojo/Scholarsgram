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
const SITE = (process.env.SITE_URL || 'https://scholarsgram.vercel.app').replace(/\/+$/, '');
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugOf = it => (String(it.title).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'opportunity') + '-' + String(it.id).slice(0, 8);
const dateOf = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
const KIND = { scholarship: 'Scholarship', admission: 'Admission', job: 'Job', grant: 'Grant or fellowship', general: 'Opportunity' };
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
const CSS = 'body{font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;margin:0;background:#F8F7F4;color:#15161C}main{max-width:720px;margin:0 auto;padding:24px 16px 56px}a{color:#3358FF}h1{font-size:1.7rem;line-height:1.2;margin:.2em 0 .4em}.meta{color:#5F6270;margin:0 0 1em}.card{background:#fff;border:1px solid #E7E5E0;border-radius:14px;padding:16px;margin:12px 0}.btn{display:inline-block;background:#3358FF;color:#fff;text-decoration:none;padding:10px 16px;border-radius:10px;font-weight:600;margin:6px 8px 0 0}.btn.alt{background:#fff;color:#3358FF;border:1px solid #3358FF}nav{font-size:.9rem;margin-bottom:12px}@media(prefers-color-scheme:dark){body{background:#0E0F14;color:#EDEEF3}.card{background:#16171E;border-color:#272A35}.meta{color:#A2A5B4}a{color:#8CA2FF}.btn.alt{background:transparent;color:#8CA2FF;border-color:#8CA2FF}}';
const shell = (title, desc, urlPath, body) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE}${urlPath}">
<meta property="og:type" content="website"><meta property="og:site_name" content="ScholarsGram"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${urlPath}"><meta property="og:image" content="${SITE}/images/scholarsgram-og.png">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${SITE}/images/scholarsgram-og.png">
<style>${CSS}</style></head><body><main>${body}</main></body></html>
`;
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
    const slug = slugOf(it), p = '/opportunities/' + slug + '/', kind = it.type === 'event' ? 'Event' : (KIND[it.oppType] || 'Opportunity');
    const when = it.type === 'event' && it.eventAt ? 'Happens ' + dateOf(it.eventAt) : it.deadline ? 'Deadline: ' + dateOf(it.deadline) : 'No closing date listed';
    const desc = (it.description || (kind + ' by ' + it.org)).replace(/\s+/g, ' ').replace(/^(.{0,155})(?:\s.*)?$/, (m, g) => g.length < m.length ? g.replace(/[,;:.\-\s]+$/, '') + '…' : m);
    const src = safeUrl(it.sourceUrl), reg = safeUrl(it.regUrl);
    write('opportunities/' + slug + '/index.html', shell(it.title + ' | ScholarsGram', desc, p, `<nav><a href="/opportunities/">All opportunities</a></nav>
<h1>${esc(it.title)}</h1><p class="meta">${esc(kind)}${it.org ? ' · ' + esc(it.org) : ''}${it.location ? ' · ' + esc(it.location) : ''} · ${esc(when)}</p>
<div class="card">${esc(it.description || '').split(/\n{2,}/).map(t => '<p>' + esc(t) + '</p>').join('')}</div>
<p>${reg ? `<a class="btn" href="${esc(reg)}" rel="nofollow noopener" target="_blank">${it.type === 'event' ? 'Register' : 'Apply'}</a>` : ''}${src ? `<a class="btn alt" href="${esc(src)}" rel="nofollow noopener" target="_blank">Official source</a>` : ''}<a class="btn alt" href="/#/hub/item/${esc(it.id)}">Open in ScholarsGram</a></p>
<p class="meta">Check the official source before you apply. Deadlines can change. Reviewed by the ScholarsGram team before publishing.</p>`));
    urls.push({ loc: SITE + p });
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
