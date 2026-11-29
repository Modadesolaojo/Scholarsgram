/* =====================================================================
   ScholarsGram v6 · pipeline.js — ApplyPipeline
   Requirement templates, task statuses, progress, Recommended Next Action.
   The scoring is deterministic and explainable (see docs/ALGORITHMS.md).
   ===================================================================== */

const TASK_ST = [
  ['not_started', 'Not started', 'c-slate'], ['in_progress', 'In progress', 'c-sky'], ['ready', 'Ready', 'c-gold'],
  ['complete', 'Complete', 'c-mint'], ['not_required', 'Not required', 'c-faint']
];
const TST = Object.fromEntries(TASK_ST.map(([k, l, c]) => [k, { label: l, c }]));
const TASK_WEIGHT = { not_started: 0, in_progress: .4, ready: .8, complete: 1 };
const IMPORTANCE = { low: 1, medium: 2, high: 3, critical: 4 };
const EFFORT = { S: 'Under an hour', M: 'A few hours', L: 'A day or more' };
const DEP_TYPES = ['Recommender', 'Institution', 'Test centre', 'Employer', 'Other'];

/* [group, title, importance, flags, dependencyType]
   flags: S/M/L effort · o optional · x depends on others · p post-submission */
const TEMPLATES = {
  admission: [
    ['Research', 'Review programme requirements', 'high', 'S'], ['Research', 'Confirm the deadline', 'high', 'S'],
    ['Research', 'Confirm faculty or supervisor requirements', 'medium', 'S'],
    ['Writing', 'Statement of Purpose', 'critical', 'L'], ['Writing', 'Personal Statement', 'high', 'Lo'],
    ['Writing', 'Research Statement or Proposal', 'high', 'Lo'], ['Writing', 'Additional essays', 'medium', 'Mo'],
    ['Writing', 'Writing sample or portfolio', 'medium', 'Mo'],
    ['Recommendations', 'Choose recommenders', 'high', 'S'], ['Recommendations', 'Send recommendation requests', 'critical', 'Sx', 'Recommender'],
    ['Documents', 'CV or resume', 'high', 'M'], ['Documents', 'Transcripts', 'high', 'Sx', 'Institution'],
    ['Documents', 'Degree certificate', 'medium', 'Sx', 'Institution'], ['Documents', 'English-language evidence', 'high', 'Mx', 'Test centre'],
    ['Tests', 'Standardized tests', 'medium', 'Lox', 'Test centre'],
    ['Application', 'Application form', 'high', 'M'], ['Application', 'Application fee or fee waiver', 'medium', 'S'],
    ['Application', 'Programme-specific questions', 'medium', 'M'], ['Application', 'Final review', 'high', 'S'], ['Application', 'Submit application', 'critical', 'S'],
    ['After submission', 'Interview preparation', 'high', 'Mop']
  ],
  scholarship: [
    ['Research', 'Check eligibility criteria', 'critical', 'S'], ['Research', 'Confirm the deadline', 'high', 'S'],
    ['Writing', 'Main scholarship essay', 'critical', 'L'], ['Writing', 'Leadership or impact statement', 'high', 'M'],
    ['Writing', 'Career goals statement', 'high', 'M'],
    ['References', 'Choose referees', 'high', 'S'], ['References', 'Request references', 'critical', 'Sx', 'Recommender'],
    ['Documents', 'CV or resume', 'high', 'M'], ['Documents', 'Transcripts', 'high', 'Sx', 'Institution'],
    ['Documents', 'Proof of admission or offer', 'medium', 'Sox', 'Institution'], ['Documents', 'Financial need documents', 'medium', 'Mo'],
    ['Application', 'Application form', 'high', 'M'], ['Application', 'Final review', 'high', 'S'], ['Application', 'Submit application', 'critical', 'S'],
    ['After submission', 'Interview preparation', 'high', 'Mp'], ['After submission', 'Interview', 'high', 'Sop']
  ],
  grant: [
    ['Research', 'Read the call guidelines', 'critical', 'M'], ['Research', 'Confirm eligibility and budget limits', 'high', 'S'],
    ['Proposal', 'Project summary', 'high', 'M'], ['Proposal', 'Detailed proposal', 'critical', 'L'],
    ['Proposal', 'Budget and justification', 'high', 'M'], ['Proposal', 'Timeline and workplan', 'medium', 'M'],
    ['Support', 'Letters of support', 'high', 'Mx', 'Other'], ['Support', 'Institutional approval', 'high', 'Sx', 'Institution'],
    ['Application', 'Application form', 'high', 'M'], ['Application', 'Final review', 'high', 'S'], ['Application', 'Submit application', 'critical', 'S'],
    ['After submission', 'Respond to reviewer questions', 'medium', 'Mop']
  ],
  job: [
    ['Documents', 'CV or resume', 'critical', 'M'], ['Documents', 'Cover letter', 'high', 'M'], ['Documents', 'Portfolio or supporting material', 'medium', 'Mo'],
    ['Application', 'Application form', 'high', 'M'], ['Application', 'Final review', 'high', 'S'], ['Application', 'Submit application', 'critical', 'S'],
    ['Assessment', 'Online assessment', 'high', 'Mp'],
    ['Interview', 'Recruiter screening', 'high', 'Sp'], ['Interview', 'Interview preparation', 'high', 'Mp'],
    ['Interview', 'Interview rounds', 'high', 'Mp'], ['Interview', 'Final interview', 'critical', 'Mop'],
    ['Decision', 'References and background check', 'medium', 'Sxp', 'Employer'], ['Decision', 'Decision', 'medium', 'Sp']
  ],
  general: [
    ['Research', 'Read the requirements', 'high', 'S'], ['Research', 'Confirm the deadline', 'high', 'S'],
    ['Prepare', 'Gather documents', 'high', 'M'], ['Prepare', 'Write responses', 'high', 'M'],
    ['Application', 'Final review', 'high', 'S'], ['Application', 'Submit', 'critical', 'S']
  ]
};
const TEMPLATE_TASK_KEYS = {
  "Review programme requirements": "review_programme_requirements",
  "Confirm the deadline": "confirm_the_deadline",
  "Confirm faculty or supervisor requirements": "confirm_faculty_or_supervisor_requirements",
  "Statement of Purpose": "statement_of_purpose",
  "Personal Statement": "personal_statement",
  "Research Statement or Proposal": "research_statement_or_proposal",
  "Additional essays": "additional_essays",
  "Writing sample or portfolio": "writing_sample_or_portfolio",
  "Choose recommenders": "choose_recommenders",
  "Send recommendation requests": "send_recommendation_requests",
  "CV or resume": "cv_or_resume",
  "Transcripts": "transcripts",
  "Degree certificate": "degree_certificate",
  "English-language evidence": "english_language_evidence",
  "Standardized tests": "standardized_tests",
  "Application form": "application_form",
  "Application fee or fee waiver": "application_fee_or_fee_waiver",
  "Programme-specific questions": "programme_specific_questions",
  "Final review": "final_review",
  "Submit application": "submit",
  "Interview preparation": "interview_preparation",
  "Check eligibility criteria": "check_eligibility_criteria",
  "Main scholarship essay": "main_scholarship_essay",
  "Leadership or impact statement": "leadership_or_impact_statement",
  "Career goals statement": "career_goals_statement",
  "Choose referees": "choose_referees",
  "Request references": "request_references",
  "Proof of admission or offer": "proof_of_admission",
  "Financial need documents": "financial_need_documents",
  "Interview": "interview",
  "Read the call guidelines": "read_the_call_guidelines",
  "Confirm eligibility and budget limits": "confirm_eligibility_and_budget_limits",
  "Project summary": "project_summary",
  "Detailed proposal": "detailed_proposal",
  "Budget and justification": "budget_and_justification",
  "Timeline and workplan": "timeline_and_workplan",
  "Letters of support": "letters_of_support",
  "Institutional approval": "institutional_approval",
  "Respond to reviewer questions": "respond_to_reviewer_questions",
  "Cover letter": "cover_letter",
  "Portfolio or supporting material": "portfolio_or_supporting_material",
  "Online assessment": "online_assessment",
  "Recruiter screening": "recruiter_screening",
  "Interview rounds": "interview_rounds",
  "Final interview": "final_interview",
  "References and background check": "references_and_background_check",
  "Decision": "decision",
  "Read the requirements": "read_the_requirements",
  "Gather documents": "gather_documents",
  "Write responses": "write_responses",
  "Submit": "submit"
};
const PIPELINE_SUBMITTED = ['submitted', 'awaiting', 'interview', 'offer', 'rejected'];
const PIPELINE_PROGRESS_DONE = [...PIPELINE_SUBMITTED, 'waitlisted'];
function inferPipelineKeys(a) {
  const template = TEMPLATES[a.category] || TEMPLATES.general;
  for (const t of a.pipeline || []) {
    if (t.generated !== false && !Object.hasOwn(t, 'key') && (template.some(row => row[1] === t.title) || (a.category === 'grant' && t.title === 'Proof of admission or offer'))) t.key = TEMPLATE_TASK_KEYS[t.title];
  }
}
const taskDeadlineApplies = a => applicationDeadlineApplies(a);
const taskOverdue = (a, t) => taskDeadlineApplies(a) && !!t.due && daysUntil(t.due) < 0 &&
  !['complete', 'not_required'].includes(t.status);
