/* =====================================================================
   ScholarsGram v6 · mascot.js — "Scholar", the ghost who hugs a book.
   Inline SVG so the app has no image dependency. Swap in a final render by
   setting CONFIG.mascot.src (e.g. 'brand/mascot/mascot.webp').
   Uses: splash on load, section loaders ("reading" dots), empty states,
   landing wave. All motion is CSS and stops with prefers-reduced-motion.
   ===================================================================== */

CONFIG.mascot = { src: '' };          // '' = built-in SVG
let mscN = 0;

/* mood: calm | happy (closed happy eyes) | wave (one arm up) | read (eyes down) */
function mascotSVG({ size = 96, mood = 'calm', cls = '' } = {}) {
  if (CONFIG.mascot.src) return `<span class="msc ${cls} m-${mood}" style="--ms:${size}px"><img src="${esc(CONFIG.mascot.src)}" alt="" width="${size}" height="${size}"></span>`;
  const n = ++mscN, g = k => `msc${n}${k}`;
  const cel = mood === 'celebrate', oops = mood === 'oops';
  const star = (x, y, r) => `<path d="M${x} ${y - r}c${r * .22} ${r * .62} ${r * .38} ${r * .78} ${r} ${r}c${-r * .62} ${r * .22} ${-r * .78} ${r * .38} ${-r} ${r}c${-r * .22} ${-r * .62} ${-r * .38} ${-r * .78} ${-r} ${-r}c${r * .62} ${-r * .22} ${r * .78} ${-r * .38} ${r} ${-r}z" fill="#FFC93D" stroke="#B86F05" stroke-width=".6"/>`;
  const eyes = cel ? `<g class="msc-stareyes"><ellipse cx="47" cy="52" rx="7" ry="8.4" fill="#141A45"/><ellipse cx="73" cy="52" rx="7" ry="8.4" fill="#141A45"/>${star(47, 52, 5.6)}${star(73, 52, 5.6)}</g>`
    : mood === 'happy' || mood === 'wave'
    ? `<path d="M42 53q6-7 12 0M66 53q6-7 12 0" fill="none" stroke="#141A45" stroke-width="3.4" stroke-linecap="round"/>`
    : (() => { const y = mood === 'read' ? 55 : 51, eye = x => `<ellipse cx="${x}" cy="${y}" rx="6.4" ry="8.2" fill="#141A45"/><ellipse cx="${x}" cy="${y + 2.6}" rx="4.6" ry="4.4" fill="#2F55E8" opacity=".85"/><ellipse cx="${x}" cy="${y + 2.8}" rx="2.6" ry="2.6" fill="#0E1238"/><circle cx="${x + 2.2}" cy="${y - 3}" r="2.5" fill="#fff"/><circle cx="${x - 2.2}" cy="${y + 4.2}" r="1.1" fill="#fff" opacity=".8"/>`;
       return `<g class="msc-eyes">${eye(47)}${eye(73)}</g>`; })();
  const brows = oops ? `<path d="M42 44.5q5-1 10-5.5M68 39q5 4.5 10 5.5" fill="none" stroke="#141A45" stroke-width="2.2" stroke-linecap="round"/>`
    : mood === 'read' ? `<path d="M42 42.5q5-3 10 .5M68 43q5-3.5 10-.5" fill="none" stroke="#141A45" stroke-width="2.2" stroke-linecap="round"/>`
    : `<path d="M43 41q5-3 9-1M68 40q4-2 9 1" fill="none" stroke="#141A45" stroke-width="2" stroke-linecap="round" opacity=".75"/>`;
  return `<span class="msc ${cls} m-${mood}" style="--ms:${size}px" aria-hidden="true"><svg viewBox="0 0 120 124" width="${size}" height="${size}">
    <defs>
      <linearGradient id="${g('b')}" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#6E8BFF"/><stop offset=".45" stop-color="#3D5BFF"/><stop offset=".8" stop-color="#6A4BFF"/><stop offset="1" stop-color="#9A6BFF"/></linearGradient>
      <radialGradient id="${g('s')}" cx=".32" cy=".2" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <linearGradient id="${g('k')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD25E"/><stop offset=".6" stop-color="#F2A81D"/><stop offset="1" stop-color="#D88A0B"/></linearGradient>
      <radialGradient id="${g('glow')}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFD25E" stop-opacity=".85"/><stop offset="1" stop-color="#FFD25E" stop-opacity="0"/></radialGradient>
      <linearGradient id="${g('rim')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C9B6FF" stop-opacity=".0"/><stop offset=".78" stop-color="#C9B6FF" stop-opacity=".0"/><stop offset="1" stop-color="#E7DDFF" stop-opacity=".38"/></linearGradient>
    </defs>
    <ellipse class="msc-shadow" cx="60" cy="119" rx="34" ry="4.5" fill="#1B1F4A" opacity=".18"/>
    <g class="msc-float">
      <path class="msc-star" ${cel ? 'opacity="0"' : ''} d="M101 12c.9 5.4 3.2 7.7 8.6 8.6-5.4.9-7.7 3.2-8.6 8.6-.9-5.4-3.2-7.7-8.6-8.6 5.4-.9 7.7-3.2 8.6-8.6z" fill="url(#${g('k')})"/>
      <path d="M60 8C34 8 20 29 20 55c0 16-1 29-6 41-3 7-1 12 6 10 6-2 10 4 17 5 7 1 10-5 15-5s8 7 15 6 9-7 15-6 10 6 17 2 7-8 5-13c-4-11-4-24-4-40C100 29 86 8 60 8z" fill="url(#${g('b')})"/>
      <path d="M60 8C34 8 20 29 20 55c0 16-1 29-6 41-3 7-1 12 6 10 6-2 10 4 17 5 7 1 10-5 15-5s8 7 15 6 9-7 15-6 10 6 17 2 7-8 5-13c-4-11-4-24-4-40C100 29 86 8 60 8z" fill="url(#${g('rim')})"/>
      <ellipse cx="46" cy="30" rx="20" ry="15" fill="url(#${g('s')})"/>
      <ellipse cx="40" cy="22" rx="6" ry="3.4" fill="#fff" opacity=".55" transform="rotate(-25 40 22)"/>
      ${brows}${eyes}
      <ellipse cx="37" cy="63.5" rx="6" ry="3.8" fill="#FF9DB4" opacity=".85"/><ellipse cx="83" cy="63.5" rx="6" ry="3.8" fill="#FF9DB4" opacity=".85"/>
      ${oops ? `<path d="M52 67q8-7 16 0" fill="none" stroke="#3A1030" stroke-width="3" stroke-linecap="round"/><path class="msc-tear" d="M86 55q3.4 5.2 0 8.4q-3.4-3.2 0-8.4z" fill="#9BD1FF" stroke="#5FA8E8" stroke-width=".8"/>` : cel ? `<path d="M50.5 61q9.5 15 19 0q-9.5 2-19 0z" fill="#3A1030"/><path d="M54.5 67.5q5.5 4.6 11 0q-5.5-2.6-11 0z" fill="#FF6F8E"/>` : `<path d="M52.5 62q7.5 10 15 0q-7.5 1.6-15 0z" fill="#3A1030"/><path d="M55.4 66.2q4.6 3.6 9.2 0q-4.6-2-9.2 0z" fill="#FF6F8E"/>`}
      <ellipse class="msc-glow" cx="60" cy="${cel ? 30 : 86}" rx="30" ry="20" fill="url(#${g('glow')})"/>
      <g class="msc-book" transform="${cel ? 'translate(0 -62) rotate(8 60 86)' : 'rotate(-8 60 86)'}">
        <rect x="40" y="71" width="40" height="31" rx="3.5" fill="#B9740A"/>
        <rect x="40.5" y="70" width="38" height="4" rx="1.5" fill="#FFF4DC"/>
        <rect x="42" y="72" width="38" height="30" rx="3.5" fill="url(#${g('k')})"/>
        <rect x="42" y="72" width="4.5" height="30" rx="2" fill="#E59612" opacity=".8"/>
        <text x="58" y="94" text-anchor="middle" font-family="Inter,Segoe UI,Arial,sans-serif" font-weight="900" font-size="17" fill="#B86F05" opacity=".85">S</text>
        <path d="M70 78.5c.5 2.6 1.5 3.6 4.1 4.1-2.6.5-3.6 1.5-4.1 4.1-.5-2.6-1.5-3.6-4.1-4.1 2.6-.5 3.6-1.5 4.1-4.1z" fill="#B86F05" opacity=".8"/>
        <path d="M48 75h28" stroke="#fff" stroke-opacity=".45" stroke-width="1.3" stroke-linecap="round"/>
      </g>
      ${cel ? `<ellipse class="msc-arm l" cx="38" cy="36" rx="7.5" ry="11" fill="url(#${g('b')})" transform="rotate(-20 38 36)"/><ellipse class="msc-arm r" cx="83" cy="34" rx="7.5" ry="11" fill="url(#${g('b')})" transform="rotate(20 83 34)"/>
        <g class="msc-confetti">${star(18, 22, 4)}${star(104, 52, 3.5)}<rect x="12" y="50" width="6" height="3" rx="1" fill="#7C4DFF" transform="rotate(30 15 51)"/><rect x="98" y="16" width="6" height="3" rx="1" fill="#0FA97A" transform="rotate(-25 101 17)"/><rect x="104" y="80" width="6" height="3" rx="1" fill="#F26A2E" transform="rotate(40 107 81)"/></g>` : `<ellipse class="msc-arm l" cx="40" cy="88" rx="10" ry="8.5" fill="url(#${g('b')})" transform="rotate(-25 40 87)"/>`}
      ${cel ? '' : mood === 'wave' ? `<g class="msc-wave"><ellipse cx="96" cy="58" rx="7.5" ry="10.5" fill="url(#${g('b')})" transform="rotate(25 96 58)"/><path d="M106 40l4-5M109 48l6-1M101 37l1-6" stroke="#F2A81D" stroke-width="2.4" stroke-linecap="round"/></g>`
        : `<ellipse class="msc-arm r" cx="81" cy="86" rx="10" ry="8.5" fill="url(#${g('b')})" transform="rotate(25 80 85)"/>`}
      ${cel ? '' : `<ellipse cx="37" cy="84" rx="3" ry="1.6" fill="#fff" opacity=".45" transform="rotate(-25 37 84)"/>`}
    </g></svg></span>`;
}
const loaderHTML = (text = 'Reading…', size = 48, mood = 'read') => `<div class="msc-loader" role="status" aria-live="polite">${mascotSVG({ size, mood, cls: 'is-reading' })}<span class="msc-dots"><i></i><i></i><i></i></span><span class="sr">${esc(text)}</span><span class="msc-ltext">${esc(text)}</span></div>`;

