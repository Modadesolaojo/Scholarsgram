/* =====================================================================
   ScholarsGram v6 · guide.js — a calm "Start here" checklist on the Tracker.
   Three small steps, each with its own button. It ticks itself as you do them, can be hidden
   for good, and disappears when all three are done. No tour, no pop-ups, nothing blocks the page.
   ===================================================================== */
const GUIDE_KEY = 'sg-guide';
const guideGet = () => { try { return JSON.parse(localStorage.getItem(GUIDE_KEY) || '{}') || {}; } catch { return {}; } };
const guideSet = p => { try { localStorage.setItem(GUIDE_KEY, JSON.stringify({ ...guideGet(), ...p })); } catch { /* not remembered: the card just shows again */ } };
const guideSeenHub = () => { if (/^#\/hub/.test(location.hash)) guideSet({ hub: 1 }); };
window.addEventListener('hashchange', guideSeenHub); guideSeenHub();

function startHereHTML() {
  if (CONFIG.demo) return '';
  const g = guideGet(); if (g.hide) return '';
  const hasApp = (S.apps || []).some(a => !(a.demo || a.sample || a.isDemo || a.isSample || ['demo', 'sample'].includes(a.source)));
  const inCohort = !!S.me && typeof joinedIds === 'function' && joinedIds().length > 0;
  const steps = [
    [hasApp, 'Add your first application', 'Type one in, or import a list you already have.', `<button type="button" class="btn btn-primary btn-sm" data-action="tr-add">${I.plus}Add application</button>`],
    [!!g.hub, 'Look through the Hub', 'Real opportunities shared by the community. Save the ones you like.', `<a class="btn btn-ghost btn-sm" href="#/hub">Open the Hub</a>`],
    [inCohort, 'Join a cohort', 'Meet people applying to the same thing. You pick a pseudonym, so no real names are needed.', `<a class="btn btn-ghost btn-sm" href="#/cohorts">See cohorts</a>`]
  ];
  const done = steps.filter(s => s[0]).length; if (done === steps.length) return '';
  return `<section class="card panel start-here" aria-label="Start here"><div class="sh-head"><span class="sh-msc">${typeof mascotSVG === 'function' ? mascotSVG({ size: 44, mood: 'calm' }) : ''}</span>
    <div class="grow"><h4>Start here <span class="sub" style="font-weight:500">· ${done} of ${steps.length} done</span></h4><p class="sub" style="margin:2px 0 0;font-size:13.5px">Three small steps to get the most out of ScholarsGram. Skip any you don't need.</p></div>
    <button type="button" class="link-btn" data-action="guide-hide">Hide</button></div>
    <ol class="sh-list">${steps.map(([ok, t, d, btn]) => `<li class="${ok ? 'done' : ''}"><span class="sh-dot" aria-hidden="true">${ok ? '&#10003;' : ''}</span>
      <div class="grow"><div class="sh-t">${esc(t)}</div><div class="sub" style="font-size:13px">${esc(d)}</div></div>${ok ? '<span class="sub" style="font-size:13px">Done</span>' : btn}</li>`).join('')}</ol></section>`;
}
ACTIONS['guide-hide'] = () => { guideSet({ hide: 1 }); toast('Hidden. You can always find help under Support the vision', 'check'); render(); };