const taskProgressDone = (a, t) => t.status === 'complete' ||
  (t.phase === 'pre' && PIPELINE_PROGRESS_DONE.includes(a.status));
const mkTask = (o = {}) => ({ id: uid(), title: '', group: 'Other', status: 'not_started', due: null, effort: 'M', importance: 'medium', notes: '',
  external: false, depType: '', url: '', generated: false, required: true, completedAt: null, phase: 'pre', ...o });
function templateTasks(cat) {
  return (TEMPLATES[cat] || TEMPLATES.general).map(([group, title, importance, f, dep]) => mkTask({
    key: TEMPLATE_TASK_KEYS[title], title, group, importance, effort: (f.match(/[SML]/) || ['M'])[0], required: !f.includes('o'), external: f.includes('x'),
    depType: dep || '', phase: f.includes('p') ? 'post' : 'pre', generated: true
  }));
}
function generatePipeline(a) { if ((!a.pipeline || !a.pipeline.length) && !(typeof trackerCloud !== 'undefined' && trackerCloud.preserveEmpty(a.id))) a.pipeline = templateTasks(a.category); inferPipelineKeys(a); return a.pipeline || []; }
const groupsOf = a => [...new Set((a.pipeline || []).map(t => t.group))];

/* ---------- progress ---------- */
function progress(a) {
  const T = (a.pipeline || []).filter(t => t.status !== 'not_required');
  if (!T.length) return { pct: 0, done: 0, total: 0 };
  const sum = T.reduce((s, t) => s + (taskProgressDone(a, t) ? 1 : TASK_WEIGHT[t.status] || 0), 0);
  return { pct: Math.round(sum / T.length * 100), done: T.filter(t => taskProgressDone(a, t)).length, total: T.length };
}
const groupProgress = (a, g) => progress({ status: a.status, pipeline: a.pipeline.filter(t => t.group === g) });

