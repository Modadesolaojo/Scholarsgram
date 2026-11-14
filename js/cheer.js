/* =====================================================================
   ScholarsGram v6.1 · cheer.js — the mascot greets you in the Tracker and
   celebrates good news (Interview, Offer, Waitlisted, Got it).
   ===================================================================== */

const CHEERS = {
  offer:     { title: 'You got an offer!',       line: t => `${t}. All that work paid off.`, big: true },
  interview: { title: 'Interview invite!',       line: t => `${t}. You're closer than ever. Pipeline has prep steps ready.`, big: false },
  waitlisted:{ title: 'Waitlisted. Still in it!', line: t => `${t} wants to keep you in mind. Keep the door open and keep going.`, big: false },
  passed:    { title: 'You did it!',             line: t => `${t}. Your advice now carries the Proven mark.`, big: true },
  first:     { title: 'Your first application!', line: t => `${t} is on your list. Every journey starts with one.`, big: false },
  joined:    { title: 'Welcome to your cohort!', line: t => `${t}. Say hi, or just read along. Both count.`, big: false },
  thanks:    { title: 'Thank you!',              line: () => 'Your feedback is on its way to us. We read every message.', big: false, mood: 'wave' }
};
const ENCOURAGE = ['One task today is enough. Small steps add up.', 'Rejections are data, not verdicts.', 'Ask for references early. It\'s the step that waits on other people.',
  'Someone one step ahead in your cohort has been exactly where you are.', 'Specific beats impressive. Give one number in every story.', 'You\'re doing better than you think.'];

function greetHTML() {
  if (S.greetHidden === new Date().toDateString()) return '';
  const h = new Date().getHours(), part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening', name = displayName();
  const act = S.apps.filter(isActive), due = act.filter(applicationDueSoon).sort((a, b) => a.deadline - b.deadline);
  const over = act.filter(applicationOverdue).length;
  const na = act.length ? globalNextActions(1)[0] : null;
  let line;
  if (UI.greetTip != null) line = ENCOURAGE[UI.greetTip % ENCOURAGE.length];
  else if (!S.apps.length) line = 'Let\'s set up your first application. Add one, or upload a list you already have.';
  else if (due.length) line = `You have <b>${due.length}</b> deadline${due.length > 1 ? 's' : ''} this week. Next up: <a href="#/tracker/app/${due[0].id}">${esc(due[0].title)}</a>, ${applicationDueText(due[0]).toLowerCase()}.`;
  else if (over) line = `${over} application${over > 1 ? 's are' : ' is'} past the deadline. Update the status or remove ${over > 1 ? 'them' : 'it'} to keep things tidy.`;
  else if (na) line = `Next step: <a href="#/tracker/app/${na.app.id}">${esc(na.task.title)}</a> for ${esc(na.app.title)}.`;
  else line = 'Everything is on track. Nice work.';
  const mood = UI.greeted ? 'happy' : 'wave'; UI.greeted = true;
  return `<section class="greet" aria-label="Greeting">
    <button type="button" class="greet-msc" data-action="greet-poke" aria-label="Get a tip from Scholar">${mascotSVG({ size: 64, mood })}</button>
    <div class="greet-tx"><div class="greet-hi">${part}${name ? ', ' + esc(name) : ''}</div><div class="greet-line" aria-live="polite">${line}</div></div>
    <button type="button" class="icon-btn greet-x" data-action="greet-hide" aria-label="Hide greeting for today">${I.x}</button></section>`;
}
Object.assign(ACTIONS, {
  'greet-poke': a => { UI.greetTip = UI.greetTip == null ? Math.floor(Math.random() * ENCOURAGE.length) : UI.greetTip + 1;
    a.closest('.greet').querySelector('.greet-line').textContent = ENCOURAGE[UI.greetTip % ENCOURAGE.length];
    const m = a.querySelector('.msc'); m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop'); },
  'greet-hide': () => { S.greetHidden = new Date().toDateString(); persist(); render(); }
});

/* ---------- celebration overlay ---------- */
let cheerT = null;
function celebrate(kind, title) {
  const c = CHEERS[kind]; if (!c) return;
  const ae = document.activeElement;   // never put an overlay over someone who is in the middle of typing something
  if (ae && ae.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, [contenteditable="true"]') && String(ae.value ?? ae.textContent ?? '').trim()) { toast(c.title, 'sparkle'); return; }
  document.querySelector('.cheer')?.remove(); clearTimeout(cheerT);
  const el = document.createElement('div');
  el.className = `cheer ${c.big ? 'big' : ''} k-${kind}`; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  const bits = reduceMotion ? '' : Array.from({ length: c.big ? 26 : 14 }, (_, i) => `<i style="--x:${(Math.random() * 2 - 1).toFixed(2)};--y:${(-.6 - Math.random()).toFixed(2)};--r:${Math.round(Math.random() * 720 - 360)}deg;--d:${(Math.random() * .25).toFixed(2)}s;--c:${['#3358FF', '#7C4DFF', '#F5B83D', '#0FA97A', '#F26A2E', '#E8365A'][i % 6]}"></i>`).join('');
  el.innerHTML = `<div class="cheer-card" data-action="cheer-close" role="button" tabindex="0" aria-label="Close celebration">
    <div class="cheer-burst" aria-hidden="true">${bits}</div>${mascotSVG({ size: c.big ? 120 : 92, mood: c.mood || 'celebrate', cls: 'cheer-msc' })}
    <div class="cheer-tx"><b>${c.title}</b><span>${esc(c.line(title))}</span></div></div>`;
  document.body.appendChild(el);
  cheerT = setTimeout(() => closeCheer(), c.big ? 3600 : 2800);
}
function closeCheer() { const el = document.querySelector('.cheer'); if (!el) return; el.classList.add('out'); setTimeout(() => el.remove(), 350); }
ACTIONS['cheer-close'] = () => { clearTimeout(cheerT); closeCheer(); };

/* hook: tracker status changes (list, board drag, detail, edit form) */
const _setStatusCheer = trApi.setStatus;
trApi.setStatus = (id, status) => { const a = appById(id), was = a?.status; _setStatusCheer(id, status);
  if (a && was !== status && CHEERS[status]) celebrate(status, a.title); };
/* hook: cohort outcome "Got it" */
const _outcomeCheer = ACTIONS.outcome;
ACTIONS.outcome = (a, e) => { _outcomeCheer(a, e); if (a.dataset.o === 'passed') { const o = opp(a.dataset.id); if (o) celebrate('passed', o.name); } };
