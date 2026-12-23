/* =====================================================================
   ScholarsGram v6 · core.js
   Utilities, icons, config, state, shell, modal/toast primitives.
   All js/*.js files are classic scripts sharing one global scope,
   loaded in order: core → tracker → pipeline → analytics → documents →
   hub → cohorts → account → admin → app.
   ===================================================================== */
'use strict';

/* ---------- utilities ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
const now = () => Date.now();
const MIN = 6e4, H = 36e5, D = 864e5;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const kfmt = n => Math.abs(n) >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
const cnt = n => n > 0 && n < 5 ? '<5' : kfmt(n);          // small-group privacy rule
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const ago = ts => {
  const s = Math.max(1, Math.floor((now() - ts) / 1000));
  if (s < 60) return 'now';
  const m = Math.floor(s / 60); if (m < 60) return m + 'm';
  const h = Math.floor(m / 60); if (h < 24) return h + 'h';
  const d = Math.floor(h / 24); if (d < 7) return d + 'd';
  return fmtDate(ts);
};
const fmtDate = ts => {
  if (!ts) return '';
  const d = new Date(ts), y = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) });
};
const fmtDateTime = ts => ts ? new Date(ts).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayLabel = t => {
  const n = new Date(), start = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  if (t >= start) return 'Today';
  if (t >= start - D) return 'Yesterday';
  return new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};
const pad2 = n => String(n).padStart(2, '0');
const toDateInput = ts => { if (!ts) return ''; const d = new Date(ts); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const fromDateInput = v => v ? new Date(v + 'T23:59:00').getTime() : null;
const toDTInput = ts => { if (!ts) return ''; const d = new Date(ts); return `${toDateInput(ts)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const fromDTInput = v => v ? new Date(v).getTime() : null;
const daysUntil = ts => Math.ceil((ts - now()) / D);
const dueText = ts => {
  if (!ts) return 'No deadline';
  const d = daysUntil(ts);
  if (d < 0) return `${-d} day${d === -1 ? '' : 's'} overdue`;
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  if (d <= 30) return `${d} days left`;
  return fmtDate(ts);
};
const dueClass = ts => !ts ? '' : daysUntil(ts) < 0 ? 'over' : daysUntil(ts) <= 7 ? 'soon' : '';
const isUrl = v => { try { const u = new URL(v); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; } };
const fmt = (t, hl) => {
  let h = esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\n/g, '<br>');
  if (hl) h = h.replace(new RegExp('(' + hl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![^<]*>)', 'gi'), '<mark>$1</mark>');
  return h;
};
const bytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const download = (name, text, mime = 'text/plain') => {
  const url = URL.createObjectURL(text instanceof Blob ? text : new Blob([text], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
};
const finePointer = matchMedia('(pointer: fine)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- config (Codex: wire to env / feature flags) ---------- */
// Demo requires an explicit opt-in on loopback; deployment hosts always fail closed.
const DEMO_ENABLED = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  && new URLSearchParams(location.search).get('demo') === '1';
const CONFIG = {
  features: { cohorts: true, dms: true, stories: true },
  dm: { editWindowMin: 15, maxLen: 4000, requestMessages: 1 },
  docs: { maxBytes: 15 * 1024 * 1024, accept: '.pdf,.doc,.docx,.txt,.png,.jpg,.jpeg' },
  demo: DEMO_ENABLED     // production-safe without runtime or build configuration
};
Object.defineProperty(CONFIG, 'demo', { value: DEMO_ENABLED, writable: false, configurable: false });

/* ---------- pseudonyms + avatars ---------- */
const ADJ = ['Quiet', 'Bold', 'Curious', 'Midnight', 'Steady', 'Golden', 'Lucid', 'Brave', 'Gentle', 'Swift', 'Patient', 'Clever', 'Restless', 'Bright', 'Calm', 'Hidden', 'Wandering', 'Nimble', 'Stellar', 'Humble'];
const NOUN = ['Baobab', 'Harmattan', 'Kestrel', 'Ibis', 'Savanna', 'Comet', 'Owl', 'Lantern', 'Cedar', 'Atlas', 'Nebula', 'Falcon', 'Delta', 'Pangolin', 'Quill', 'Sparrow', 'Meridian', 'Kola', 'Acacia', 'Heron'];
// Fun pseudonyms use curated specials plus compatible mix-and-match templates.
// All naming families are available to everyone; no gender or location inference.
const CURATED_ALIASES = ['StarGirl', 'StarBoy', 'OgaKPI', 'NoMoreUrgent2k', 'WeGoMakeAm',
  'MushinUltra', 'CVMinister', 'JapaLoading', 'SoftLifePending', 'CEOofEOD',
  'MadamDeliverables', 'ChairmanOfExcel', 'SapaCannotWin', 'YabaToYale',
  'MushinToMars', 'GraceAndData', 'VisaLoading', 'OgaDeadline', 'ResumeGoblin',
  'CorporateSideQuest', 'GrantGoblin', 'BrooklynOrbit', 'OfferLetterEra'];