/* ---------- Recommended Next Action ---------- */
function scoreTask(a, t) {
  const pre = PRE_SUBMIT.includes(a.status), why = [];
  let s = IMPORTANCE[t.importance] * 10;
  if (t.importance === 'critical') why.push('Critical requirement');
  if (pre && t.phase === 'post') s -= 40;
  if (!pre && t.phase === 'pre') s -= 25;
  if (!pre && t.phase === 'post') { s += 15; why.unshift('Relevant now that you\'ve submitted'); }
  if (t.external && t.status === 'not_started') { s += 18; why.unshift(`Depends on ${t.depType ? 'a ' + t.depType.toLowerCase() : 'someone else'}, so starting early reduces risk`); }
  if (t.status === 'ready') { s += 14; why.unshift('Almost done. Finishing it clears a requirement'); }
  else if (t.status === 'in_progress') { s += 8; why.push('Already in progress'); }
  if (t.due && taskDeadlineApplies(a)) {
    const d = daysUntil(t.due);
    if (d < 0) { s += 40; why.unshift('This task is overdue'); }
    else if (d <= 3) { s += 26; why.unshift(`Task due in ${d} day${d === 1 ? '' : 's'}`); }
    else if (d <= 7) { s += 14; why.push('Task due this week'); }
  }
  if (a.deadline && pre) {
    const d = daysUntil(a.deadline);
    if (d >= 0 && d <= 7) { s += 22; why.unshift('Your application deadline is approaching'); }
    else if (d >= 0 && d <= 14) { s += 10; why.push('Deadline in under two weeks'); }
    if (t.effort === 'L' && d >= 0 && d <= 21) { s += 8; why.push('Large task, so it needs lead time'); }
  }
  if (t.effort === 'S' && !why.length) { s += 4; why.push('Quick win, under an hour'); }
  return { s, why: why.length ? why : ['Next in your checklist'] };
}
function nextAction(a) {
  if (!a.pipeline || DECIDED.includes(a.status)) return null;
  const C = a.pipeline.filter(t => t.status !== 'complete' && t.status !== 'not_required' && (t.required || t.status !== 'not_started'));
  let best = null;
  C.forEach((t, i) => { const r = scoreTask(a, t); r.s -= i * .01; if (!best || r.s > best.score) best = { task: t, why: r.why.slice(0, 2), score: r.s }; });
  return best;
}
function globalNextActions(n = 3) {
  return S.apps.filter(isActive).map(a => { generatePipeline(a); const x = nextAction(a); return x && { app: a, ...x }; })
    .filter(Boolean).sort((x, y) => y.score - x.score).slice(0, n);
}