/* page-sized waiting and failure states. The text stays for screen readers (loaderHTML puts it in .sr) */
const pageLoader = (text = 'Loading…') => `<div class="card msc-page">${loaderHTML(text, 64)}</div>`;
const errorBox = (message, action = 'retry-load', label = 'Try again') => `<div class="card msc-page msc-err" role="alert">${mascotSVG({ size: 72, mood: 'oops', cls: 'is-oops' })}
  <p>${esc(message)}</p><button type="button" class="btn btn-primary btn-sm" data-action="${action}">${I.refresh}${esc(label)}</button></div>`;
Object.assign(ACTIONS, {
  'retry-cohorts': () => { if (!CONFIG.demo) { cohortCloud.st.failed = false; cohortCloud.st.at = 0; cohortCloud.load(true); } render(); },
  'retry-dm': () => { if (!CONFIG.demo) { dmCloud.failed = false; cohortCloud.st.failed = false; cohortCloud.st.at = 0; cohortCloud.load(true); dmCloud.refresh(); } render(); },
  'retry-hub': () => { if (!CONFIG.demo) { hubCloud.items.failed = false; hubCloud.loadItems(true); } render(); }
});

/* splash: markup is inline in index.html so it paints before scripts run */
function finishSplash() {
  const el = document.getElementById('splash'); if (!el) return;
  const t = performance.now(), seen = !!(S && S.splashSeen);
  const remove = () => { el.classList.add('out'); setTimeout(() => el.remove(), reduceMotion ? 0 : 450); };
  if (S) { S.splashSeen = true; persist(); }
  if (seen && t < 150) { el.remove(); return; }                 // fast repeat load: skip
  const min = reduceMotion ? 0 : 400, wait = Math.max(0, min - t);
  if (!el.querySelector('.msc')) el.querySelector('.splash-msc').innerHTML = mascotSVG({ size: 120, mood: 'calm', cls: 'splash' });
  setTimeout(remove, wait + (seen ? 0 : 500));
}