// StarGirl/StarBoy are equally boosted for alpha, not tied to any user attribute.
const ALIAS_TICKETS = [...CURATED_ALIASES, ...Array(8).fill('StarGirl'), ...Array(8).fill('StarBoy')];
const ALIAS_PARTS = {
  naijaPlaces: ['Oshodi', 'Yaba', 'Mushin', 'Lekki', 'Agege', 'Surulere', 'Ibadan', 'Ilorin', 'Kano', 'Enugu', 'Abuja', 'Ikeja'],
  usPlaces: ['Brooklyn', 'Queens', 'Austin', 'Boston', 'Chicago', 'Atlanta', 'Seattle', 'Harlem'],
  destinations: ['Oxford', 'Yale', 'MIT', 'Stanford', 'Mars', 'London', 'Harvard', 'Berkeley'],
  titles: ['Oga', 'Madam', 'Chairman', 'Minister', 'Captain', 'Chief', 'Professor'],
  pursuits: ['Scholarships', 'Grants', 'Deadlines', 'Research', 'CGPA', 'Excel', 'KPI', 'Funding'],
  academic: ['CGPA', 'Thesis', 'Grant', 'Research', 'Scholarship', 'Visa', 'Campus'],
  powers: ['Guru', 'Titan', 'Wizard', 'Hunter', 'Magnet', 'Boss', 'Master'],
  corporate: ['KPI', 'Excel', 'EOD', 'Inbox', 'Meeting', 'Deadline', 'Deliverables'],
  roles: ['Warrior', 'Wizard', 'Ninja', 'Master', 'Boss', 'Champion'],
  hustle: ['Sapa', 'Japa', 'Visa', 'Funding', 'Offer', 'SoftLife'],
  endings: ['Loading', 'Pending', 'CannotWin', 'Incoming', 'Unlocked', 'Era']
};
const ALIAS_PATTERNS = [
  () => pick(ALIAS_PARTS.naijaPlaces) + 'To' + pick(ALIAS_PARTS.destinations),
  () => pick(ALIAS_PARTS.usPlaces) + 'To' + pick(ALIAS_PARTS.destinations),
  () => pick(ALIAS_PARTS.titles) + 'of' + pick(ALIAS_PARTS.pursuits),
  () => pick(ALIAS_PARTS.titles) + pick(ALIAS_PARTS.pursuits),
  () => pick(ALIAS_PARTS.academic) + pick(ALIAS_PARTS.powers),
  () => pick(['5.0', '4Point', 'FirstClass']) + pick(['Scholar', 'Guru', 'Graduate']),
  () => pick(ALIAS_PARTS.corporate) + pick(ALIAS_PARTS.roles),
  () => pick(ALIAS_PARTS.hustle) + pick(ALIAS_PARTS.endings),
  () => pick(ALIAS_PARTS.naijaPlaces) + pick(['Ultra', 'Prime', 'Oracle', 'Nomad']),
  () => pick(ALIAS_PARTS.usPlaces) + pick(['Orbit', 'SideQuest', 'Prime', 'Dreamer'])
];
// A picker keeps only ephemeral history. No roll count or displayed alias is persisted.
const newAliasSession = () => ({ rolls: 0, seen: new Set() });
const aliasSessionChance = session => session.rolls < 4 ? .09 : session.rolls < 8 ? .04 : .01;
const genAlias = (session = null) => {
  // StarGirl and StarBoy are favoured early, then fade as someone explores.
  // Other curated specials remain in the ordinary pool at all stages.
  for (let i = 0; i < 80; i++) {
    const n = Math.random();
    let name;
    if (n < (session ? aliasSessionChance(session) : .09)) {
      name = pick(['StarGirl', 'StarBoy']);
    } else if (n < .27) {
      name = pick(CURATED_ALIASES.filter(x => x !== 'StarGirl' && x !== 'StarBoy'));
    } else if (n < .95) {
      name = pick(ALIAS_PATTERNS)();
    } else {
      name = pick(ADJ) + pick(NOUN) + (10 + Math.floor(Math.random() * 90));
    }
    if (name.length < 3 || name.length > 24 || !/^[A-Za-z0-9_.]+$/.test(name)) continue;
    if (session && session.seen.has(name.toLowerCase())) continue;
    if (session && typeof aliasCheck === 'function' && !aliasCheck(name).ok) continue;
    if (session) session.seen.add(name.toLowerCase());
    return name;
  }
  // A fresh legacy combination avoids exhausting the finite curated pool.
  for (let i = 0; i < 100; i++) {
    const name = pick(ADJ) + pick(NOUN) + (10 + Math.floor(Math.random() * 90));
    if (session?.seen.has(name.toLowerCase())) continue;
    if (session && typeof aliasCheck === 'function' && !aliasCheck(name).ok) continue;
    if (session) session.seen.add(name.toLowerCase());
    return name;
  }
  return pick(ADJ) + pick(NOUN) + (10 + Math.floor(Math.random() * 90));
};
/* Tailored pseudonym ideas: a warm word plus a word from the person's own world (what they track), so the name feels like theirs.
   Never uses their real name. Each idea is checked against the same rules as a typed name. */
