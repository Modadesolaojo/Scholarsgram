/* Shared by the build (static pages) and api/opportunity.js (pages for items published after the last deploy). */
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

const itemPage = it => {
  const slug = slugOf(it), p = '/opportunities/' + slug + '/', kind = it.type === 'event' ? 'Event' : (KIND[it.oppType] || 'Opportunity');
  const closed = it.deadline && it.deadline < Date.now();
  const when = it.type === 'event' && it.eventAt ? 'Happens ' + dateOf(it.eventAt) : it.deadline ? (closed ? 'Closed ' : 'Deadline: ') + dateOf(it.deadline) : 'No closing date listed';
  const desc = (it.description || (kind + ' by ' + it.org)).replace(/\s+/g, ' ').replace(/^(.{0,155})(?:\s.*)?$/, (m, g) => g.length < m.length ? g.replace(/[,;:.\-\s]+$/, '') + '…' : m);
  const src = safeUrl(it.sourceUrl), reg = safeUrl(it.regUrl);
  return { slug, path: p, html: shell(it.title + ' | ScholarsGram', desc, p, `<nav><a href="/opportunities/">All opportunities</a></nav>
<h1>${esc(it.title)}</h1><p class="meta">${esc(kind)}${it.org ? ' · ' + esc(it.org) : ''}${it.location ? ' · ' + esc(it.location) : ''} · ${esc(when)}</p>
<div class="card">${esc(it.description || '').split(/\n{2,}/).map(t => '<p>' + esc(t) + '</p>').join('')}</div>
<p>${reg ? `<a class="btn" href="${esc(reg)}" rel="nofollow noopener" target="_blank">${it.type === 'event' ? 'Register' : 'Apply'}</a>` : ''}${src ? `<a class="btn alt" href="${esc(src)}" rel="nofollow noopener" target="_blank">Official source</a>` : ''}<a class="btn alt" href="/#/hub/item/${esc(it.id)}">Open in ScholarsGram</a></p>
<p class="meta">Check the official source before you apply. Deadlines can change. Reviewed by the ScholarsGram team before publishing.</p>`) };
};
module.exports = { SITE, esc, slugOf, dateOf, KIND, safeUrl, shell, itemPage };