/* ---------- views ---------- */
const tstSelect = (a, t) => `<select class="st ${TST[t.status].c}" data-change="pl-status" data-stop data-app="${a.id}" data-id="${t.id}" aria-label="Status of ${esc(t.title)}">${TASK_ST.map(([k, l]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
function taskRow(a, t) {
  const cls = t.status === 'complete' ? 'done' : t.status === 'not_required' ? 'nr' : '';
  const od = taskOverdue(a, t);
  const meta = [
    t.due ? `<span class="${od ? 'od' : ''}">${I.cal}${od ? 'Overdue · ' : ''}${fmtDate(t.due)}</span>` : '',
    `<span>${I.clock}${EFFORT[t.effort]}</span>`,
    ['high', 'critical'].includes(t.importance) ? `<span>${t.importance === 'critical' ? 'Critical' : 'High importance'}</span>` : '',
    t.external ? `<span class="ext">${I.people}${t.depType || 'Depends on others'}</span>` : '',
    !t.required ? '<span>Optional</span>' : '', t.phase === 'post' ? '<span>After submission</span>' : ''
  ].filter(Boolean).join('');
  return `<div class="task ${cls} ${UI.plFresh === t.id ? 'hl' : ''}" data-action="pl-task" data-app="${a.id}" data-id="${t.id}" role="button" tabindex="0">
    ${tstSelect(a, t)}<div class="grow"><div class="t">${esc(t.title)}</div><div class="m">${meta}</div></div></div>`;
}
function pipelineHTML(a) {
  const p = progress(a), na = nextAction(a), nr = a.pipeline.filter(t => t.status === 'not_required').length;
  const groups = groupsOf(a);
  const hideNR = UI.plHideNR;
  const out = `<section class="card pl-hero">
      <div class="ring" style="--p:${p.pct}" role="img" aria-label="${p.pct}% complete"><b>${p.pct}%</b></div>
      <div class="grow"><h3 style="font-size:17px">Pipeline</h3><div class="sub">${p.done} of ${p.total} requirements complete${nr ? ` · ${nr} not required` : ''}</div>
        <div class="grp-bars">${groups.map(g => { const gp = groupProgress(a, g); return gp.total ? `<span>${esc(g)}<span class="bar"><i style="width:${gp.pct}%"></i></span></span>` : ''; }).join('')}</div></div>
      <div class="more-menu"><button type="button" class="icon-btn" data-action="pl-menu" aria-label="Pipeline options">${I.dots}</button>${UI.menu === 'pl' ? `<div class="dd glass" role="menu">
        <button type="button" data-action="pl-add" data-app="${a.id}">${I.plus}Add requirement</button>
        <button type="button" data-action="pl-hide-nr">${hideNR ? I.eye + 'Show not required' : I.eyeOff + 'Hide not required'}</button>
        <button type="button" data-action="pl-all-done" data-app="${a.id}">${I.check}Mark all as done</button>
        <button type="button" data-action="pl-regen" data-app="${a.id}">${I.refresh}Add missing template items</button></div>` : ''}</div>
    </section>
    ${na ? `<section class="card next-card" aria-labelledby="naT"><div class="lab">${I.bolt}Recommended next action</div>
      <div class="t" id="naT">${esc(na.task.title)}</div><div class="sub" style="margin-bottom:6px">${esc(na.task.group)} · ${EFFORT[na.task.effort]}</div>
      <ul class="why">${na.why.map(w => `<li>${I.chev}${esc(w)}</li>`).join('')}</ul>
      <div class="row">${na.task.status === 'not_started' ? `<button type="button" class="btn btn-primary btn-sm" data-action="pl-set" data-app="${a.id}" data-id="${na.task.id}" data-s="in_progress">Start</button>` : ''}
        ${na.task.status !== 'ready' ? `<button type="button" class="btn btn-ghost btn-sm" data-action="pl-set" data-app="${a.id}" data-id="${na.task.id}" data-s="ready">Mark ready</button>` : ''}
        <button type="button" class="btn ${na.task.status === 'ready' ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="pl-set" data-app="${a.id}" data-id="${na.task.id}" data-s="complete">${I.check}Complete</button>
        <button type="button" class="link-btn" data-action="pl-task" data-app="${a.id}" data-id="${na.task.id}">Details</button></div></section>`
      : DECIDED.includes(a.status) ? '' : `<div class="callout c-mint">${I.checkCircle}<div class="grow"><b>Everything required is done.</b> Nice work.</div></div>`}
    ${groups.map(g => { const T = a.pipeline.filter(t => t.group === g && !(hideNR && t.status === 'not_required')); const gp = groupProgress(a, g);
      return `<section class="card grp"><div class="grp-head"><h4>${esc(g)}</h4><span class="n">${gp.done}/${gp.total}</span><span class="spacer"></span><div class="bar"><i style="width:${gp.pct}%"></i></div></div>
        ${T.map(t => taskRow(a, t)).join('')}
        <button type="button" class="add-task" data-action="pl-add" data-app="${a.id}" data-group="${esc(g)}">${I.plus}Add to ${esc(g)}</button></section>`; }).join('')}
    <button type="button" class="btn btn-ghost" data-action="pl-add" data-app="${a.id}" style="margin-bottom:24px">${I.plus}Add requirement</button>`;
  UI.plFresh = null;
  return out;
}
function pipelineOverview() {
  const L = S.apps.filter(isActive).map(a => { generatePipeline(a); return { a, na: nextAction(a), p: progress(a) }; })
    .sort((x, y) => (y.na?.score ?? -99) - (x.na?.score ?? -99));
  return `<div class="page-head"><div class="ptile">${I.pipeline}</div><div class="grow"><h1 class="page-title">Pipeline</h1>
      <p class="page-sub">The work inside each application, ranked by what to do next.</p></div></div>` +
    (L.length ? L.map(({ a, na, p }) => `<article class="card pl-card" data-nav="#/tracker/app/${a.id}">
        <div class="top-r"><span class="t">${esc(a.title)}</span>${catTag(a.category)}</div><div class="sub">${esc(applicationMeta(a))}</div>
        <div class="row" style="margin-top:8px;gap:12px;flex-wrap:nowrap"><div class="bar" style="flex:1"><i style="width:${p.pct}%"></i></div><span class="sub" style="white-space:nowrap">${p.pct}% · ${p.done}/${p.total}</span>${dueHTML(a.deadline, a.status)}</div>
        ${na ? `<div class="na">${I.bolt}<span><b>${esc(na.task.title)}</b> · ${esc(na.why[0])}</span></div>` : ''}
      </article>`).join('')
      : emptyBox('pipeline', 'Active applications show their requirements and next steps here.<div style="margin-top:12px"><button type="button" class="btn btn-primary btn-sm" data-action="tr-add">Add application</button></div>', 'No active applications'));
}

/* Forward-only rules run only on explicit local actions, never during load/render. */
function completePipelineTask(t, at) {
  if (t.status === 'complete' || t.status === 'not_required') return;
  t.status = 'complete'; t.completedAt = at;
}
function completePreSubmission(a, at) {
  for (const t of a.pipeline || []) {
    if ((t.required && t.phase === 'pre') || t.key === 'submit') completePipelineTask(t, at);
  }
}
function applyTaskCompletion(a, t, at) {
  if (t.key === 'submit') {
    completePreSubmission(a, at);
    if (PRE_SUBMIT.includes(a.status)) a.status = 'submitted';
  } else {
    const prerequisite = { request_references: 'choose_referees', send_recommendation_requests: 'choose_recommenders' }[t.key];
    if (prerequisite) for (const earlier of a.pipeline) if (earlier.key === prerequisite) completePipelineTask(earlier, at);
  }
}
function pipelineChange(a, change, { primaryId, message = 'Complete', forceUndo = false, notice: saveNotice = '' } = {}) {
  trackerAppDefaults(a); inferPipelineKeys(a);
  const capture = (o, k) => ({ present: Object.hasOwn(o, k), value: o[k] });
  const fields = ['status', 'completedAt'];
  const before = new Map((a.pipeline || []).map(t => [t.id, Object.fromEntries(fields.map(k => [k, capture(t, k)]))]));
  const status = capture(a, 'status'), updated = capture(a, 'updatedAt');
  const at = now(); change(at); a.updatedAt = at;
  const historyEntry = status.value !== a.status ? { status: a.status, at } : null;
  if (historyEntry) a.statusHistory.push(historyEntry);
  const notice = (historyEntry ? admissionOfferNotice(a, at) : '') + saveNotice;
  const changes = (a.pipeline || []).flatMap(t => {
    const was = before.get(t.id); if (!was) return [];
    const changed = fields.filter(k => was[k].present !== Object.hasOwn(t, k) || was[k].value !== t[k]);
    return changed.length ? [{ id: t.id, before: was, after: Object.fromEntries(changed.map(k => [k, capture(t, k)])) }] : [];
  });
  const afterStatus = a.status, afterUpdated = a.updatedAt;
  const additional = changes.filter(c => c.id !== primaryId).length;
  const saved = persist(true);
  if (!forceUndo && !additional && status.value === a.status) { if (saved) toast(message + notice, 'check'); return; }
  toast(saved ? 'Also marked ' + additional + ' earlier requirements as done' + notice : 'Changes are in memory only', saved ? 'check' : 'alert', () => {
    const app = appById(a.id); if (!app || app !== a) return;
    const restore = (o, k, v) => { if (v.present) o[k] = v.value; else delete o[k]; };
    for (const c of changes) {
      const task = (app.pipeline || []).find(t => t.id === c.id); if (!task) continue;
      // A later requirement edit wins over an older Undo; unrelated fields are never replaced.
      if (!Object.keys(c.after).every(k => Object.hasOwn(task, k) === c.after[k].present && task[k] === c.after[k].value)) continue;
      for (const k of Object.keys(c.after)) restore(task, k, c.before[k]);
    }
    if (historyEntry && app.status === afterStatus && app.statusHistory?.at(-1) === historyEntry) {
      restore(app, 'status', status); app.statusHistory.pop();
    }
    if (app.updatedAt === afterUpdated) restore(app, 'updatedAt', updated);
    persist(true); render();
  });
}
function setPipelineApplicationStatus(a, status, message) {
  if (a.status === status) return;
  pipelineChange(a, at => {
    a.status = status;
    if (PIPELINE_SUBMITTED.includes(status)) completePreSubmission(a, at);
  }, { message, forceUndo: PIPELINE_SUBMITTED.includes(status) });
}

/* ---------- task modal ---------- */
function taskForm(appId, taskId, group) {
  const a = appById(appId), t = taskId ? a.pipeline.find(x => x.id === taskId) : mkTask({ group: group || 'Other' });
  modal(`<form class="modal" data-form="pl-task" data-app="${appId}" data-id="${taskId || ''}" novalidate role="dialog" aria-modal="true" aria-labelledby="tkT">
    <div class="m-head"><h3 id="tkT">${taskId ? 'Requirement' : 'Add requirement'}</h3>${xBtn}</div>
    <div class="m-body"><div class="form-grid">
      <div class="full"><label class="lbl" for="tkTitle">Requirement</label><input id="tkTitle" class="field" name="title" maxlength="120" value="${esc(t.title)}" placeholder="What do you need to do?"><p class="help" style="margin:4px 0 0">Keep it short and specific. Example: Ask a lecturer to write your reference letter.</p></div>
      <div><label class="lbl" for="tkSt">Status</label><select id="tkSt" class="field" name="status">${TASK_ST.map(([k, l]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><label class="lbl" for="tkDue">Due <span class="opt">optional</span></label><input id="tkDue" class="field" type="date" name="due" value="${toDateInput(t.due)}"></div>
      <details class="full more-opts" ${taskId ? 'open' : ''}><summary>More options</summary><div class="form-grid" style="margin-top:12px">
      <div><label class="lbl" for="tkGroup">Group</label><input id="tkGroup" class="field" name="group" maxlength="40" list="tkGroups" value="${esc(t.group)}"><datalist id="tkGroups">${groupsOf(a).map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>
      <div><label class="lbl" for="tkEff">Estimated effort</label><select id="tkEff" class="field" name="effort">${Object.entries(EFFORT).map(([k, l]) => `<option value="${k}" ${t.effort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><label class="lbl" for="tkImp">Importance</label><select id="tkImp" class="field" name="importance">${Object.keys(IMPORTANCE).map(k => `<option value="${k}" ${t.importance === k ? 'selected' : ''}>${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select></div>
      <div><label class="lbl" for="tkPh">When</label><select id="tkPh" class="field" name="phase"><option value="pre" ${t.phase === 'pre' ? 'selected' : ''}>Before submission</option><option value="post" ${t.phase === 'post' ? 'selected' : ''}>After submission</option></select></div>
      <div class="full" style="margin-top:12px;display:flex;gap:16px;flex-wrap:wrap"><label class="toggle"><input type="checkbox" name="required" ${t.required ? 'checked' : ''}> Required</label>
        <label class="toggle"><input type="checkbox" name="external" ${t.external ? 'checked' : ''}> Depends on another person or organisation</label></div>
      <div><label class="lbl" for="tkDep">Dependency type</label><select id="tkDep" class="field" name="depType"><option value="">None</option>${DEP_TYPES.map(d => `<option ${t.depType === d ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
      <div><label class="lbl" for="tkUrl">Source link <span class="opt">optional</span></label><input id="tkUrl" class="field" name="url" type="url" value="${esc(t.url)}" placeholder="https://"></div>
      <div class="full"><label class="lbl" for="tkNotes">Notes <span class="opt">optional</span></label><textarea id="tkNotes" class="field" name="notes" rows="3" maxlength="2000">${esc(t.notes)}</textarea></div>
      </div></details>
    </div>
    ${taskId ? `<p class="help">${t.generated ? 'Suggested from the template' : 'Added by you'}${t.completedAt ? ' · Completed ' + fmtDate(t.completedAt) : ''}</p>` : ''}
    <div class="err" id="tkErr" role="alert"></div></div>
    <div class="m-foot">${taskId ? `<button type="button" class="btn btn-danger btn-sm" data-action="pl-del" data-app="${appId}" data-id="${taskId}">${I.trash}Delete</button>` : ''}<span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button type="submit" class="btn btn-primary">${taskId ? 'Save' : 'Add'}</button></div></form>`);
  if (!taskId) $('#tkTitle').focus();
}
FORMS['pl-task'] = f => {
  const d = new FormData(f), a = appById(f.dataset.app), title = (d.get('title') || '').trim();
  if (title.length < 2) { $('#tkErr').textContent = 'Give the requirement a name.'; f.title.classList.add('bad'); return; }
  const url = (d.get('url') || '').trim(); if (url && !isUrl(url)) { $('#tkErr').textContent = 'Source link must start with http:// or https://'; return; }
  const data = { title, group: (d.get('group') || '').trim() || 'Other', status: d.get('status'), due: fromDateInput(d.get('due')), effort: d.get('effort'),
    importance: d.get('importance'), phase: d.get('phase'), required: !!d.get('required'), external: !!d.get('external'), depType: d.get('depType') || '', url, notes: (d.get('notes') || '').trim() };
  if (data.depType && !data.external) data.external = true;
  let t;
  inferPipelineKeys(a);
  if (f.dataset.id) {
    t = a.pipeline.find(x => x.id === f.dataset.id);
    const completing = data.status === 'complete' && t.status !== 'complete';
    pipelineChange(a, at => {
      Object.assign(t, data);
      if (completing) { t.completedAt = at; applyTaskCompletion(a, t, at); }
      else if (data.status !== 'complete') t.completedAt = null;
    }, { primaryId: t.id, message: 'Requirement saved', forceUndo: completing && ['submit', 'request_references', 'send_recommendation_requests'].includes(t.key) });
  } else {
    t = mkTask({ ...data, completedAt: data.status === 'complete' ? now() : null }); a.pipeline.push(t);
    a.updatedAt = now(); if (persist(true)) toast('Requirement added', 'check');
  }
  UI.plFresh = t.id; closeModal(); render();
};
function setTaskStatus(appId, taskId, s) {
  const a = appById(appId), t = a.pipeline.find(x => x.id === taskId); if (!t) return;
  if (t.status === s) return;
  inferPipelineKeys(a);
  const completing = s === 'complete';
  pipelineChange(a, at => {
    t.status = s; t.completedAt = completing ? at : null;
    if (completing) applyTaskCompletion(a, t, at);
  }, { primaryId: t.id, message: TST[s].label, forceUndo: completing && ['submit', 'request_references', 'send_recommendation_requests'].includes(t.key) });
  UI.plFresh = t.id;
}
Object.assign(ACTIONS, {
  'pl-task': a => taskForm(a.dataset.app, a.dataset.id),
  'pl-add': a => { UI.menu = null; taskForm(a.dataset.app, null, a.dataset.group); },
  'pl-menu': (a, e) => { e.stopPropagation(); UI.menu = UI.menu === 'pl' ? null : 'pl'; render(); },
  'pl-hide-nr': () => { UI.menu = null; UI.plHideNR = !UI.plHideNR; render(); },
  'pl-regen': a => { UI.menu = null; const app = appById(a.dataset.app), have = new Set(app.pipeline.map(t => t.title.toLowerCase()));
    const add = templateTasks(app.category).filter(t => !have.has(t.title.toLowerCase())); app.pipeline.push(...add); const saved = persist(true);
    if (saved) toast(add.length ? `Added ${add.length} template item${add.length > 1 ? 's' : ''}` : 'Nothing missing from the template', 'refresh'); render(); },
  'pl-all-done': el => {
    UI.menu = null; const a = appById(el.dataset.app);
    pipelineChange(a, at => {
      for (const t of a.pipeline) completePipelineTask(t, at);
      if (a.pipeline.some(t => t.key === 'submit' && t.status === 'complete') && PRE_SUBMIT.includes(a.status)) a.status = 'submitted';
    }, { forceUndo: true });
    render();
  },
  'pl-set': a => { setTaskStatus(a.dataset.app, a.dataset.id, a.dataset.s); render(); },
  'pl-del': a => { const app = appById(a.dataset.app); app.pipeline = app.pipeline.filter(t => t.id !== a.dataset.id); const saved = persist(true); closeModal(); if (saved) toast('Requirement deleted', 'trash'); render(); }
});
CHANGES['pl-status'] = el => { setTaskStatus(el.dataset.app, el.dataset.id, el.value); render(); };