/* paint the splash mascot as soon as this script loads */
(() => { const sp = document.querySelector('#splash .splash-msc'); if (sp) sp.innerHTML = mascotSVG({ size: 120, mood: 'calm', cls: 'splash' }); })();

/* v6.1: the mascot is the app mark. logoMark() replaces the old "S" tile everywhere. */
const logoMark = (size = 34) => `<span class="logo msc-logo" aria-hidden="true">${mascotSVG({ size, mood: 'calm', cls: 'logo-msc' })}</span>`;
(() => {
  document.querySelectorAll('.brand .logo').forEach(el => { el.outerHTML = logoMark(34); });
  /* favicon + touch icon from the same SVG (static, no animation) */
  const raw = mascotSVG({ size: 64, mood: 'calm' }).replace(/^<span[^>]*>/, '').replace(/<\/span>$/, '').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(raw);
  [['icon', 'image/svg+xml'], ['apple-touch-icon', '']].forEach(([rel, type]) => { const l = document.createElement('link'); l.rel = rel; if (type) l.type = type; l.href = url; document.head.appendChild(l); });
  /* preloaded image for canvas exports (Sankey, list images) */
  window.MASCOT_IMG = new Image(); MASCOT_IMG.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(mascotSVG({ size: 128, mood: 'calm' }).replace(/^<span[^>]*>/, '').replace(/<\/span>$/, '').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
})();
/* draw the mark on a canvas at (x, y) size s; falls back to the old tile */
function drawLogoMark(ctx, x, y, s) {
  if (window.MASCOT_IMG && MASCOT_IMG.complete && MASCOT_IMG.naturalWidth) { ctx.drawImage(MASCOT_IMG, x - s * .15, y - s * .3, s * 1.3, s * 1.3); return; }
  const lg = ctx.createLinearGradient(x, 0, x + s, s); lg.addColorStop(0, '#3358FF'); lg.addColorStop(1, '#7C4DFF');
  ctx.fillStyle = lg; roundRect(ctx, x, y, s, s, 9); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(s * .63)}px Inter, Segoe UI, Arial, sans-serif`; ctx.fillText('S', x + s * .3, y + s * .73);
}