const ALIAS_NICHE = {
  scholarship: { a: ['Funded', 'Bursary', 'Fellow', 'Awardee', 'Merit'], b: ['Seeker', 'Dreamer', 'Chaser', 'Hunter', 'Voyager'] },
  admission: { a: ['Campus', 'Thesis', 'Lab', 'Cohort', 'Gradschool'], b: ['Bound', 'Pilgrim', 'Explorer', 'Climber', 'Scholar'] },
  job: { a: ['Offer', 'Career', 'Interview', 'Trainee', 'Hired'], b: ['Chaser', 'Climber', 'Maker', 'Rising', 'Ready'] },
  grant: { a: ['Grant', 'Research', 'Lab', 'Pilot', 'Impact'], b: ['Writer', 'Builder', 'Maker', 'Pioneer', 'Seeker'] },
  general: { a: ['Dream', 'Next', 'Brave', 'Bright', 'Open'], b: ['Chapter', 'Step', 'Door', 'Path', 'Season'] }
};
const ALIAS_WARM = ['Hopeful', 'Steady', 'Brave', 'Bright', 'Gentle', 'Patient', 'Kind', 'Sunny'];
function aliasIdeas(n = 4, session = null) {
  const cats = {}; (S.apps || []).forEach(a => { if (a.category && ALIAS_NICHE[a.category]) cats[a.category] = (cats[a.category] || 0) + 1; });
  const mine = Object.keys(cats).sort((x, y) => cats[y] - cats[x]), out = [], seen = session?.seen || new Set();
  for (let i = 0; i < 120 && out.length < n; i++) {
    const c = ALIAS_NICHE[mine.length ? mine[i % Math.min(2, mine.length)] : pick(Object.keys(ALIAS_NICHE))];
    const name = [() => pick(ALIAS_WARM) + pick(c.b), () => pick(c.a) + pick(c.b), () => pick(c.a) + pick(c.b) + (10 + Math.floor(Math.random() * 90))][i % 3]();
    const low = name.toLowerCase();
    if (name.length > 24 || seen.has(low) || out.includes(name)) continue;
    if (typeof aliasCheck === 'function' && !aliasCheck(name).ok) continue;
    out.push(name); seen.add(low);
  }
  return out;
}
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const AV = ['#3358FF', '#7C4DFF', '#F26A2E', '#0FA97A', '#E8365A', '#0B93D9', '#D99A00', '#5B5FC7', '#C2410C', '#0E7490'];
const initials = s => { const caps = String(s).match(/[A-Z]/g); if (caps && caps.length) return caps.slice(0, 2).join(''); return String(s).trim().split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || '?'; };
/* v6: profile photos. Own photo applies to own alias and own account name; others come from S.photos. */
const photoFor = name => {
  if (!S || !name) return '';
  if (S.myPhoto && (name === S.me?.alias || name === S.account?.name || name === S.account?.email)) return S.myPhoto;
  if (!CONFIG.demo && typeof avatarCloud !== 'undefined') avatarCloud.want(name);   // production: photos arrive from the server in small batches
  return (S.photos && S.photos[name]) || '';
};
const avatar = (name, cls = '', anon = false) => {
  if (anon) return `<span class="av ${cls} anon" aria-hidden="true">?</span>`;
  const ph = photoFor(name);
  return ph ? `<span class="av ${cls} ph" aria-hidden="true"><img src="${esc(ph)}" alt="" loading="lazy" decoding="async"></span>`
    : `<span class="av ${cls}" style="background:${AV[hue(name) % AV.length]}" aria-hidden="true">${esc(initials(name))}</span>`;
};

