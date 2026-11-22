/* Page for one opportunity or event, rendered on request. The build already writes pages for items that existed at
   deploy time; this serves everything published since, so a shared link never lands on an error and its preview
   (title, description, picture) is right straight away. Vercel only calls it when no built page exists. */
const { itemPage, shell, esc } = require('../tools/seo_pages.cjs');

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || '').replace(/\/+$/, '');
  const id8 = slug.slice(-8).toLowerCase();
  const url = process.env.SUPABASE_URL || '', key = process.env.SUPABASE_PUBLISHABLE_KEY || '';
  let item = null;
  if (/^[0-9a-f]{8}$/.test(id8) && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && key.startsWith('sb_publishable_')) {
    try {
      const r = await fetch(url + '/rest/v1/rpc/hub_list', { method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_limit: 200 }) });
      const list = r.ok ? await r.json() : [];
      item = (Array.isArray(list) ? list : []).find(x => (x.type === 'opportunity' || x.type === 'event') && String(x.id).toLowerCase().startsWith(id8)) || null;
    } catch { item = null; }
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!item) {
    res.statusCode = 404;
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.end(shell('Opportunity not found | ScholarsGram', 'This opportunity is not available any more.', '/opportunities/',
      '<nav><a href="/">ScholarsGram</a></nav><h1>This opportunity is not available</h1><p class="meta">It may have closed or been removed.</p><p><a class="btn" href="/opportunities/">See current opportunities</a></p>'));
  }
  res.statusCode = 200;
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.end(itemPage(item).html);
};