/* ---------- icons (single stroke set, no emoji) ---------- */
const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  home: svg('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  tracker: svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M7 11h4M7 15h8"/>'),
  hub: svg('<circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="m7 7 3 3M17 7l-3 3M7 17l3-3M17 17l-3-3"/>'),
  cohorts: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>'),
  compass: svg('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'),
  route: svg('<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8"/>'),
  bell: svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>'),
  bellOff: svg('<path d="M8.7 3.7A6 6 0 0 1 18 8c0 3 .5 5 1.2 6.4M18 17H3s3-2 3-9M10 21a2 2 0 0 0 4 0M3 3l18 18"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>'),
  save: svg('<path d="M6 3h12v18l-6-4-6 4z"/>'),
  cmt: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  dots: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  back: svg('<path d="M15 18 9 12l6-6"/>'),
  chev: svg('<path d="m9 18 6-6-6-6"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  flag: svg('<path d="M4 21V4h13l-2 4 2 4H4"/>'),
  eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.5 7.6A17 17 0 0 0 2.5 12S6 18 12 18c1.3 0 2.5-.3 3.6-.7"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  up: svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  cal: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>'),
  pin: svg('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  cap: svg('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6"/>'),
  bank: svg('<path d="M3 10h18L12 4zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>'),
  case: svg('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>'),
  coins: svg('<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7M15 11.3c3.3.2 6 1.4 6 2.9 0 1.7-2.7 3-6 3-1.4 0-2.6-.2-3.6-.6M3 12v5c0 1.7 2.7 3 6 3 1.2 0 2.3-.2 3.2-.5"/>'),
  star: svg('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>'),
  clip: svg('<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  award: svg('<circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/>'),
  heart: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
  hands: svg('<path d="M7 11V7a2 2 0 0 1 4 0v4M11 9V5a2 2 0 0 1 4 0v6M15 8a2 2 0 0 1 4 0v5a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.5 14a2 2 0 0 1 3-2.5L7 12"/>'),
  thumb: svg('<path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 0 1 2 2v4h5.5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.3 20H7"/>'),
  check: svg('<path d="M5 12.5 10 17 19 7"/>'),
  checks: svg('<path d="M2 12.5 6.5 17 15 7"/><path d="m11 15.5 1.5 1.5L22 7"/>'),
  checkCircle: svg('<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5-6"/>'),
  sparkle: svg('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  sprout: svg('<path d="M12 21v-9M12 12C12 8 9 5 4 5c0 4 3 7 8 7zM12 12c0-3 2.5-6 7-6 0 3.5-2.5 6-7 6"/>'),
  ghost: svg('<path d="M5 21V10a7 7 0 0 1 14 0v11l-2.5-2-2.3 2-2.2-2-2.2 2-2.3-2zM9.5 10h.01M14.5 10h.01"/>'),
  msg: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  msgPlus: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v5M9.5 10.5h5"/>'),
  live: svg('<circle cx="12" cy="12" r="2.5"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>'),
  mega: svg('<path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1zM16.5 9a4 4 0 0 1 0 6M7 14l1.5 6h2.5l-1-5.5"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  reply: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v5"/>'),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>'),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  send: svg('<path d="M21 3 10 14"/><path d="M21 3 14.5 21l-4.5-7-7-4.5z"/>'),
  block: svg('<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>'),
  shield: svg('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  alert: svg('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>'),
  inbox: svg('<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v6H3v-6z"/>'),
  list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  board: svg('<rect x="3" y="3" width="5" height="18" rx="1.5"/><rect x="10" y="3" width="5" height="12" rx="1.5"/><rect x="17" y="3" width="4" height="8" rx="1.5"/>'),
  chart: svg('<path d="M3 3v18h18"/><path d="M7 15v2M11 11v6M15 7v10M19 12v5"/>'),
  pipeline: svg('<path d="M4 6h16M4 12h10M4 18h6"/><circle cx="18" cy="12" r="2"/><circle cx="14" cy="18" r="2"/>'),
  file: svg('<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/>'),
  folder: svg('<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>'),
  upload: svg('<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>'),
  download: svg('<path d="M12 4v12M7 11l5 5 5-5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>'),
  importI: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
  sheet: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>'),
  refresh: svg('<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>'),
  cloud: svg('<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z"/>'),
  device: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  logout: svg('<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/>'),
  key: svg('<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 9.2-9.2M17 6l3 3M14 9l2 2"/>'),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  target: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  bolt: svg('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  hourglass: svg('<path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9"/>'),
  people: svg('<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20a6 6 0 0 1 12 0M12 20a6 6 0 0 1 10 0"/>'),
  archive: svg('<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>'),
  grip: svg('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>')
};
const ico = (k, px = 14) => I[k].replace('<svg', `<svg style="width:${px}px;height:${px}px"`);
/* v6: empty states show the mascot (mascot.js); the icon tile is the fallback. */
const emptyBox = (icon, html, title = '') => `<div class="card empty">${typeof mascotSVG === 'function' ? `<div class="empty-msc">${mascotSVG({ size: title ? 72 : 60, mood: 'calm' })}</div>` : `<div class="e">${I[icon]}</div>`}${title ? `<h3>${title}</h3>` : ''}${html}</div>`;

/* ---------- 3D dice (pseudonym shuffle) ---------- */
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const diceHTML = (size = 20) => `<span class="dice-scene" style="--s:${size}px" aria-hidden="true"><span class="dice">${[1, 2, 3, 4, 5, 6].map(f =>
  `<span class="face f${f}">${PIPS[f].map(p => `<i style="grid-area:${Math.ceil(p / 3)}/${(p - 1) % 3 + 1}"></i>`).join('')}</span>`).join('')}</span></span>`;
const FACE_ROT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
function rollDice(btn, { onTick, onDone, session = null }) {
  if (btn.dataset.rolling) return;
  const d = btn.querySelector('.dice'), [fx, fy] = FACE_ROT[1 + Math.floor(Math.random() * 6)];
  const nx = Math.ceil((+d.dataset.rx || 0) / 360) * 360 + 720 + fx, ny = Math.ceil((+d.dataset.ry || 0) / 360) * 360 + 1080 + fy;
  d.dataset.rx = nx; d.dataset.ry = ny;
  d.style.transform = `rotateX(${nx}deg) rotateY(${ny}deg)`;
  if (session) session.rolls++;
  const final = genAlias(session);
  if (reduceMotion) { onDone(final); return; }
  btn.dataset.rolling = '1'; btn.classList.add('rolling');
  const t0 = performance.now();
  const tick = () => {
    const el = performance.now() - t0;
    if (el < 900) { onTick(genAlias()); setTimeout(tick, 40 + el / 12); }
    else { delete btn.dataset.rolling; btn.classList.remove('rolling'); onDone(final); }
  };
  tick();
}
function rollAliasUI(btn, aliasSel, avSel, done, session = null) {
  const A = $(aliasSel), V = $(avSel);
  rollDice(btn, {
    session,
    onTick: x => { A.textContent = x; A.classList.add('scramble'); V.innerHTML = avatar(x, 'lg'); },
    onDone: f => { A.textContent = f; V.innerHTML = avatar(f, 'lg'); A.classList.remove('scramble', 'settle'); void A.offsetWidth; A.classList.add('settle'); done(f); }
  });
}

/* ---------- state ---------- */
const STORE = CONFIG.demo ? 'scholarsgram_v6_dev_demo' : 'scholarsgram_v6';
const STORE_V5 = 'scholarsgram_v5';           // v5 data is migrated once on first v6 load
let S = null;
let saveT;
let localSaveFailed = false;
// Keep unsupported legacy records on disk, but never render them as live service data.
// Tracker records, pipelines, imports and IndexedDB documents are not filtered or reset.
const SHARED_UNAVAILABLE = 'This feature is unavailable until Supabase is connected.';
const REMOTE_FIELDS = ['account', 'cloud', 'me', 'opps', 'posts', 'journey', 'notifs',
  'incoming', 'pulse', 'suspended', 'dm', 'hubItems', 'hubLog', 'reports', 'audit',
  'photos', 'aliasHistory', 'reservedAliases', 'library', 'featured', 'flags', 'feedback',
  'myPhoto', 'photoLog', 'sort', 'typeFilter', 'cSort'];
let preservedRemote = {};
let preservedSubs = [];
function productionState(s) {
  preservedRemote = {};
  REMOTE_FIELDS.forEach(k => { if (Object.hasOwn(s, k)) preservedRemote[k] = s[k]; });
  const subs = s.hubSubs || [];
  const localDraft = x => x.owner === 'guest' && x.status === 'draft';
  preservedSubs = subs.filter(x => !localDraft(x));
  Object.assign(s, { account: null, cloud: { lastMerge: null }, ...seedCohorts(),
    hubItems: [], hubSubs: subs.filter(localDraft), hubLog: [], reports: [], audit: [],
    photos: {}, aliasHistory: {}, reservedAliases: [], library: [], featured: [],
    feedback: [], flags: { library: true, mocks: false }, myPhoto: '', photoLog: [] });
}
function stateToPersist() {
  if (CONFIG.demo) return S;
  return { ...S, me: null, opps: [], posts: [], journey: {},
    dm: { receipts: true, shareReminder: S.dm?.shareReminder, blocked: [], convs: [] },
    ...preservedRemote, ...(typeof trackerCloud !== 'undefined' ? trackerCloud.storage() : {}),
    hubSubs: [...preservedSubs, ...S.hubSubs.filter(x => !x.cloud)] };
}
function paintLocalSaveWarning() {
  const main = $('#main');
  if (!main) return;
  const existing = $('#localSaveWarning');
  if (!localSaveFailed) { existing?.remove(); return; }
  if (existing) return;
  main.insertAdjacentHTML('afterbegin', `<section id="localSaveWarning" class="card panel" aria-label="Device storage">
    <p role="alert">Your changes could not be saved on this device. Keep this page open and download a Tracker backup before leaving.</p>
    <div class="row"><button type="button" class="btn btn-primary btn-sm" data-action="local-save-retry">Retry save</button>
    <button type="button" class="btn btn-ghost btn-sm" data-action="tr-backup">Backup (JSON)</button></div></section>`);
}
const persist = (immediate = false) => {
  const queued = typeof trackerCloud !== 'undefined' && trackerCloud.capture();
  clearTimeout(saveT);
  const save = () => {
    saveT = undefined;
    try {
      localStorage.setItem(STORE, JSON.stringify(stateToPersist()));
      localSaveFailed = false;
    } catch {
      localSaveFailed = true;
    }
    paintLocalSaveWarning();
    if (typeof trackerCloud !== 'undefined') trackerCloud.paintStatus();
    return !localSaveFailed;
  };
  if (immediate === true || queued) return save();
  saveT = setTimeout(save, 120);
};
function freshState() {
  return v6Defaults({
    v: 6, trackerVersion: 1, started: false, guestName: '', theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    account: null, cloud: { lastMerge: null },
    apps: [], tr: { view: 'list', sort: 'deadline', status: 'all', cat: 'all', year: 'all', q: '' },
    hubItems: seedHubItems(), hubSubs: seedHubSubs(), hubLog: [],
    reports: seedReports(), audit: [],
    ...seedCohorts()
  });
}
/* v6 state additions (safe to call repeatedly) */
function v6Defaults(s) {
  s.feedback = (s.feedback || []).map(f => ({ status: 'new', ...f }));
  s.photos = s.photos || seedPhotos();
  s.aliasHistory = s.aliasHistory || seedAliasHistory();
  s.reservedAliases = s.reservedAliases || [];
  s.flags = { library: true, mocks: false, ...(s.flags || {}) };
  s.library = s.library || seedLibrary();
  s.importBatches = s.importBatches || [];
  s.featured = s.featured || (CONFIG.demo ? ['h-story1', 'h-story2', 'h-story3'] : []);
  if (CONFIG.demo && s.hubItems && !s.hubItems.some(i => i.id === 'h-story3')) s.hubItems.push(...seedStoriesV6());
  if (CONFIG.demo) patchStories(s);
  return s;
}
function migrateV6(old) { old.v = 6; return old; }
function loadState() {
  try { S = JSON.parse(localStorage.getItem(STORE)); } catch { S = null; }
  if (!S && !CONFIG.demo) { try { const old = JSON.parse(localStorage.getItem(STORE_V5)); if (old && old.v === 5) S = migrateV6(old); } catch { S = null; } }
  if (!S || !Array.isArray(S.apps)) S = freshState();
  migrateTrackerState(S);
  v6Defaults(S);
  if (!CONFIG.demo) { productionState(S); if (typeof AUTH_SERVICE !== 'undefined' && authVerified()) authMirrorProfile(); }
  for (const a of S.apps || []) inferPipelineKeys(a);
  if (typeof trackerCloud !== 'undefined') trackerCloud.onLoad();
}

/* ---------- UI state, router ---------- */
const UI = { menu: null };
const route = () => {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const h = path.split('/').filter(Boolean).map(segment => {
    try { return decodeURIComponent(segment); } catch { return segment; }
  });
  const q = new URLSearchParams(qs || '');
  const top = h[0] || 'tracker';
  if (top === 'tracker') {
    if (h[1] === 'app' && h[2]) return { p: 'tracker', v: 'app', id: h[2], q };
    return { p: 'tracker', v: ['pipeline', 'analytics', 'documents'].includes(h[1]) ? h[1] : 'apps', q };
  }
  if (top === 'hub') {
    if (h[1] === 'item' && h[2]) return { p: 'hub', v: 'item', id: h[2], q };
    return { p: 'hub', v: ['submit', 'mine', 'mocks'].includes(h[1]) ? h[1] : 'browse', q };
  }
  if (top === 'messages') return { p: 'cohorts', v: 'messages', id: h[1] || null, q };
  if (top === 'notifications') return { p: 'cohorts', v: 'notifications', q };
  if (top === 'cohorts') {
    if (h[1] === 'c' && h[2]) return { p: 'cohorts', v: 'room', id: h[2], q };
    if (h[1] === 'post' && h[2]) return { p: 'cohorts', v: 'post', id: h[2], q };
    return { p: 'cohorts', v: ['discover', 'journey', 'saved', 'me'].includes(h[1]) ? h[1] : 'home', q };
  }
  if (top === 'admin') return { p: 'admin', v: h[1] || 'overview', q };
  return { p: 'tracker', v: 'apps', q };
};
const nav = h => { if (location.hash === h) render(); else location.hash = h; };

/* ---------- toast, modal, confirm ---------- */
const toast = (msg, icon, undo, actionLabel = 'Undo') => {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = (icon && I[icon] ? I[icon] : '') + `<span>${esc(msg)}</span>`;
  if (undo) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = actionLabel;
    b.style.pointerEvents = 'auto';
    b.addEventListener('click', e => { e.stopPropagation(); t.remove(); undo(); }, { once: true });
    t.appendChild(b);
  }
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), undo ? 10000 : 2800);
};
const modal = (html, cls = '') => { $('#modalRoot').innerHTML = `<div class="scrim ${cls}" data-scrim>${html}</div>`; };
const closeModal = () => { $('#modalRoot').innerHTML = ''; };
const modalOpen = () => !!$('#modalRoot').innerHTML;
const xBtn = `<button type="button" class="icon-btn" data-action="close" aria-label="Close">${I.x}</button>`;
let confirmFn = null;
function confirmModal({ title, body, ok = 'Confirm', danger = false }, fn) {
  confirmFn = fn;
  modal(`<div class="modal narrow" role="alertdialog" aria-modal="true" aria-labelledby="cfT">
    <div class="m-body" style="padding:24px 20px 8px"><h3 id="cfT" style="margin:0 0 6px;font-size:17px">${esc(title)}</h3><p class="sub" style="margin:0;font-size:14px">${body}</p></div>
    <div class="m-foot" style="border:0;justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button>
    <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm-ok">${esc(ok)}</button></div></div>`);
  $('[data-action="confirm-ok"]').focus();
}

const LEGAL_VERSION = '2026-11-29';
const APP_VERSION = 'v6';

/* Routing integration seam only: Supabase Auth is not implemented yet.
   Replace these callbacks with a verified in-memory Auth adapter, never S.started,
   S.account or a localStorage token. See docs/v6/pr2/ROUTING.md. */
const SESSION_ROUTING = {
  isAuthenticated: () => false,
  signOut: null
};
const isRootEntry = () => /^#?\/?$/.test(location.hash);
const hasCurrentConsent = () => S.consent?.data === LEGAL_VERSION
  && Number.isFinite(S.consent.at) && S.consent.at > 0 && S.consent.at <= now();
const hasLocalApplications = () => Array.isArray(S.apps) && S.apps.length > 0;
function returnToPublicLanding() {
  closeModal();
  UI.menu = null;
  // Replace the current location so Back cannot reopen a signed-in account screen.
  history.replaceState(null, '', location.pathname + location.search);
  render();
}


/* ---------- auth helpers ---------- */
const signedIn = () => CONFIG.demo ? !!S.account : (typeof AUTH_SERVICE !== 'undefined' && authVerified());
const isAdmin = () => signedIn() && S.account?.role === 'admin';   // UI only; every admin_* RPC checks is_admin() on the server
const displayName = () => S.account?.name || S.guestName || '';
/* Shared/public writes need: signed in + verified + eligible (server re-checks). */
function canWriteShared() {
  if (!CONFIG.demo) return { ok: false, why: 'unavailable', msg: SHARED_UNAVAILABLE };
  if (!S.account) return { ok: false, why: 'signin', msg: 'Sign in to continue.' };
  if (!S.account.verified) return { ok: false, why: 'verify', msg: 'Verify your email first.' };
  if (!S.account.eligible) return { ok: false, why: 'eligible', msg: 'Confirm you are 18 or older and accept the Community Guidelines first.' };
  return { ok: true };
}

/* Sandboxed previews (iframes without allow-forms) block native form submission,
   so forms are submitted through this helper instead of relying on the submit event. */
function submitForm(f) { if (!f) return; const fn = FORMS[f.dataset.form]; if (fn) fn(f); }

/* ---------- action + form registries (modules add to these) ---------- */
const ACTIONS = {};
const FORMS = {};
const CHANGES = {};
const INPUTS = {};

/* ---------- shell ---------- */
const PILLARS = [
  { p: 'tracker', href: '#/tracker', label: 'Tracker', icon: 'tracker', c: 'c-brand' },
  { p: 'hub', href: '#/hub', label: 'Hub', icon: 'hub', c: 'c-sun' },
  { p: 'cohorts', href: '#/cohorts', label: 'Cohorts', icon: 'cohorts', c: 'c-violet' }
];
const navItem = (h, icon, label, on, extra = '') => `<button type="button" class="nav-item ${on ? 'active' : ''}" data-nav="${h}">${I[icon] || icon}<span class="nm">${label}</span>${extra}</button>`;
const mtab = (h, label, on) => `<button type="button" class="chip ${on ? 'on' : ''}" data-nav="${h}">${label}</button>`;
function renderShell(r, workspace = true) {
  document.documentElement.dataset.theme = S.theme;
  const tc = $('meta[name="theme-color"]'); if (tc) tc.content = S.theme === 'dark' ? '#0E0F14' : '#F8F7F4';
  document.body.dataset.pillar = r.p;
  document.title = isRootEntry() && !SESSION_ROUTING.isAuthenticated() ? 'ScholarsGram · Every application, one calm place' : ({ tracker: 'Tracker', hub: 'Hub', cohorts: r.v === 'messages' ? 'Messages' : 'Cohorts', admin: 'Admin' }[r.p] || 'ScholarsGram') + ' · ScholarsGram';
  document.body.classList.toggle('dm-mode', r.p === 'cohorts' && r.v === 'messages');
  document.body.classList.toggle('in-thread', r.p === 'cohorts' && r.v === 'messages' && !!r.id);
  $('#pillars').innerHTML = PILLARS.map(x => `<a class="pillar ${x.c} ${r.p === x.p ? 'on' : ''}" href="${x.href}" ${r.p === x.p ? 'aria-current="page"' : ''}>${I[x.icon]}${x.label}</a>`).join('');
  const notifs = signedIn() ? S.notifs.filter(n => !n.read).length : 0;
  $('#topActions').innerHTML =
    `<button class="icon-btn sv-top" type="button" data-action="support" aria-label="Support the vision" title="Support the vision">${I.heart}</button>` +
    `<button class="icon-btn hide-xs" type="button" data-action="theme-toggle" aria-label="Switch to ${S.theme === 'dark' ? 'light' : 'dark'} mode">${S.theme === 'dark' ? I.sun : I.moon}</button>` +
    (signedIn() && CONFIG.features.cohorts ? `<button class="icon-btn" type="button" data-nav="#/notifications" aria-label="Notifications${notifs ? ', ' + notifs + ' unread' : ''}">${I.bell}${notifs ? '<span class="badge"></span>' : ''}</button>` : '') +
    (signedIn() ? `<button class="acct-btn" type="button" data-action="account" aria-label="Account">${avatar(S.account?.name || S.account?.email || '')}</button>`
      : `<button class="btn btn-ghost btn-sm" type="button" data-action="account">Sign in</button>`);
  const shell = $('.shell');
  shell.classList.toggle('wide', r.p === 'admin' || (r.p === 'tracker' && ['analytics', 'documents'].includes(r.v)) || (r.p === 'tracker' && r.v === 'apps' && S.tr.view === 'board') || (r.p === 'cohorts' && r.v === 'messages') || (r.p === 'hub' && r.v === 'browse'));
  const L = { tracker: trackerLeft, hub: hubLeft, cohorts: cohortsLeft, admin: adminLeft }[r.p];
  const R = { tracker: trackerRight, hub: hubRight, cohorts: cohortsRight, admin: () => '' }[r.p];
  $('#left').innerHTML = L(r) + (r.p !== 'admin' ? `<div class="side-label"></div>${supportLink()}` : '');
  $('#right').innerHTML = !workspace || shell.classList.contains('wide') ? '' : R(r);
  const dmb = signedIn() && S.me ? dm.badge() : 0;
  const b = (x, on, label, extra = '') => `<button type="button" class="${x.c || ''} ${on ? 'active' : ''}" data-nav="${x.href}" aria-label="${label}">${I[x.icon]}<span>${label}</span>${extra}</button>`;
  $('#bnav').innerHTML = PILLARS.map(x => b(x, r.p === x.p && !(r.v === 'messages'), x.label)).join('') +
    b({ href: '#/messages', icon: 'msg', c: 'c-violet' }, r.v === 'messages', 'Messages', dmb ? '<span class="badge"></span>' : '');
}
