/* FieldReady Academy course engine. Reads FRA.course (a course pack manifest) and the pack's data.
   Flow: 10-question starter test (the only one that asks how sure you are) -> personalized tutorial ->
   50-question test -> retraining built from the misses -> practice tests until three of the
   last five score 80% or better -> one official-format test at the real exam's own passing score.
   Every test ends with an explanation of each wrong answer (and, on the starter, each lucky guess),
   a ranked strongest-to-weakest chart (engine/strength.js), and a retraining path: each missed topic
   as a drill, the lesson, or the lesson with its deeper explanation, suggested from the last two
   tests and recent checkpoints and changeable per topic. The next test is never blocked.
   After the starter test the learner picks a path: the tailored tutorial or the whole course in order.
   Acronyms in tutorials and the cheat sheet are hover links (FRA.acronyms); every lesson can be rated 1 to 10;
   only the starter test asks a sureness question; checkpoints, drills, and every other test do not. */
(function () {
  'use strict';

  // ---------- course manifest ----------
  const course = FRA.course;
  if (!course || !Array.isArray(course.domains) || !course.test) throw new Error('FRA.course manifest missing or incomplete');
  const DOMAINS = {}; course.domains.forEach(d => { DOMAINS[d.id] = d; });
  const DOMAIN_IDS = course.domains.map(d => d.id);
  // Tested domains carry a test quota. A domain with quota 0 (and pct 0) is untested: its lessons
  // are course content with checkpoints, but never appear on the starter test, tests, the domain
  // bars, the test setup, or the strength chart (units like "Welcome" and "Getting hired").
  const TESTED_IDS = DOMAIN_IDS.filter(d => DOMAINS[d].quota > 0);
  const UNTESTED = new Set(DOMAIN_IDS.filter(d => !(DOMAINS[d].quota > 0)));
  course.domains.forEach(d => { if ((d.quota > 0) !== (d.pct > 0)) throw new Error(`domain ${d.id} must have pct and quota both above zero (tested) or both zero (untested)`); });
  if (!TESTED_IDS.length) throw new Error('FRA.course needs at least one tested domain');
  const T = course.test;
  const PASS_PCT = T.passPct, PASSES_NEEDED = T.passesNeeded, PASS_WINDOW = T.passWindow, EXAM_N = T.questions, EXAM_MINUTES = T.minutes;
  // The official-format test is judged at the real exam's passing score, not the practice bar.
  const OFFICIAL_PCT = (course.exam && course.exam.passPct) || PASS_PCT;
  // The pass rule's parameters, for the one fold that computes passes/official (engine/merge.js).
  const RULE_OPTS = () => ({ passPct: PASS_PCT, passesNeeded: PASSES_NEEDED, passWindow: PASS_WINDOW, officialPct: OFFICIAL_PCT });
  const STARTER_N = TESTED_IDS.length * T.starterPerDomain, CHECKPOINT_N = T.checkpointN, CHECKPOINT_PASS = T.checkpointPass;
  const REBUILD_PTS = 3 * T.starterPerDomain; // every starter question in the domain wrong
  const ALL_WORD = T.starterPerDomain === 2 ? 'both' : 'all';
  const CONF = [[1, 'Guess'], [2, 'Unsure'], [3, 'Fairly sure'], [4, 'Sure'], [5, 'Certain']];
  const STORE_KEY = `fra.${course.id}.state.v3`;
  // Feedback delivery. Feedback is always saved in the browser and exportable from the Feedback tab.
  // Optionally set feedbackEndpoint (a URL that accepts POSTed JSON) and/or feedbackEmail in the course manifest.
  const FEEDBACK_ENDPOINT = course.feedbackEndpoint || '';
  const FEEDBACK_EMAIL = course.feedbackEmail || '';
  const FB_CATS = {
    question: ['Answer key is wrong', 'Question is unclear or ambiguous', 'Explanation is wrong or unclear', 'Too easy or off-topic', 'Typo', 'Other'],
    lesson: ['Content is inaccurate', 'Unclear or confusing', 'Missing something the exam covers', 'Too long or too short', 'Typo', 'Other'],
    overall: ['Content accuracy', 'Difficulty', 'Website bug', 'Design or usability', 'Idea or request', 'Other']
  };
  const WHERE_LABEL = { starter: 'Starter test', full: `${EXAM_N}-question test`, practice: 'Practice test', checkpoint: 'Lesson checkpoint', train: 'Drills', 'starter-results': 'Starter test results', 'full-results': `${EXAM_N}-question test results`, 'practice-results': 'Practice test results', custom: 'Custom test', 'custom-results': 'Custom test results', callout: 'Lesson callout' };
  const STARTER_POOL = course.starterPool || {};
  const CORE = course.core || {};
  // A course that issues a certificate of completion (manifest certificate: true). The gate: every
  // lesson passed, every lab done, the official-format test passed.
  const CERT = !!course.certificate;

  // ---------- data index ----------
  const units = (FRA.units || []).slice().sort((a, b) => a.n - b.n);
  const lessons = []; const L = {};
  units.forEach(u => u.lessons.forEach(l => { l.unit = u; l.index = lessons.length; lessons.push(l); L[l.id] = l; }));
  const bank = FRA.questions || []; const Q = {}; bank.forEach(q => { Q[q.id] = q; });
  const byLesson = {}; bank.forEach(q => { (byLesson[q.t] = byLesson[q.t] || []).push(q); });
  const lessonsByDomain = {}; DOMAIN_IDS.forEach(d => { lessonsByDomain[d] = []; });
  lessons.forEach(l => { if (!lessonsByDomain[l.domain]) throw new Error(`lesson ${l.id} uses unknown domain ${l.domain}`); lessonsByDomain[l.domain].push(l); });
  // The lessons a test can ever draw from. An untested-domain lesson keeps its checkpoint and
  // counts toward lessons passed and the certificate, but never feeds the readiness meter, the
  // weak-topic lists (Home, drills), or the strength chart's weakest list.
  const TESTED_LESSONS = lessons.filter(l => !UNTESTED.has(l.domain));
  const gens = FRA.generators || {};
  // Labs (FRA.labs; spec section 3). A lesson names its lab with `lab: "<id>"` and the lab points
  // back with `lesson`. Instruments are drawn by engine/instruments.js, read at render time only,
  // so a missing file degrades to a note inside the lab card instead of a blank page.
  const LABS = FRA.labs || {};
  const labIds = lessons.filter(l => l.lab).map(l => l.lab);
  lessons.forEach(l => {
    if (!l.lab) return;
    if (!LABS[l.lab]) throw new Error(`lesson ${l.id} names unknown lab ${l.lab}`);
    if (LABS[l.lab].lesson !== l.id) throw new Error(`lab ${l.lab} belongs to ${LABS[l.lab].lesson}, not ${l.id}`);
  });
  Object.keys(LABS).forEach(id => {
    const lab = LABS[id];
    if (lab.id !== id) throw new Error(`lab ${id} carries id ${lab.id}`);
    if (!L[lab.lesson] || L[lab.lesson].lab !== id) throw new Error(`lab ${id} is not referenced by its lesson ${lab.lesson}`);
    if (!Array.isArray(lab.tasks) || !lab.tasks.length) throw new Error(`lab ${id} has no tasks`);
  });
  // PBQs (FRA.pbqs; spec 2026-10-14-comptia-pbqs-design). Checked at boot so a malformed pack fails
  // here instead of inside a renderer, the test assembly, or the static page, all of which trust these.
  Object.keys(FRA.pbqs || {}).forEach(id => {
    const p = FRA.pbqs[id]; const kinds = (window.FRAPbq && FRAPbq.KINDS) || [];
    if (p.id !== id) throw new Error(`pbq ${id} carries id ${p.id}`);
    if (!L[p.lesson]) throw new Error(`pbq ${id} names unknown lesson ${p.lesson}`);
    if (p.also !== undefined && !L[p.also]) throw new Error(`pbq ${id} names unknown see-also lesson ${p.also}`);
    if (p.also === p.lesson) throw new Error(`pbq ${id} lists its own lesson ${p.lesson} as the see-also lesson`);
    if (!DOMAIN_IDS.includes(p.domain)) throw new Error(`pbq ${id} uses unknown domain ${p.domain}`);
    const tasks = Array.isArray(p.tasks) ? p.tasks : [];
    if (tasks.length < 3 || tasks.length > 6) throw new Error(`pbq ${id} has ${tasks.length} tasks, which is outside the three to six a PBQ carries`);
    const taskIds = new Set();
    tasks.forEach(t => {
      if (!t.id) throw new Error(`pbq ${id} has a task with no id`);
      if (taskIds.has(t.id)) throw new Error(`pbq ${id} uses the task id ${t.id} twice`);
      taskIds.add(t.id);
      if (!kinds.includes(t.kind)) throw new Error(`pbq ${id} task ${t.id} has unknown kind ${t.kind}`);
      if (typeof (p.why || {})[t.id] !== 'string' || !(p.why || {})[t.id].trim()) throw new Error(`pbq ${id} task ${t.id} has no why`);
      // Every expect index must point at a real slot in the task's own arrays, and every kind must
      // carry something to be right about. engine/pbq.js owns the per-kind rules because it owns the
      // kinds; its clauses already name the task, so the message reads like the checks above.
      const flaws = (window.FRAPbq && FRAPbq.expectProblems) ? FRAPbq.expectProblems(t) : [];
      if (flaws.length) throw new Error(`pbq ${id} ${flaws.join('; ')}`);
    });
  });
  document.title = course.name;
  // What engine/strength.js needs to rank domains and topics for this course (the account page builds the same from build.py's table).
  const QLESSON = {}; bank.forEach(q => { QLESSON[q.id] = q.t; });
  const STRENGTH_META = { domains: course.domains.filter(d => d.quota > 0).map(d => ({ id: d.id, short: d.short, name: d.name, pct: d.pct })), lessons: lessons.map(l => ({ id: l.id, title: l.title, domain: l.domain })), checkpointN: course.test.checkpointN, questions: QLESSON };

  // ---------- access ----------
  // Free set: the cheat sheet, the starter test, and the lessons below. Everything else needs entitlement.
  const FREE_SET = new Set();
  (function () { const f = course.free || {}; if (Array.isArray(f.lessons)) f.lessons.forEach(id => FREE_SET.add(id)); else if (typeof f.lessons === 'number') lessons.slice(0, f.lessons).forEach(l => FREE_SET.add(l.id)); })();
  const entitled = () => !!course.freeCourse || window.FRA_ENTITLED === true;
  const lessonLocked = id => !entitled() && !FREE_SET.has(id);
  const testsLocked = kind => !entitled() && kind !== 'starter';
  function paywall(what) {
    const btn = course.upgradeUrl ? `<a class="btn primary" href="${esc(course.upgradeUrl)}">Unlock the full course</a>` : `<button class="btn primary" data-act="upgrade">Unlock the full course</button>`;
    return `<div class="card lift stack paywall"><div class="eyebrow">Full course</div><h3>${esc(what)} is part of the full ${esc(course.name)} course.</h3><p class="ink2">The cheat sheet, the starter test, and the first ${FREE_SET.size} lessons are free. The full course adds every lesson, the ${EXAM_N}-question test, retraining, practice tests, and drills.</p><div class="row">${btn}<button class="btn ghost" data-act="go" data-arg="course">See the free lessons</button></div></div>`;
  }

  // ---------- utilities ----------
  const $ = (sel, root) => (root || document).querySelector(sel);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pct = (c, t) => t ? Math.round(100 * c / t) : 0;
  const fmtDate = ts => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const letters = ['A', 'B', 'C', 'D'];
  // ---------- acronyms ----------
  // FRA.acronyms: { KEY: { full, tip, more } }. Every key found in tutorial and cheat sheet text becomes a hover link
  // (tooltip: full + tip) that opens the deeper explanation on click. Whole words only, plurals allowed, longest key wins.
  // Never applied inside {{code}} spans or fenced blocks, and never to question text.
  const ACR = FRA.acronyms || {};
  const ACR_KEYS = Object.keys(ACR).filter(k => ACR[k] && ACR[k].full).sort((a, b) => b.length - a.length || a.localeCompare(b));
  const ACR_RE = ACR_KEYS.length ? new RegExp('(^|[^A-Za-z0-9_])(' + ACR_KEYS.map(k => k.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&')).join('|') + ')(s|es)?(?![A-Za-z0-9_])', 'g') : null;
  // An entry may carry a second meaning (alt: { full, tip, more, when }) that applies when the text around the acronym
  // matches when: STP is Spanning Tree Protocol in a switching paragraph and shielded twisted pair in a cabling one.
  ACR_KEYS.forEach(k => { const alt = ACR[k].alt; if (!alt) return; const w = alt.when; alt.when = typeof w === 'string' ? new RegExp(w, 'i') : w && w.source ? new RegExp(w.source, w.flags.replace('g', '')) : null; });
  const acrSense = (key, text, at) => { const alt = ACR[key].alt; return alt && alt.when && alt.when.test(text.slice(Math.max(0, at - 160), at + 160)) ? 1 : 0; };
  const acrEntry = (key, sense) => { const a = ACR[key]; return a && String(sense) === '1' && a.alt ? a.alt : a; };
  const acrWrap = html => !ACR_RE ? html : html.split(/(<code>[\s\S]*?<\/code>)/).map(part => part.startsWith('<code>') ? part
    : part.replace(ACR_RE, (m, pre, key, pl, at) => `${pre}<span class="acr" data-act="acr" data-arg="${key}" data-sense="${acrSense(key, part, at + pre.length)}" role="button" tabindex="0">${key}${pl || ''}</span>`)).join('');
  const inline = s => acrWrap(esc(s).replace(/\{\{(.+?)\}\}/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'));
  const lit = s => acrWrap(esc(s));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // A fenced block whose lines sit in columns (text runs split by 2+ spaces) renders as a table, so it wraps
  // on a narrow screen instead of clipping; anything else, such as a diagram or a worked layout, stays
  // preformatted. Each text run goes to the right-most column whose header starts at or left of it (2
  // characters of slack), never left of the run before it; a line with an empty first column continues the
  // row above; a run past the last column means it is not a table.
  function mdTable(lines) {
    const rows = lines.filter(l => l.trim() && !/^[\s=-]+$/.test(l));
    if (rows.length < 2 || rows.some(l => /-->|<--|<==|==>|[|+]-{2,}|-{4,}|^\s*[|\u2502]|\S--|--\S/.test(l))) return '';
    const runs = l => { const out = []; const re = /\S+(?: \S+)*/g; let m; while ((m = re.exec(l))) out.push({ at: m.index, text: m[0] }); return out; };
    const hr = runs(rows[0]);
    if (hr.length < 2) return '';
    const starts = (hr[0].at >= 4 ? [0] : []).concat(hr.map(r => r.at)); const n = starts.length;
    const place = l => {
      const cells = Array(n).fill(''); let col = -1;
      for (const r of runs(l)) {
        let c = 0; for (let i = 0; i < n; i++) if (starts[i] <= r.at + 2) c = i;
        c = Math.max(c, col + 1); if (c >= n) return null;
        cells[c] = r.text; col = c;
      }
      return cells;
    };
    const grid = [];
    for (const l of rows) {
      const c = place(l); if (!c) return '';
      if (!c[0] && grid.length > 1) grid[grid.length - 1] = grid[grid.length - 1].map((x, i) => c[i] ? (x ? x + ' ' + c[i] : c[i]) : x);
      else grid.push(c);
    }
    if (grid.length < 2 || !grid.slice(1).some(r => r[0])) return '';
    // The first line is a header only when it reads like one: short labels, no list punctuation, no figures.
    const isHead = grid[0].every(c => !c || (!/[,;:=]/.test(c) && !/^\d/.test(c) && c.split(' ').length <= 8));
    // Cells are literal text, as the preformatted block was: escaped, acronyms linked, no ** or {{ }} markup.
    const tr = (r, tag) => `<tr>${r.map(c => `<${tag}>${lit(c)}</${tag}>`).join('')}</tr>`;
    const body = isHead ? grid.slice(1) : grid;
    return `<div class="table-wrap"><table class="cs-table md-table">${isHead ? `<thead>${tr(grid[0], 'th')}</thead>` : ''}<tbody>${body.map(r => tr(r, 'td')).join('')}</tbody></table></div>`;
  }
  function renderBody(md) {
    const lines = md.split('\n'); let html = ''; let list = []; let olist = []; let pre = null;
    const flush = () => {
      if (list.length) { html += '<ul>' + list.map(li => `<li>${inline(li)}</li>`).join('') + '</ul>'; list = []; }
      if (olist.length) { html += '<ol>' + olist.map(li => `<li>${inline(li)}</li>`).join('') + '</ol>'; olist = []; }
    };
    for (const raw of lines) {
      if (pre !== null) { if (raw.trim().startsWith('```')) { html += mdTable(pre) || `<pre>${esc(pre.join('\n'))}</pre>`; pre = null; } else pre.push(raw); continue; }
      const line = raw.trim();
      if (line.startsWith('```')) { flush(); pre = []; continue; }
      if (!line) { flush(); continue; }
      if (line.startsWith('## ')) { flush(); html += `<h3>${inline(line.slice(3))}</h3>`; }
      else if (line.startsWith('- ')) { if (olist.length) flush(); list.push(line.slice(2)); }
      else if (/^\d+\. /.test(line)) { if (list.length) flush(); olist.push(line.replace(/^\d+\. /, '')); }
      else if (line.startsWith('> ')) { flush(); html += `<div class="tip">${inline(line.slice(2))}</div>`; }
      else { flush(); html += `<p>${inline(line)}</p>`; }
    }
    if (pre !== null) html += mdTable(pre) || `<pre>${esc(pre.join('\n'))}</pre>`;
    flush(); return html;
  }

  // ---------- state ----------
  function fresh() {
    return { v: 3, course: course.id, view: { name: 'cheatsheet', arg: 'intro' }, lessons: {}, qstats: {}, topics: {}, exams: [], passes: 0, official: null, plan: null, path: null, pathAt: 0, active: null, settings: { timer: true }, feedback: [], ratings: {}, seen: {}, labs: {}, pbqs: {}, certAt: 0, settingsAt: 0, touchedAt: 0, created: Date.now() };
  }
  // The pass rule lives in one fold (engine/merge.js). Recomputing on load migrates blobs saved
  // under the old streak rule (passStreak goes; passes and official come from the exam log) and
  // makes a stale stored count impossible. Never throws: a blob the fold cannot read keeps its
  // stored fields.
  function adoptRule(s) {
    try {
      const r = FRAMerge.recomputeQualification(Array.isArray(s.exams) ? s.exams : [], RULE_OPTS());
      s.passes = r.passes; s.official = r.official;
    } catch (e) { s.passes = s.passes || 0; }
    delete s.passStreak;
    return s;
  }
  // The additive progress maps (labs, pbqs) arrive missing from a blob saved before the feature
  // existed, and as a non-object from a hand-edited stored blob. Object.assign(fresh(), s) copies
  // either straight over the default, so guard them here, where every migration passes, and the
  // accessors can assume a map.
  function guardMaps(s) {
    if (!s.labs || typeof s.labs !== 'object') s.labs = {};
    if (!s.pbqs || typeof s.pbqs !== 'object') s.pbqs = {};
    return s;
  }
  let S = load();
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) { const s = JSON.parse(raw); if (s && s.v === 3) return adoptRule(guardMaps(Object.assign(fresh(), s))); }
      for (const key of (course.legacyStoreKeys || [])) {
        const old = localStorage.getItem(key);
        if (old) { const s = JSON.parse(old); if (s && s.v === 2) return adoptRule(guardMaps(Object.assign(fresh(), s, { v: 3, course: course.id }))); }
      }
    } catch (e) { /* storage unavailable */ }
    return fresh();
  }
  function save() { S.touchedAt = Date.now(); try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } if (window.FRASync) FRASync.schedulePush(); }

  // Stamp "settings were genuinely changed", as distinct from touchedAt, which save()
  // sets on every call and therefore means "last opened". merge.js merges settings on
  // this. Call it ONLY from real user-driven settings changes.
  function markSettingsChanged() { S.settingsAt = Date.now(); }
  // Same idea for the path choice: stamped only where path genuinely changes, so the merge
  // resolves it on "last changed", never on touchedAt's "last opened".
  function markPathChanged() { S.pathAt = Date.now(); }

  // Progress set aside when a different account signed in on this browser lives under
  // STORE_KEY + '.stash.<ms>'. Bounded per course so a shared machine cannot grow
  // localStorage one full blob per account switch toward the origin quota.
  const STASH_KEEP = 5;
  const STASH_PREFIX = STORE_KEY + '.stash.';
  let stashSeq = 0;   // disambiguates two stashes taken in the same millisecond
  function stashKeys() {
    const keys = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(STASH_PREFIX) === 0) keys.push(k); } } catch (e) { /* ignore */ }
    // Oldest first: the suffix is the ms the stash was taken.
    return keys.sort((x, y) => (parseInt(x.slice(STASH_PREFIX.length), 10) || 0) - (parseInt(y.slice(STASH_PREFIX.length), 10) || 0));
  }
  function pruneStashes() {
    const keys = stashKeys();
    for (let i = 0; i < keys.length - STASH_KEEP; i++) { try { localStorage.removeItem(keys[i]); } catch (e) { /* ignore */ } }
  }

  // lastScore/lastAt: the most recent checkpoint, pass or fail (retraining scores and the strength chart read them).
  const lstat = id => S.lessons[id] || (S.lessons[id] = { status: 'new', best: 0, attempts: 0, passedAt: 0, lastScore: 0, lastAt: 0 });
  // drilledAt: when a drill on the topic last reached three correct in a row (completes a retraining entry).
  const tstat = id => S.topics[id] || (S.topics[id] = { hist: [], attempts: 0, correct: 0, streak: 0, last: 0, drilledAt: 0 });
  const qstat = id => S.qstats[id] || (S.qstats[id] = { seen: 0, correct: 0, wrong: 0, last: 0 });
  // Lab progress: values typed or recorded per task, which are right so far, and done once all are.
  const labStat = id => S.labs[id] || (S.labs[id] = { done: false, at: 0, values: {}, ok: {} });
  const labDone = id => !!(S.labs[id] && S.labs[id].done);
  const labsDoneCount = () => labIds.filter(labDone).length;
  // PBQ progress: best score and done flag per PBQ, task scores from the last Check.
  const PBQS = FRA.pbqs || {}; const pbqIds = Object.keys(PBQS);
  const pbqStat = id => S.pbqs[id] || (S.pbqs[id] = { best: 0, done: false, at: 0, tasks: {} });
  const pbqDone = id => !!(S.pbqs[id] && S.pbqs[id].done);
  const pbqsDoneCount = () => pbqIds.filter(pbqDone).length;
  const labOfView = () => { const l = S.view.name === 'lesson' ? L[S.view.arg] : null; return l && l.lab ? LABS[l.lab] : null; };
  function checkLab(lab, t, value) {
    let ok;
    if (t.kind === 'reading') { const n = Number(value); ok = Number.isFinite(n) && n >= t.expect[0] && n <= t.expect[1]; if (Number.isFinite(n)) value = n; }
    else if (t.kind === 'verdict') ok = value === t.expect;
    else ok = Number(value) === Number(t.expect);
    const ls = labStat(lab.id); ls.values[t.id] = value; ls.ok[t.id] = ok; ls.at = Date.now();
    if (!ls.done && lab.tasks.every(x => ls.ok[x.id] === true)) { ls.done = true; save(); if (window.FRASync) FRASync.pushNow(); toast('Lab done'); }
    else save();
    return ok;
  }
  // Checkpoint credit: every correct answer counts. Checkpoints ask no sureness; only the starter test does.
  const cpScore = s => s.answers.filter(a => a.correct).length;

  // Priority points. Wrong and confident is the most dangerous state; right but unsure is probably a guess.
  function points(correct, conf) {
    if (!correct) return conf >= 4 ? 4 : 3;
    if (conf <= 2) return 2;
    if (conf === 3) return 1;
    return 0;
  }
  const kindOf = (correct, conf) => !correct ? (conf >= 4 ? 'wrong-confident' : 'wrong') : (conf <= 2 ? 'guess' : conf === 3 ? 'shaky' : 'solid');
  const KIND_LABEL = { 'wrong-confident': 'Wrong and confident', wrong: 'Wrong', guess: 'Right, but a guess', shaky: 'Right, fairly sure', solid: 'Right and confident' };
  function topicPriority(id) { const t = S.topics[id]; if (!t) return 0; return t.hist.reduce((a, b) => a + b, 0); }
  function topicMastered(id) { const t = S.topics[id]; if (!t) return false; return t.streak >= 3 || (t.attempts >= 3 && topicPriority(id) === 0); }

  function recordAnswer(q, choice, conf) {
    const correct = choice === q.c;
    const p = points(correct, conf);
    if (!q.gen) { const qs = qstat(q.id); qs.seen++; qs[correct ? 'correct' : 'wrong']++; qs.last = Date.now(); }
    const t = tstat(q.t); t.attempts++; if (correct) t.correct++; t.hist.push(p); if (t.hist.length > 8) t.hist.shift();
    t.streak = (correct && conf >= 4) ? t.streak + 1 : 0; t.last = Date.now();
    return { correct, p };
  }

  // ---------- question selection ----------
  function leastSeen(pool, used) {
    const cands = pool.filter(q => !used.has(q.id));
    if (!cands.length) return null;
    const scored = shuffle(cands).map(q => ({ q, s: (S.qstats[q.id] || { seen: 0, last: 0 }) }));
    scored.sort((a, b) => a.s.seen - b.s.seen || a.s.last - b.s.last);
    return scored[0].q;
  }
  function pickForLesson(lessonId, n, used, genShare) {
    const out = []; const pool = byLesson[lessonId] || [];
    used = used || new Set();
    for (let i = 0; i < n * 3 && out.length < n; i++) {
      let q = null;
      if (gens[lessonId] && Math.random() < (genShare == null ? 0.35 : genShare)) q = FRA.generate(lessonId);
      else q = leastSeen(pool, used);
      if (!q && gens[lessonId]) q = FRA.generate(lessonId);
      if (!q) break;
      used.add(q.id); out.push(q);
    }
    return out;
  }
  function buildExam(quotas) {
    const items = []; const used = new Set();
    for (const d of TESTED_IDS) {
      const quota = quotas ? (quotas[d] || 0) : DOMAINS[d].quota; const ls = shuffle(lessonsByDomain[d]); let i = 0, guard = 0; const target = items.length + quota;
      while (items.length < target && guard < 400 + quota * 8) {
        const l = ls[i % ls.length]; i++; guard++;
        let q = null;
        if (gens[l.id] && Math.random() < 0.3) q = FRA.generate(l.id);
        else q = leastSeen(byLesson[l.id] || [], used);
        if (!q) continue;
        used.add(q.id); items.push(q);
      }
    }
    return shuffle(items);
  }
  function buildStarter() {
    const items = []; const used = new Set();
    for (const d of TESTED_IDS) {
      const picks = shuffle(STARTER_POOL[d] || lessonsByDomain[d].map(l => l.id)).slice(0, T.starterPerDomain);
      for (const lid of picks) {
        let q = (gens[lid] && Math.random() < 0.5) ? FRA.generate(lid) : leastSeen(byLesson[lid] || [], used);
        if (!q) q = leastSeen(byLesson[lid] || [], new Set());
        if (q) { used.add(q.id); items.push(q); }
      }
    }
    return shuffle(items);
  }
  // PBQs for an official-format test: by domain weight, avoiding the ones the last official attempt
  // used when enough exist, and never more tasks than the exam has questions (count).
  function pickPbqs(n, count) {
    const last = S.exams.slice().reverse().find(e => e.setup && e.setup.mode === 'standard'); const used = new Set(((last && last.pbqs) || []));
    const pool = shuffle(pbqIds.filter(id => !used.has(id))).concat(shuffle(pbqIds.filter(id => used.has(id))));
    const weights = pctWeights(); const byD = {}; pool.forEach(id => { (byD[PBQS[id].domain] = byD[PBQS[id].domain] || []).push(id); });
    const want = apportion(Math.min(n, pbqIds.length), weights); const out = [];
    TESTED_IDS.forEach(d => { (byD[d] || []).slice(0, want[d] || 0).forEach(id => out.push(id)); });
    let k = 0; while (out.length < Math.min(n, pbqIds.length) && k < pool.length) { if (!out.includes(pool[k])) out.push(pool[k]); k++; }
    // The weights choose the domains, but the apportionment is deterministic, so a used PBQ in a
    // high-weight domain would come back every attempt while an unused one in a low-weight domain
    // never appeared. Any pick the last attempt used gives its slot to an unused PBQ from anywhere
    // in the pool, so the avoidance holds across the whole pool while an unused one is left.
    const spare = shuffle(pbqIds.filter(id => !used.has(id) && out.indexOf(id) < 0));
    for (let i = 0; i < out.length && spare.length; i++) if (used.has(out[i])) out[i] = spare.shift();
    const picks = out.slice(0, n);
    // Every task takes a question's place, so a pack whose PBQs carry more tasks than the exam has
    // questions loses picks here rather than growing the test past the count it advertises.
    if (!(count > 0)) return picks;
    const fit = []; let tasks = 0;
    picks.forEach(id => { const len = PBQS[id].tasks.length; if (tasks + len <= count) { fit.push(id); tasks += len; } });
    return fit;
  }
  // Each PBQ task counts as one question, so the tasks come out of the question quotas one for one:
  // out of their own PBQ's domain first, then off the largest remaining quota when a domain holds
  // fewer questions than the PBQ has tasks. Either way the test keeps the exam's question count.
  function cutQuotas(quotas, picks) {
    const cut = {}; picks.forEach(id => { const p = PBQS[id]; cut[p.domain] = (cut[p.domain] || 0) + p.tasks.length; });
    const q2 = Object.assign({}, quotas || {}); let over = 0;
    TESTED_IDS.forEach(d => { const base = quotas ? (quotas[d] || 0) : DOMAINS[d].quota; const take = Math.min(base, cut[d] || 0); q2[d] = base - take; over += (cut[d] || 0) - take; });
    let guard = 0;
    while (over > 0 && guard++ < 1000) { const d = TESTED_IDS.filter(x => q2[x] > 0).sort((x, y) => q2[y] - q2[x] || DOMAINS[y].pct - DOMAINS[x].pct)[0]; if (d == null) break; q2[d]--; over--; }
    return q2;
  }
  // ---------- test setup (standard = the real exam's format; custom = the learner's own count, time limit, and domain mix) ----------
  const REAL_N = (course.exam && course.exam.questions) || EXAM_N, REAL_MIN = (course.exam && course.exam.minutes) || EXAM_MINUTES;
  const MAX_N = Math.max(50, bank.length);
  const clampN = n => Math.min(MAX_N, Math.max(5, parseInt(n, 10) || EXAM_N));
  const clampMin = m => { const v = parseInt(m, 10); return isNaN(v) ? EXAM_MINUTES : Math.min(600, Math.max(0, v)); };
  function pctWeights() { const w = {}; TESTED_IDS.forEach(d => { w[d] = DOMAINS[d].pct; }); return w; }
  function defaultSetup() { return { n: EXAM_N, minutes: EXAM_MINUTES, weights: pctWeights() }; }
  function currentSetup() {
    const s = S.settings.testSetup; if (!s) return defaultSetup();
    const weights = pctWeights(); TESTED_IDS.forEach(d => { if (s.weights && s.weights[d] != null) weights[d] = Math.max(0, Number(s.weights[d]) || 0); });
    return { n: clampN(s.n), minutes: clampMin(s.minutes), weights };
  }
  // Largest-remainder apportionment of n questions across domains by relative weight. Zero weight excludes a domain.
  function apportion(n, weights) {
    let w = {}; let total = 0; TESTED_IDS.forEach(d => { w[d] = Math.max(0, Number(weights && weights[d]) || 0); total += w[d]; });
    if (!total) { w = pctWeights(); total = TESTED_IDS.reduce((a, d) => a + w[d], 0); }
    const q = {}; let assigned = 0; const rem = [];
    TESTED_IDS.forEach(d => { const raw = n * w[d] / total; q[d] = Math.floor(raw); assigned += q[d]; rem.push({ d, r: raw - q[d] }); });
    rem.sort((a, b) => b.r - a.r || DOMAINS[b.d].pct - DOMAINS[a.d].pct);
    for (let i = 0; assigned < n && i < rem.length; i++) if (w[rem[i].d] > 0) { q[rem[i].d]++; assigned++; }
    let guard = 0; while (assigned < n && guard++ < 1000) for (const d of TESTED_IDS) { if (assigned >= n) break; if (w[d] > 0) { q[d]++; assigned++; } }
    return q;
  }
  function setupPreview(s) {
    const q = apportion(s.n, s.weights); const total = TESTED_IDS.reduce((a, d) => a + q[d], 0);
    return `${total} questions: ${TESTED_IDS.filter(d => q[d]).map(d => `${q[d]} ${DOMAINS[d].short}`).join(', ')}. ${s.minutes ? `${s.minutes}-minute time limit.` : 'No time limit.'}`;
  }
  function readSetupFromForm() {
    const nEl = $('#su-n'), mEl = $('#su-min'); if (!nEl || !mEl) return null;
    const weights = {}; document.querySelectorAll('.su-w').forEach(el => { weights[el.dataset.d] = Math.max(0, parseInt(el.value, 10) || 0); });
    const s = { n: clampN(nEl.value), minutes: clampMin(mEl.value), weights }; S.settings.testSetup = s; markSettingsChanged(); save(); return currentSetup();
  }
  const slim = q => q.gen ? q : q.id; // generated questions stored inline, bank questions by id
  const fat = x => typeof x === 'string' ? Q[x] : x;
  // A test item that is a PBQ rather than a question: { pbq: id }. fat() hands it back untouched.
  const isPbqItem = x => !!(x && typeof x === 'object' && x.pbq);
  // What an item is worth in questions: a PBQ's tasks each count as one, so a test's question count
  // is not its item count. qCount totals the first n items, which is what the counter, the progress
  // meter, and the answered-so-far line all count.
  const itemQs = x => isPbqItem(x) ? ((PBQS[x.pbq] && PBQS[x.pbq].tasks.length) || 1) : 1;
  const qCount = (items, n) => items.slice(0, n).reduce((a, x) => a + itemQs(x), 0);
  // The learner's answer for a stored record, by option text. Answer keys get rebalanced between builds, so an index
  // saved by an older build can point at a different option today; records store the text (pick) and are matched by it.
  // Older records without it fall back to the index, except where that index now lands on the correct answer of a
  // question marked wrong, which cannot be what the learner chose.
  function pickText(q, r, wrong) {
    if (r.pick != null) { const i = q.a.indexOf(r.pick); return i >= 0 ? `${letters[i]}. ${esc(q.a[i])}` : esc(r.pick); }
    if (!(r.choice >= 0)) return null;
    if (wrong && r.choice === q.c) return 'a different option (the answer choices have been reordered since this test)';
    return `${letters[r.choice]}. ${esc(q.a[r.choice])}`;
  }

  // ---------- plan (personalized tutorial) ----------
  function planFromStarter(rec, examIdx) {
    const entries = {}; const domPts = {}; const domCount = {}; TESTED_IDS.forEach(d => { domPts[d] = 0; domCount[d] = 0; });
    const add = (id, reason) => { if (!L[id]) return; (entries[id] = entries[id] || { id, reasons: [] }).reasons.push(reason); };
    rec.review.forEach(r => {
      const q = fat(r.q); if (!q) return; const d = L[q.t].domain; const p = points(r.correct, r.conf); domPts[d] += p; domCount[d]++;
      const k = kindOf(r.correct, r.conf);
      if (p >= 2) add(q.t, { kind: k, q: r.q, choice: r.choice, pick: r.pick, conf: r.conf, source: 'starter' });
    });
    const depth = {};
    for (const d of TESTED_IDS) {
      if (domPts[d] >= REBUILD_PTS) { depth[d] = 'rebuild'; lessonsByDomain[d].forEach(l => add(l.id, { kind: 'domain', level: 'rebuild', d, pts: domPts[d] })); }
      else if (domPts[d] >= 3) { depth[d] = 'core'; CORE[d].forEach(id => add(id, { kind: 'domain', level: 'core', d, pts: domPts[d] })); }
      else depth[d] = domPts[d] > 0 ? 'light' : 'solid';
    }
    const list = Object.values(entries).sort((a, b) => L[a.id].index - L[b.id].index);
    return { source: 'starter', examIdx, createdAt: Date.now(), lessons: list, domPts, depth };
  }
  // ---------- retraining paths ----------
  // Every entry in a plan built from a test carries a mode: drill (refresher, then questions until
  // three in a row), lesson (the lesson and its checkpoint), or deep (the lesson with its deeper
  // explanation open, then the checkpoint). The mode is suggested from the score below and the
  // learner can change it per entry or for the whole plan. Entries saved before modes existed
  // read as lesson.
  const MODES = ['drill', 'lesson', 'deep'];
  const MODE_LABEL = { drill: 'Drill', lesson: 'Lesson', deep: 'Extended lesson' };
  const MODE_SHORT = { drill: 'Drill', lesson: 'Lesson', deep: 'Extended' };
  const PRESET_LABEL = { suggested: 'Suggested', drill: 'All drills', lesson: 'All lessons', deep: 'All extended', custom: 'Custom' };
  const modeOf = e => (e && MODES.includes(e.mode)) ? e.mode : 'lesson';
  const suggestMode = score => score <= 1 ? 'drill' : score < 2.5 ? 'lesson' : 'deep';
  // The score behind the suggestion: misses on this test count 1 each, misses on the previous
  // non-starter test 0.5 each, and each wrong answer on the topic's most recent checkpoint since
  // that previous test 0.5. A snapshot taken when the test is scored; the starter never counts.
  function retrainWhy(topic, rec, prev) {
    const missesIn = r => ((r && r.review) || []).filter(x => !x.correct && (fat(x.q) || {}).t === topic).length;
    const here = missesIn(rec), before = prev ? missesIn(prev) : 0;
    const ls = S.lessons[topic]; const since = prev ? prev.date : 0;
    const cpWrong = ls && ls.lastAt > since && ls.lastAt < rec.date ? Math.max(0, CHECKPOINT_N - (ls.lastScore || 0)) : 0;
    return { here, before, cpWrong, score: here + 0.5 * before + 0.5 * cpWrong };
  }
  // The chip to show pressed: the preset the learner last chose while the modes still match it, else Custom.
  function presetOf(plan) {
    const list = (plan && plan.lessons) || []; const p = (plan && plan.preset) || 'suggested';
    const matches = list.every(e => modeOf(e) === (p === 'suggested' ? (e.suggested || 'lesson') : p));
    return matches ? p : 'custom';
  }
  // Every in-place edit of the plan stamps changedAt: merge.js resolves two devices' twins of the
  // same plan (same createdAt) on it, so a mode chosen on one device reaches the other.
  function applyPreset(plan, p) { plan.lessons.forEach(e => { e.mode = p === 'suggested' ? (e.suggested || 'lesson') : p; }); plan.preset = p; plan.changedAt = Date.now(); }
  // Open a retraining entry the way its mode says: a plan-flagged single-topic drill session, the
  // lesson, or the lesson with its deeper explanation expanded.
  function openEntry(en) {
    if (!en || !L[en.id]) return;
    const m = modeOf(en);
    if (m === 'drill') { if (S.active && S.active.kind !== 'checkpoint' && S.active.kind !== 'train' && !confirm('You have an unfinished test. Discard it and drill instead?')) return; startTrain([en.id], { plan: true }); return; }
    if (S.active && S.active.kind === 'checkpoint' && S.active.lesson !== en.id) S.active = null;
    deepAuto = m === 'deep' ? en.id : null; deepOpen = m === 'deep' ? en.id : null; railOpen = false;
    go('lesson', en.id);
  }
  const deepMinutesCache = {};
  function deepMinutes(id) { if (deepMinutesCache[id] == null) { const d = FRA.deep && FRA.deep[id]; deepMinutesCache[id] = d ? Math.ceil(String(d).split(/\s+/).length / 200) : 0; } return deepMinutesCache[id]; }
  function entryMinutes(e) { const m = modeOf(e); const l = L[e.id]; const base = ((l && l.minutes) || 6) + 3; return m === 'drill' ? 5 : m === 'deep' ? base + deepMinutes(e.id) : base; }
  function planFromTest(rec, examIdx) {
    const entries = {}; const pts = {};
    rec.review.forEach(r => {
      const q = fat(r.q); if (!q) return; const p = points(r.correct, r.conf); pts[q.t] = (pts[q.t] || 0) + p;
      if (p >= 2) { (entries[q.t] = entries[q.t] || { id: q.t, reasons: [] }).reasons.push({ kind: kindOf(r.correct, r.conf), q: r.q, choice: r.choice, pick: r.pick, conf: rec.noConf ? null : r.conf, source: 'test' }); }
    });
    const prevIdx = FRAStrength.windowOf(S.exams, examIdx).previousIdx; const prev = prevIdx >= 0 ? S.exams[prevIdx] : null;
    const list = Object.values(entries).filter(e => (pts[e.id] || 0) >= 2);
    list.forEach(e => { const w = retrainWhy(e.id, rec, prev); e.score = w.score; e.why = { here: w.here, before: w.before, cpWrong: w.cpWrong }; e.suggested = suggestMode(w.score); e.mode = e.suggested; });
    list.sort((a, b) => (b.score - a.score) || (DOMAINS[L[b.id].domain].pct - DOMAINS[L[a.id].domain].pct) || (L[a.id].index - L[b.id].index));
    const now = Date.now();
    return { source: 'test', examIdx, createdAt: now, changedAt: now, lessons: list, preset: 'suggested' };
  }
  // Path choice after the starter test: the tailored plan, or every lesson in course order. Entries tied to a missed or
  // guessed question keep their reasons either way, so those lessons still open with the learner's answer.
  function applyScope(plan, scope) {
    if (scope === 'full') { const have = {}; plan.lessons.forEach(e => { have[e.id] = e; }); plan.lessons = lessons.map(l => have[l.id] || { id: l.id, reasons: [{ kind: 'all' }] }); }
    plan.scope = scope; return plan;
  }
  function choosePath(scope, idx) {
    const rec = S.exams[idx]; if (!rec || rec.kind !== 'starter') return;
    const createdAt = S.plan && S.plan.examIdx === idx ? S.plan.createdAt : Date.now();
    const plan = applyScope(planFromStarter(rec, idx), scope); plan.createdAt = createdAt; plan.changedAt = Date.now();
    S.plan = plan.lessons.length ? plan : null; S.path = { examIdx: idx, scope }; markPathChanged(); save();
  }
  const lastStarterIdx = () => { for (let i = S.exams.length - 1; i >= 0; i--) if (S.exams[i].kind === 'starter') return i; return -1; };
  const fullCourseMinutes = () => planMinutes(lessons.map(l => ({ id: l.id })));
  const planEntry = id => S.plan ? S.plan.lessons.find(e => e.id === id) : null;
  // An entry is done when its checkpoint passed after the plan was made OR its topic was drilled to
  // three in a row after the plan was made, whatever its mode (the mode only decides what opens).
  // engine/summary.js mirrors this for the account page.
  const planDone = id => { if (!S.plan) return false; const at = S.plan.createdAt; const ls = S.lessons[id]; const t = S.topics[id]; return !!((ls && ls.status === 'passed' && ls.passedAt >= at) || (t && t.drilledAt > 0 && t.drilledAt >= at)); };
  const planRemaining = () => S.plan ? S.plan.lessons.filter(e => !planDone(e.id)) : [];
  const planMinutes = list => list.reduce((a, e) => a + entryMinutes(e), 0);

  // ---------- stage ----------
  function stage() {
    if (!S.exams.some(e => e.kind === 'starter')) return 'starter';
    if (S.plan && planRemaining().length) return S.plan.source === 'starter' ? 'tutorial' : 'retrain';
    if (S.official) return 'ready';                     // permanent once earned
    if (S.passes >= PASSES_NEEDED) return 'official';
    if (!S.exams.some(e => e.kind === 'full' || e.kind === 'practice')) return 'fulltest';
    return 'practice';
  }
  // The final gate: once enough of the last few tests pass, one test in the real exam's format, within its time limit, at the real exam's passing score.
  const STAGE_LABEL = { starter: 'Starter test', tutorial: 'Initial tutorial', fulltest: `${EXAM_N}-question test`, retrain: 'Retraining', practice: 'Practice tests', official: 'Official-format test', ready: 'Ready' };

  function lastExam(kind) { for (let i = S.exams.length - 1; i >= 0; i--) if (!kind || S.exams[i].kind === kind) return S.exams[i]; return null; }
  function weakTopics() {
    return TESTED_LESSONS.map(l => ({ l, p: topicPriority(l.id) })).filter(x => x.p > 0 && !topicMastered(x.l.id))
      .sort((a, b) => b.p - a.p || DOMAINS[b.l.domain].pct - DOMAINS[a.l.domain].pct).map(x => x.l.id);
  }
  function readiness() {
    const ex = S.exams.filter(e => e.kind === 'practice' || e.kind === 'full').slice(-3);
    const examPart = ex.length ? ex.reduce((a, e) => a + e.pct, 0) / ex.length : 0;
    const touched = TESTED_LESSONS.filter(l => (S.topics[l.id] || { attempts: 0 }).attempts > 0);
    const mastered = TESTED_LESSONS.filter(l => topicMastered(l.id)).length;
    const masteryPart = touched.length ? 100 * mastered / TESTED_LESSONS.length : 0;
    const streakPart = 100 * Math.min(S.passes, PASSES_NEEDED) / PASSES_NEEDED;
    if (!ex.length && !touched.length) return 0;
    return Math.round(0.5 * examPart + 0.3 * masteryPart + 0.2 * streakPart);
  }
  function domainAccuracy(d) {
    let c = 0, t = 0;
    for (const l of lessonsByDomain[d]) { const ts = S.topics[l.id]; if (ts) { c += ts.correct; t += ts.attempts; } }
    return { c, t };
  }
  function nextAction() {
    if (S.active) return { label: S.active.kind === 'train' ? 'Resume drills' : S.active.kind === 'checkpoint' ? 'Resume the lesson checkpoint' : 'Resume your test', act: 'resume', arg: '' };
    const st = stage();
    if (st === 'starter') return { label: 'Take the 10-question starter test', act: 'start-exam', arg: 'starter', sub: 'Two questions from each exam domain, with a confidence rating on each. It builds your tutorial.' };
    if (st === 'retrain') { const rem = planRemaining(); const e0 = rem[0]; const l = L[e0.id]; const m = modeOf(e0); const p = presetOf(S.plan);
      return { label: `${m === 'drill' ? 'Drill' : m === 'deep' ? 'Extended lesson' : 'Continue retraining'}: ${l.title}`, act: 'retrain-open', arg: l.id, sub: `${plural(rem.length, 'topic')} left, about ${planMinutes(rem)} minutes. ${p === 'suggested' ? 'Suggested path' : p === 'custom' ? 'Your own path' : PRESET_LABEL[p]}; change it from the Tutorial tab.` }; }
    if (st === 'tutorial') { const rem = planRemaining(); const l = L[rem[0].id]; return { label: `${S.plan.scope === 'full' ? 'Continue the course' : 'Continue your tutorial'}: ${l.title}`, act: 'lesson', arg: l.id, sub: `${plural(rem.length, 'lesson')} left, about ${planMinutes(rem)} minutes.` }; }
    if (st === 'fulltest') return testsLocked('full') ? { label: `Unlock the full course to take the ${EXAM_N}-question test`, act: 'upgrade', arg: '' } : { label: `Take the ${EXAM_N}-question test`, act: 'start-exam', arg: 'full', sub: 'Weighted like the real exam. Your misses become the retraining tutorial.' };
    if (st === 'official') return testsLocked('full') ? { label: 'Unlock the full course for the official-format test', act: 'upgrade', arg: '' } : { label: `Take the official-format test: ${REAL_N} questions in ${REAL_MIN} minutes`, act: 'start-standard', arg: '', sub: `Timed like the real exam and weighted the same way. Score ${OFFICIAL_PCT}% or better, the real exam's passing score, within the time limit and you are cleared to book.` };
    if (st === 'ready' && CERT && certGate().ok) return { label: 'Print your certificate of completion', act: 'go', arg: 'certificate', sub: 'Every lesson passed, every lab done, and the official-format test passed.' };
    if (st === 'ready') return { label: 'See your readiness report', act: 'go', arg: 'ready' };
    if (testsLocked('practice')) return { label: 'Unlock the full course for practice tests', act: 'upgrade', arg: '' };
    return { label: 'Take a practice test', act: 'start-exam', arg: 'practice', sub: `${S.passes} of your last ${PASS_WINDOW} tests passed. Score ${PASS_PCT}% or better on ${PASSES_NEEDED} of your last ${PASS_WINDOW} to unlock the official-format test.` };
  }

  // ---------- rendering ----------
  const app = $('#app');
  let railOpen = false; let timerHandle = null; let toastHandle = null;
  let deepOpen = null; // lesson id whose deeper explanation is expanded
  let deepAuto = null; // lesson id whose deeper explanation was auto-expanded for an extended retraining entry (so Hide sticks)
  let fb = null; let fbReg = []; // open feedback form, and the questions rendered this pass (for flag buttons)
  let acrOpen = null; // { key, sense } of the acronym whose deeper explanation is open
  let syncStatus = 'idle'; // 'idle' | 'syncing' | 'offline' | 'error', set by FRASync's onStatus; painted by paintSyncBadge (Task 6)
  // Shared between the topbar template (so the dot is correct on the render right after
  // navigation, before any onStatus fires) and paintSyncBadge (for updates between renders).
  const SYNC_LABEL = { idle: 'Progress saved', syncing: 'Saving...', error: 'Not saved yet', offline: 'Offline' };
  const WELCOME_EXEMPT = ['course', 'lesson', 'progress', 'cheatsheet', 'feedback', 'certificate', 'pbq'];

  function toast(msg) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); } t.textContent = msg; clearTimeout(toastHandle); toastHandle = setTimeout(() => t.remove(), 2200); }
  function paintSyncBadge() {
    const el = $('#syncdot');
    if (!el) return;
    el.className = 'syncdot ' + syncStatus;
    el.title = SYNC_LABEL[syncStatus] || '';
  }
  function go(name, arg) { S.view = { name, arg }; save(); render(); window.scrollTo(0, 0); }

  // ---------- browser history ----------
  // Every view change gets a history entry whose hash names the view (#lesson/u3l2), so Back and Forward move within
  // the course instead of leaving it, and a reload or a shared link opens the view named in the hash.
  const HASH_VIEWS = ['home', 'tutorial', 'course', 'lesson', 'exam', 'results', 'train', 'progress', 'ready', 'cheatsheet', 'feedback', 'certificate', 'pbq'];
  const viewKey = v => v.name + (v.arg != null && v.arg !== '' ? '/' + v.arg : '');
  function viewFromHash(h) { const m = /^#([a-z]+)(?:\/([^\s#]+))?$/.exec(h || ''); if (!m || !HASH_VIEWS.includes(m[1])) return null; return m[2] != null ? { name: m[1], arg: decodeURIComponent(m[2]) } : { name: m[1] }; }
  let histKey = null;
  function syncHistory() {
    const v = S.view || { name: 'home' }; const key = viewKey(v); if (key === histKey) return;
    const method = histKey === null ? 'replaceState' : 'pushState'; histKey = key;
    try { history[method]({ view: v }, '', location.pathname + location.search + '#' + encodeURI(key)); } catch (e) { /* no history in this context */ }
  }
  try { history.scrollRestoration = 'manual'; } catch (e) { /* ignore */ }
  window.addEventListener('popstate', e => {
    const v = (e.state && e.state.view) || viewFromHash(location.hash) || { name: 'home' };
    histKey = viewKey(v); S.view = v; save(); render(); window.scrollTo(0, 0);
  });

  function render() { paint(); syncHistory(); }
  function paint() {
    const v = S.view || { name: 'home' };
    // A course without a certificate has no certificate view: #certificate lands on Progress, and
    // syncHistory then writes #progress so the hash never names a view that is not on screen.
    if (v.name === 'certificate' && !CERT) { S.view = { name: 'progress' }; return paint(); }
    fbReg = []; acrHide();
    if (stage() === 'starter' && !S.active && !WELCOME_EXEMPT.includes(v.name)) { app.innerHTML = viewWelcome() + fbModal() + acrModal(); return; }
    let main = '';
    switch (v.name) {
      case 'home': main = viewHome(); break;
      case 'tutorial': main = viewTutorial(); break;
      case 'course': main = viewCourse(); break;
      case 'lesson': main = viewLesson(v.arg); break;
      case 'exam': main = viewExam(); break;
      case 'results': main = viewResults(v.arg); break;
      case 'train': main = viewTrain(); break;
      case 'pbq': main = viewPbq(v.arg); break;
      case 'progress': main = viewProgress(); break;
      case 'ready': main = viewReady(); break;
      case 'cheatsheet': main = viewCheatsheet(); break;
      case 'feedback': main = viewFeedback(); break;
      case 'certificate': main = viewCertificate(); break;
      default: main = viewHome();
    }
    const r = readiness();
    app.innerHTML = `
      <div class="shell">
        <header class="topbar">
          <button class="rail-toggle" data-act="toggle-rail" aria-label="Toggle lesson outline">Units</button>
          ${course.catalogUrl ? `<a class="brand site" href="${esc(course.catalogUrl)}" title="${esc(course.brand)}: all courses"><span class="mark">FR</span></a>` : ''}
          <button class="brand" data-act="go" data-arg="home"><span class="mark">${esc(course.short)}</span><span class="name">${esc(course.name)}</span></button>
          ${acctHtml()}
          <nav class="nav">
            ${navBtn('home', 'Home')}${navBtn('tutorial', 'Tutorial')}${navBtn('exam', 'Tests')}${navBtn('train', 'Drills')}${pbqIds.length ? navBtn('pbq', 'PBQs') : ''}${navBtn('cheatsheet', 'Cheat sheet')}${flashLink('Flashcards')}${navBtn('progress', 'Progress')}${navBtn('feedback', 'Feedback')}${course.catalogUrl ? `<a href="${esc(course.catalogUrl)}" title="${esc(course.brand)}">All courses</a><a href="${esc(course.catalogUrl)}serviceforge/" title="ServiceForge: the troubleshooting knowledge base for biomed technicians">ServiceForge</a>` : ''}
          </nav>
          <div class="readiness" title="Readiness estimate: recent test scores, mastered topics, and recent passes">
            <span class="eyebrow">Readiness</span>
            <div class="meter ${r >= PASS_PCT ? 'good' : ''}"><i style="width:${r}%"></i></div>
            <span class="tnum" style="font-family:var(--font-display);font-weight:700">${r}%</span>
          </div>
          <a class="discord" href="https://discord.gg/8mvaA7q9Er" target="_blank" rel="noopener" aria-label="Join the FieldReady Academy Discord" title="Join the Discord"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg></a>
        </header>
        <aside class="rail ${railOpen ? 'open' : ''}">${viewRail()}</aside>
        <main class="main">${main}</main>
        <nav class="mobile-nav">
          ${navBtn('home', 'Home')}${navBtn('tutorial', 'Tutorial')}${navBtn('exam', 'Tests')}${navBtn('train', 'Drills')}${pbqIds.length ? navBtn('pbq', 'PBQs') : ''}${navBtn('cheatsheet', 'Sheet')}${flashLink('Cards')}${navBtn('progress', 'Progress')}${navBtn('feedback', 'Feedback')}
        </nav>
      </div>${fbModal()}${acrModal()}`;
    mountInstrument();
    mountPbq();
    if (v.name === 'exam' && S.active && S.active.kind !== 'train') startTimer(); else stopTimer();
  }
  function acctHtml() {
    if (!window.FRAAuth) return '';
    if (!FRAAuth.isSignedIn()) return `<button class="btn small" data-act="sign-in">Save my progress</button>`;
    const u = FRAAuth.user() || {};
    // The learner's name if their account has one, never the email: the topbar is on
    // screen in every lesson, screenshot, and over-the-shoulder glance.
    return `<div class="acct"><a class="who" href="/account/" title="Your progress on every course">${esc(u.name || 'Signed in')}</a><span class="syncdot ${esc(syncStatus)}" id="syncdot" title="${esc(SYNC_LABEL[syncStatus] || '')}"></span><button class="btn ghost small" data-act="sign-out">Sign out</button></div>`;
  }
  // The flashcards page is a static page outside the app, so the nav carries a plain link to it.
  // Only over http: a file:// open of a bundle has no /<id>/flashcards/ to land on.
  function flashLink(label) {
    return /^http/.test(location.protocol) ? `<a class="flash" href="/${esc(course.id)}/flashcards/" title="Flashcards: every acronym and cheat sheet fact as a card">${label}</a>` : '';
  }
  function navBtn(name, label) {
    const cur = (S.view.name === name) || (name === 'tutorial' && (S.view.name === 'lesson' || S.view.name === 'course')) || (name === 'exam' && S.view.name === 'results');
    return `<button data-act="nav" data-arg="${name}" ${cur ? 'aria-current="page"' : ''}>${label}</button>`;
  }

  function viewRail() {
    const curLesson = S.view.name === 'lesson' ? S.view.arg : null;
    const rem = new Set(planRemaining().map(e => e.id));
    return `<div class="eyebrow" style="padding:0 8px 10px">Lesson outline</div>` + units.map(u => {
      const passed = u.lessons.filter(l => lstat(l.id).status === 'passed').length;
      const inPlan = u.lessons.filter(l => rem.has(l.id)).length;
      const open = u.lessons.some(l => l.id === curLesson) || (S.view.name === 'course' && S.view.arg === u.id);
      return `<div class="unit">
        <button class="unit-head" data-act="course" data-arg="${u.id}">
          <span class="unit-num">${String(u.n).padStart(2, '0')}</span>
          <span class="unit-title">${esc(u.title)}</span>
          <span class="unit-meta">${inPlan ? `<span class="pill accent" style="padding:1px 7px">${inPlan} to do</span>` : `${passed}/${u.lessons.length}`}</span>
        </button>
        ${open ? `<ul class="lesson-list">${u.lessons.map(l => `<li><button class="lesson-link" data-act="lesson" data-arg="${l.id}" ${l.id === curLesson ? 'aria-current="page"' : ''}><span class="led ${ledClass(l.id)}"></span><span style="flex:1">${esc(l.title)}${l.lab ? `<span class="pill lab-pill ${labDone(l.lab) ? 'good' : ''}" title="${labDone(l.lab) ? 'Lab done' : 'Has a lab'}">lab</span>` : ''}</span>${lessonLocked(l.id) ? '<span class="lock" title="Full course">&#9679;</span>' : rem.has(l.id) ? '<span class="inplan" title="In your tutorial"></span>' : ''}</button></li>`).join('')}</ul>` : ''}
      </div>`;
    }).join('');
  }
  function ledClass(lessonId) { const s = lstat(lessonId).status; if (s === 'passed') return 'green'; if (s === 'read' || (S.topics[lessonId] && S.topics[lessonId].attempts)) return 'amber'; return 'off'; }

  function viewWelcome() {
    return `<main class="main"><div class="content stack" style="gap:22px;padding-top:24px">
      <div class="stack" style="gap:10px">
        <div class="eyebrow">${esc(course.brand)} · ${esc(course.name)}</div>
        <h1>${STARTER_N} questions, then a course built for you.</h1>
        <p class="ink2" style="font-size:1.1rem">The starter test asks ${T.starterPerDomain} questions from each of the ${TESTED_IDS.length} exam domains. Every answer also asks how confident you were. A wrong answer you were sure about, and a right answer you guessed, both count against you, because both cost points on exam day.</p>
      </div>
      <div class="card stack" style="gap:10px"><div class="row spread"><div><div class="eyebrow">Before you start</div><h3>The memorization sheet</h3><p class="ink2">Every port number, mask, standard, and step order the exam expects cold. Print it and keep it beside you while you study.</p></div><div class="row"><button class="btn" data-act="go" data-arg="cheatsheet">Open</button><button class="btn" data-act="print-cheat">Print</button></div></div></div>
      <div class="card lift stack" style="gap:14px">
        <h3>How the path works</h3>
        <ol style="margin:0;padding-left:22px;line-height:1.7">
          <li><strong>Starter test.</strong> ${STARTER_N} questions with confidence ratings. Wrong answers are explained at the end.</li>
          <li><strong>Your path.</strong> Right after the starter test you choose: a tutorial built from your results, or the whole course in order. Either way, miss a topic and its lesson opens with your answer versus the right one. Miss a whole domain and the tailored tutorial gives you that domain from the ground up.</li>
          <li><strong>The ${EXAM_N}-question test.</strong> Weighted like the real exam, explained at the end.</li>
          <li><strong>Retraining.</strong> A second tutorial built only from what you missed or guessed, worst first.</li>
          <li><strong>Practice tests</strong> until ${PASSES_NEEDED} of your last ${PASS_WINDOW} score ${PASS_PCT}% or better.</li>
          <li><strong>The official-format test.</strong> ${REAL_N} questions in ${REAL_MIN} minutes, timed and weighted like the real exam, at its real passing score of ${OFFICIAL_PCT}%. Pass it once and book the exam.</li>
        </ol>
        <div class="row"><button class="btn primary lg" data-act="start-exam" data-arg="starter">Start the ${STARTER_N}-question test</button><button class="btn ghost" data-act="go" data-arg="course">Browse the lessons first</button></div>
      </div>
      <p class="muted">Progress is saved in this browser. The Progress page has a code you can paste into another device. <button class="btn small ghost" data-act="go" data-arg="feedback">Send feedback</button></p>
    </div></main>`;
  }

  function viewHome() {
    const na = nextAction();
    const last = lastExam();
    const lastMeta = last ? { wrong: last.review.filter(r => !r.correct).length, guess: last.review.filter(r => r.correct && r.conf <= 2).length, attempt: S.exams.filter(e => e.kind === last.kind).length } : null;
    const st = stage();
    const passedCount = lessons.filter(l => lstat(l.id).status === 'passed').length;
    const mastered = lessons.filter(l => topicMastered(l.id)).length;
    const rem = planRemaining();
    const weak = weakTopics();
    return `<div class="wide stack" style="gap:20px">
      <div><div class="eyebrow">Stage: ${STAGE_LABEL[st]}</div><h1>${st === 'ready' ? 'You are ready to schedule the exam.' : greeting()}</h1></div>
      <div class="card lift stack" style="gap:12px">
        <div class="eyebrow">Next step</div>
        <div class="row spread">
          <div><h2>${esc(na.label)}</h2>${na.sub ? `<p class="ink2">${esc(na.sub)}</p>` : ''}</div>
          <button class="btn primary lg" data-act="${na.act}" data-arg="${na.arg || ''}">Go</button>
        </div>
      </div>
      ${stageStrip(st)}
      ${S.seen.cheat ? '' : cheatCallout()}
      ${kitCard()}
      <div class="stats">
        <div class="stat"><div class="eyebrow">${S.plan && S.plan.source === 'test' ? 'Retraining' : 'Tutorial'}</div><div class="big">${S.plan ? (S.plan.lessons.length - rem.length) + '<small> / ' + S.plan.lessons.length + (S.plan.source === 'test' ? ' topics</small>' : ' lessons</small>') : '<small>not built yet</small>'}</div></div>
        <div class="stat"><div class="eyebrow">Lessons passed</div><div class="big">${passedCount}<small> / ${lessons.length}</small></div></div>
        ${labIds.length ? `<div class="stat"><div class="eyebrow">Labs done</div><div class="big">${labsDoneCount()}<small> / ${labIds.length}</small></div></div>` : ''}
        ${pbqIds.length ? `<div class="stat"><div class="eyebrow">PBQs done</div><div class="big">${pbqsDoneCount()}<small> / ${pbqIds.length}</small></div></div>` : ''}
        <div class="stat"><div class="eyebrow">Last test</div><div class="big">${last ? `${last.pct}<small>% · ${last.score} of ${last.total}</small>` : '<small>none yet</small>'}</div>${last ? `<div class="muted" style="font-size:.85rem">${testLabel(last)}${lastMeta.attempt > 1 ? ` (attempt ${lastMeta.attempt})` : ''} · ${lastMeta.wrong} wrong${last.noConf ? '' : ` · ${lastMeta.guess} guessed`}</div>` : ''}</div>
        <div class="stat"><div class="eyebrow">Passes</div><div class="big">${S.passes}<small> of your last ${PASS_WINDOW} at ${PASS_PCT}%+ · ${PASSES_NEEDED} needed</small></div></div>
      </div>
      <div class="card stack">
        <div class="row spread"><h3>Accuracy by exam domain</h3><span class="muted" style="font-size:.9rem">${mastered} of ${lessons.length} topics mastered</span></div>
        ${domainBars()}
      </div>
      ${weak.length && !rem.length ? `<div class="card stack"><div class="row spread"><h3>Weak topics for extra drills</h3><button class="btn small" data-act="start-train">Start drills</button></div><div class="topic-list">${weak.slice(0, 5).map(id => topicRow(id)).join('')}</div></div>` : ''}
    </div>`;
  }
  function stageStrip(st) {
    const steps = ['starter', 'tutorial', 'fulltest', 'retrain', 'practice', 'official', 'ready'];
    const idx = steps.indexOf(st);
    return `<div class="stage-strip">${steps.map((s, i) => `<div class="stage ${i < idx ? 'done' : ''} ${i === idx ? 'cur' : ''}"><span class="led ${i < idx ? 'green' : i === idx ? 'amber' : 'off'}"></span><span>${STAGE_LABEL[s]}</span></div>`).join('')}</div>`;
  }
  function greeting() {
    if (!S.exams.length) return 'Let’s find out where you stand.';
    const r = readiness();
    if (r >= 70) return 'Almost there. Keep your last five strong.';
    if (r >= 40) return 'Good progress. Time to close the gaps.';
    return 'Keep going. Every lesson counts.';
  }
  function topicRow(id) {
    const l = L[id]; const p = topicPriority(id); const t = S.topics[id] || { attempts: 0, correct: 0 };
    return `<div class="topic-item"><div><div class="t-title">${esc(l.title)}</div><div class="t-sub">Unit ${l.unit.n} · ${DOMAINS[l.domain].short} · ${t.correct}/${t.attempts} correct</div></div>
      <div class="row"><span class="pill ${p >= 6 ? 'bad' : p >= 3 ? 'warn' : ''}">${p} pts</span><button class="btn small ghost" data-act="lesson" data-arg="${id}">Lesson</button></div></div>`;
  }
  function domainBars() {
    return `<div class="bars">${TESTED_IDS.map(d => { const a = domainAccuracy(d); const v = a.t ? pct(a.c, a.t) : 0;
      return `<div class="bar-row"><span class="label">${DOMAINS[d].short} <span class="muted">${DOMAINS[d].pct}%</span></span><div class="track"><i class="${a.t ? '' : 'dim'}" style="width:${a.t ? v : 100}%"></i></div><span class="value">${a.t ? v + '%' : '—'}</span></div>`; }).join('')}</div>`;
  }

  // ---------- tutorial (plan) ----------
  function reasonLabel(r) {
    if (r.kind === 'all') return 'Part of the whole course';
    if (r.kind === 'domain') return r.level === 'rebuild' ? `${DOMAINS[r.d].short}: ${ALL_WORD} starter questions missed` : `${DOMAINS[r.d].short}: gap on the starter test`;
    const src = r.source === 'starter' ? 'starter test' : 'last test';
    return `${KIND_LABEL[r.kind]} on the ${src}`;
  }
  function lessonWhy(r) { const d = DOMAINS[r.d].short; return r.level === 'rebuild' ? `In your tutorial because you missed ${ALL_WORD} ${d} questions on the starter test.` : `In your tutorial because the starter test showed a gap in ${d}.`; }
  function reasonPill(e) {
    const kinds = e.reasons.map(r => r.kind);
    if (kinds.includes('wrong-confident')) return '<span class="pill bad">Wrong, confident</span>';
    if (kinds.includes('wrong')) return '<span class="pill bad">Wrong</span>';
    if (kinds.includes('guess')) return '<span class="pill warn">Guessed</span>';
    if (kinds.includes('all')) return '<span class="pill">Whole course</span>';
    const d = e.reasons.find(r => r.kind === 'domain');
    if (d) return `<span class="pill">${d.level === 'rebuild' ? 'Whole domain' : 'Core lesson'}</span>`;
    return '<span class="pill">Review</span>';
  }
  function viewTutorial() {
    if (!S.plan) {
      const sIdx = lastStarterIdx();
      return `<div class="content stack" style="gap:18px"><div><div class="eyebrow">Tutorial</div><h1>No tutorial yet</h1><p class="ink2" style="margin-top:6px">${stage() === 'starter' ? 'Take the starter test and your tutorial will be built from the results.' : 'Your last test had no misses or guesses, so there is nothing to retrain. Take a practice test to find new gaps.'}</p></div>
        <div class="row"><button class="btn primary" data-act="start-exam" data-arg="${stage() === 'starter' ? 'starter' : 'practice'}">${stage() === 'starter' ? 'Starter test' : 'Practice test'}</button>${sIdx >= 0 && stage() !== 'starter' ? `<button class="btn" data-act="path" data-arg="full:${sIdx}">Do the whole course instead</button>` : ''}<button class="btn" data-act="go" data-arg="course">Browse all lessons</button></div></div>`;
    }
    const rem = planRemaining(); const done = S.plan.lessons.length - rem.length;
    const src = S.exams[S.plan.examIdx]; const full = S.plan.scope === 'full';
    const isTestPlan = S.plan.source === 'test'; const openAct = isTestPlan ? 'retrain-open' : 'lesson';
    const preset = isTestPlan ? presetOf(S.plan) : null; const unit = isTestPlan ? 'topic' : 'lesson';
    const tailoredN = S.plan.source === 'starter' && src ? planFromStarter(src, S.plan.examIdx).lessons.length : 0;
    const byUnit = {}; S.plan.lessons.forEach(e => { const u = L[e.id].unit; (byUnit[u.id] = byUnit[u.id] || { u, list: [] }).list.push(e); });
    const groups = Object.values(byUnit).sort((a, b) => S.plan.source === 'starter' ? a.u.n - b.u.n : Math.min(...a.list.map(e => S.plan.lessons.indexOf(e))) - Math.min(...b.list.map(e => S.plan.lessons.indexOf(e))));
    return `<div class="content stack" style="gap:18px">
      <div><div class="eyebrow">${S.plan.source === 'starter' ? (full ? 'The whole course' : 'Your tutorial') : 'Retraining tutorial'} · ${full ? 'chosen after' : 'built from'} your ${S.plan.source === 'starter' ? 'starter test' : 'test'} on ${src ? fmtDate(src.date) : ''}</div>
        <h1>${rem.length ? `${plural(rem.length, unit)} to go, about ${planMinutes(rem)} minutes` : isTestPlan ? 'Retraining complete' : full ? 'Course complete' : 'Tutorial complete'}</h1>
        <div class="row" style="margin-top:10px"><div class="meter ${rem.length ? '' : 'good'}"><i style="width:${pct(done, S.plan.lessons.length)}%"></i></div><span class="tnum muted">${done}/${S.plan.lessons.length}</span></div></div>
      ${S.plan.source === 'starter' && full ? `<div class="card soft stack" style="gap:8px"><div class="eyebrow">Your path</div><p class="ink2" style="font-size:.95rem">You chose the whole course: all ${lessons.length} lessons in order. Lessons tied to a question you missed or guessed on the starter test still open with your answer and the correct one.</p><div class="row"><button class="btn small" data-act="path" data-arg="tailored:${S.plan.examIdx}">Switch to the tailored tutorial${tailoredN ? ` (${plural(tailoredN, 'lesson')})` : ''}</button></div></div>`
      : S.plan.source === 'starter' ? `<div class="card soft stack" style="gap:8px"><div class="eyebrow">How your starter test shaped this</div><div class="row" style="gap:8px">${TESTED_IDS.map(d => `<span class="pill ${S.plan.depth[d] === 'rebuild' ? 'bad' : S.plan.depth[d] === 'core' ? 'warn' : S.plan.depth[d] === 'light' ? '' : 'good'}">${DOMAINS[d].short}: ${S.plan.depth[d] === 'rebuild' ? 'all lessons' : S.plan.depth[d] === 'core' ? 'core lessons' : S.plan.depth[d] === 'light' ? 'light review' : 'solid'}</span>`).join('')}</div><p class="ink2" style="font-size:.95rem">Lessons run in course order so each one builds on the last. Lessons tied to a question you missed or guessed open with your answer and the correct one.</p><div class="row"><button class="btn small" data-act="path" data-arg="full:${S.plan.examIdx}">Switch to the whole course (${plural(lessons.length, 'lesson')})</button></div></div>` : `<div class="card soft stack" style="gap:8px"><div class="eyebrow">Your path: ${preset === 'suggested' ? 'suggested' : preset === 'custom' ? 'your own mix' : PRESET_LABEL[preset].toLowerCase()}</div><p class="ink2" style="font-size:.95rem">Worst first. Each topic is a drill, the lesson, or the extended lesson (the lesson with its deeper explanation). A lesson opens with the exact question you missed. You can take the next test at any time.</p><div class="row"><button class="btn small" data-act="go" data-arg="results:${S.plan.examIdx}">Change your path</button></div></div>`}
      ${rem.length ? `<div class="row"><button class="btn primary lg" data-act="${openAct}" data-arg="${rem[0].id}">${done ? 'Continue' : 'Start'}: ${esc(L[rem[0].id].title)}${isTestPlan && modeOf(rem[0]) !== 'lesson' ? ` (${MODE_SHORT[modeOf(rem[0])].toLowerCase()})` : ''}</button></div>` : `<div class="ready-banner"><strong>${isTestPlan ? `All ${plural(S.plan.lessons.length, 'topic')} done.` : `All ${S.plan.lessons.length} lessons passed.`}</strong> ${stage() === 'fulltest' ? `Next: the ${EXAM_N}-question test.` : stage() === 'ready' ? 'You are cleared to book the exam.' : stage() === 'official' ? 'Next: the official-format test.' : 'Next: a practice test.'} <button class="btn primary small" data-act="${stage() === 'official' ? 'start-standard' : 'start-exam'}" data-arg="${stage() === 'fulltest' ? 'full' : 'practice'}" style="margin-left:8px">Start it</button></div>`}
      ${groups.map(g => `<div class="card stack" style="gap:8px"><div class="row spread"><h3><span class="muted" style="font-family:var(--font-mono);font-size:.85rem;margin-right:8px">${String(g.u.n).padStart(2, '0')}</span>${esc(g.u.title)}</h3></div>
        ${g.list.map(e => `<button class="option" data-act="${openAct}" data-arg="${e.id}" style="align-items:center"><span class="led lg ${planDone(e.id) ? 'green' : ledClass(e.id)}"></span><span style="flex:1"><strong>${esc(L[e.id].title)}</strong><br><span class="muted" style="font-size:.88rem">${esc(reasonLabel(e.reasons[0]))}${e.reasons.length > 1 ? ` · +${e.reasons.length - 1} more` : ''}</span></span><span class="row" style="gap:6px">${planDone(e.id) ? '<span class="pill good">DONE</span>' : `${isTestPlan ? `<span class="pill accent">${MODE_SHORT[modeOf(e)]}</span>` : ''}${reasonPill(e)}`}</span></button>`).join('')}</div>`).join('')}
      <div class="row"><button class="btn ghost" data-act="go" data-arg="course">Browse all ${lessons.length} lessons</button></div>
    </div>`;
  }

  function viewCourse() {
    const uid = S.view.arg;
    const u = uid ? units.find(x => x.id === uid) : null;
    if (u) {
      return `<div class="content stack" style="gap:18px">
        <div><div class="eyebrow">Unit ${u.n}</div><h1>${esc(u.title)}</h1><p class="ink2" style="margin-top:6px">${esc(u.blurb)}</p></div>
        <div class="stack" style="gap:8px">${u.lessons.map((l, i) => `<button class="option" data-act="lesson" data-arg="${l.id}" style="align-items:center"><span class="led lg ${ledClass(l.id)}"></span><span style="flex:1"><strong>${i + 1}. ${esc(l.title)}</strong><br><span class="muted" style="font-size:.9rem">Objective ${l.obj} · ${l.minutes} min read${l.lab ? ' · lab' : ''}${lstat(l.id).best ? ` · best checkpoint ${lstat(l.id).best}/${CHECKPOINT_N}` : ''}</span></span>${lessonLocked(l.id) ? '<span class="pill">Full course</span>' : planEntry(l.id) && !planDone(l.id) ? '<span class="pill accent">in tutorial</span>' : ''}</button>`).join('')}</div>
        <div class="row"><button class="btn ghost" data-act="go" data-arg="course">All units</button></div>
      </div>`;
    }
    return `<div class="content stack" style="gap:18px">
      <div><div class="eyebrow">All lessons</div><h1>${plural(units.length, 'unit')}, ${plural(lessons.length, 'lesson')}</h1><p class="ink2" style="margin-top:6px">Your tutorial picks from these. Any lesson can be opened at any time; each ends with a four-question checkpoint.</p></div>
      <div class="stack" style="gap:8px">${units.map(u => { const passed = u.lessons.filter(l => lstat(l.id).status === 'passed').length;
        return `<button class="option" data-act="course" data-arg="${u.id}" style="align-items:center"><span class="key">${u.n}</span><span style="flex:1"><strong>${esc(u.title)}</strong><br><span class="muted" style="font-size:.9rem">${esc(u.blurb)}</span></span><span class="tnum muted">${passed}/${u.lessons.length}</span></button>`; }).join('')}</div>
    </div>`;
  }

  // Lesson view with personalization callouts and checkpoint quiz.
  function viewLesson(id) {
    const l = L[id]; if (!l) return viewCourse();
    if (lessonLocked(id)) return `<div class="content stack" style="gap:20px"><div class="lesson-head"><div class="row" style="gap:8px"><span class="pill accent">Unit ${l.unit.n}</span><span class="pill">${DOMAINS[l.domain].short}</span>${UNTESTED.has(l.domain) ? '<span class="pill">Not on the exam</span>' : ''}<span class="pill">Objective ${l.obj}</span></div><h1>${esc(l.title)}</h1></div>${paywall('This lesson')}</div>`;
    const ls = lstat(id); if (ls.status === 'new') { ls.status = 'read'; save(); }
    const entry = planEntry(id); const rem = planRemaining(); const posInPlan = entry ? rem.findIndex(e => e.id === id) : -1;
    const nextInPlan = entry ? rem.find(e => e.id !== id) : null;
    // An extended retraining entry opens with the deeper explanation expanded, once; Hide then sticks.
    const extended = !!(entry && S.plan.source === 'test' && modeOf(entry) === 'deep');
    if (extended && !planDone(id) && deepAuto !== id) { deepAuto = id; deepOpen = id; }
    const idx = lessons.indexOf(l); const nextLesson = lessons[idx + 1]; const prevLesson = lessons[idx - 1];
    const cp = S.active && S.active.kind === 'checkpoint' && S.active.lesson === id ? S.active : null;
    const callouts = entry ? entry.reasons.filter(r => r.q).map(r => { const q = fat(r.q); if (!q) return ''; const wrong = r.kind === 'wrong' || r.kind === 'wrong-confident';
      return `<div class="callout ${wrong ? 'bad' : 'warn'}"><div class="eyebrow">${wrong ? 'You missed this' : 'You guessed this right'} on the ${r.source === 'starter' ? 'starter test' : 'last test'}${r.conf != null ? ` · confidence ${r.conf}/5` : ''}</div>
        <div class="stem">${q.pbq ? 'PBQ task: ' : ''}${esc(q.q)}</div>
        <div class="ans">${wrong ? `<span style="color:var(--bad)">You answered ${pickText(q, r, wrong) || 'nothing (skipped)'}.</span> ` : ''}<span style="color:var(--good)">Correct: ${q.pbq ? esc(q.a[0]) : `${letters[q.c]}. ${esc(q.a[q.c])}`}</span></div>
        <div class="ans ink2">${esc(q.e)}</div></div>`; }).join('') : '';
    const domainReason = entry ? entry.reasons.find(r => r.kind === 'domain') : null;
    let quiz;
    if (!cp) {
      quiz = `<div class="card lift stack"><div class="row spread"><div><div class="eyebrow">Checkpoint</div><h3>${CHECKPOINT_N} questions on this lesson</h3><p class="ink2">Pass ${CHECKPOINT_PASS} of ${CHECKPOINT_N} to complete it.${ls.best ? ` Your best so far: ${ls.best}/${CHECKPOINT_N}.` : ''}</p></div><button class="btn primary" data-act="start-checkpoint" data-arg="${id}">Start checkpoint</button></div></div>`;
    } else if (cp.i >= cp.items.length) {
      const score = cpScore(cp); const passed = score >= CHECKPOINT_PASS;
      const st = stage();
      let nextBtn = '';
      if (passed) {
        if (nextInPlan) { const nm = S.plan.source === 'test' ? modeOf(nextInPlan) : 'lesson'; nextBtn = `<button class="btn primary" data-act="finish-checkpoint" data-arg="${nextInPlan.id}">Next in ${S.plan.source === 'test' ? 'retraining' : 'tutorial'}: ${esc(L[nextInPlan.id].title)}${nm !== 'lesson' ? ` (${MODE_SHORT[nm].toLowerCase()})` : ''}</button>`; }
        else if (S.plan && !planRemaining().length) nextBtn = `<button class="btn primary" data-act="finish-checkpoint" data-arg="__test">${S.plan.source === 'test' ? 'Retraining' : 'Tutorial'} complete. Take the ${EXAM_N}-question ${st === 'fulltest' ? 'test' : 'practice test'}</button>`;
        else if (nextLesson) nextBtn = `<button class="btn primary" data-act="finish-checkpoint" data-arg="${nextLesson.id}">Next lesson: ${esc(nextLesson.title)}</button>`;
      }
      quiz = `<div class="card lift stack"><div class="row spread"><div><div class="eyebrow">Checkpoint result</div><h3>${score} of ${CHECKPOINT_N} correct. ${passed ? 'Lesson complete.' : 'Review and try again.'}</h3></div><span class="pill ${passed ? 'good' : 'warn'}">${passed ? 'PASSED' : 'RETRY'}</span></div>
        <div class="row">${nextBtn}${!passed ? `<button class="btn primary" data-act="start-checkpoint" data-arg="${id}">Try a fresh checkpoint</button>` : ''}<button class="btn ghost" data-act="finish-checkpoint" data-arg="__stay">Stay here</button></div></div>`;
    } else {
      quiz = `<div class="card lift">${questionCard(cp, { showNumber: true, immediate: true })}</div>`;
    }
    return `<div class="content stack" style="gap:20px">
      <div class="lesson-head">
        <div class="row" style="gap:8px"><span class="pill accent">Unit ${l.unit.n}</span><span class="pill">${DOMAINS[l.domain].short}</span>${UNTESTED.has(l.domain) ? '<span class="pill">Not on the exam</span>' : ''}<span class="pill">Objective ${l.obj}</span>${extended ? '<span class="pill accent">Extended</span>' : ''}<span class="muted" style="font-size:.9rem">${l.minutes} min read</span>${entry && posInPlan >= 0 ? `<span class="muted" style="font-size:.9rem">· ${S.plan.source === 'test' ? 'retraining topic' : 'tutorial lesson'} ${S.plan.lessons.length - rem.length + posInPlan + 1} of ${S.plan.lessons.length}</span>` : ''}<span style="flex:1"></span><button class="btn small ghost fb-btn" data-act="fb-open" data-kind="lesson" data-arg="${id}" title="Send feedback on this lesson">&#9873; Feedback</button></div>
        <h1>${esc(l.title)}</h1>
        ${domainReason && !callouts ? `<p class="ink2">${esc(lessonWhy(domainReason))}</p>` : ''}
        ${extended && !planDone(id) ? `<p class="ink2">Extended lesson: read the lesson and the deeper explanation below, then take the checkpoint.</p>` : ''}
      </div>
      ${callouts}
      <article class="lesson-body">${renderBody(l.body)}</article>
      <div class="hook"><span class="eyebrow">Remember</span><div>${inline(l.hook)}</div></div>
      ${l.lab ? labCard(l) : ''}
      ${deepSection(id)}
      ${quiz}
      ${ratingRow(id)}
      <div class="row" style="justify-content:flex-end"><button class="btn small ghost fb-btn" data-act="fb-open" data-kind="lesson" data-arg="${id}">&#9873; Something wrong or unclear in this lesson? Send feedback</button></div>
      <div class="row spread">
        ${prevLesson ? `<button class="btn ghost" data-act="lesson" data-arg="${prevLesson.id}">← ${esc(prevLesson.title)}</button>` : '<span></span>'}
        ${nextLesson ? `<button class="btn ghost" data-act="lesson" data-arg="${nextLesson.id}">${esc(nextLesson.title)} →</button>` : ''}
      </div>
    </div>`;
  }

  // Lesson rating: ten chips, 1 confusing to 10 great. The same chips appear on the lesson page and in the lesson feedback form.
  function ratingChips(id, cur) { return `<div class="rate-row" role="group" aria-label="Rate this lesson from 1 to 10">${Array.from({ length: 10 }, (_, i) => i + 1).map(n => `<button class="chip rate" data-act="rate" data-arg="${n}" data-lesson="${id}" aria-pressed="${cur === n ? 'true' : 'false'}">${n}</button>`).join('')}</div>`; }
  function ratingRow(id) {
    const r = S.ratings && S.ratings[id];
    return `<div class="card soft stack rate-card" style="gap:8px"><div><div class="eyebrow">Rate this lesson</div><span class="ink2" style="font-size:.95rem">1 is confusing, 10 is great.${r ? ` You rated it ${r.r}/10.` : ' Your rating helps refine the course.'}</span></div>${ratingChips(id, r ? r.r : null)}</div>`;
  }

  // The lab card: intro, kit, manual excerpt, the instrument panel (mounted after paint), and
  // the task sheet. Done when every task is right; a Redo clears it.
  let instUiMap = {}; const instUi = id => instUiMap[id] || (instUiMap[id] = {});
  function labCard(l) {
    const lab = LABS[l.lab]; const ls = labStat(lab.id); const n = lab.tasks.length;
    const okN = lab.tasks.filter(t => ls.ok[t.id] === true).length; const done = !!ls.done;
    const kit = Array.isArray(lab.kit) && lab.kit.length ? `<div class="lab-kit"><div class="eyebrow">Kit</div><ul>${lab.kit.map(k => `<li>${inline(k)}</li>`).join('')}</ul></div>` : '';
    const manual = lab.manual ? `<div class="callout accent lab-manual"><div class="eyebrow">From the service manual</div><div class="lesson-body">${renderBody(lab.manual)}</div></div>` : '';
    // The body of the lab: everything but the header row and the Redo button. Once the lab is
    // done the card collapses to a green summary (spec section 3) and this folds away behind it.
    const body = `<div class="lesson-body">${renderBody(lab.intro || '')}</div>
      ${kit}${manual}
      <div class="instrument" id="instrument" data-lab="${esc(lab.id)}"></div>
      <div class="lab-tasks stack">${lab.tasks.map((t, i) => labTask(lab, t, i, ls)).join('')}</div>`;
    return `<section class="card lift stack lab ${done ? 'done' : ''}" id="lab">
      <div class="row spread"><div><div class="eyebrow">Lab · ${kit ? 'your kit or the virtual instrument' : 'virtual instrument'}</div><h3>${esc(lab.title)}</h3></div>${done ? '<span class="pill good">LAB DONE</span>' : `<span class="pill">${okN} of ${n} tasks</span>`}</div>
      ${done ? `<details class="lab-fold"><summary>Show the lab again</summary>${body}</details>` : body}
      ${done ? `<div class="row"><button class="btn ghost small" data-act="lab-redo" data-arg="${esc(lab.id)}">Redo this lab</button></div>` : ''}
    </section>`;
  }
  // A choice task's display order: a Fisher-Yates shuffle seeded by the lab id and task id, so the
  // order is the same on every render and reload. Authors put the key first; this hides that.
  // data-arg keeps the ORIGINAL option index, so grading and saved answers do not change.
  function choiceOrder(labId, taskId, n) {
    let h = 2166136261; const str = labId + '/' + taskId;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    const rnd = () => { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const a = []; for (let i = 0; i < n; i++) a.push(i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  FRA.choiceOrder = choiceOrder;
  function labTask(lab, t, i, ls) {
    const ok = ls.ok[t.id]; const v = ls.values[t.id]; const why = lab.why && lab.why[t.id];
    const dis = ok === true ? 'disabled' : '';
    const result = ok === true ? `<div class="feedback good"><div class="verdict">Correct</div></div>` : ok === false ? `<div class="feedback bad"><div class="verdict">Not right yet.</div><div>${esc(why || '')}</div></div>` : '';
    let input;
    if (t.kind === 'reading') input = `<div class="row" style="gap:8px;flex-wrap:wrap"><input type="number" step="any" class="lab-in" id="lab-${esc(t.id)}" data-task="${esc(t.id)}" value="${v != null ? esc(v) : ''}" ${dis}><span class="muted">${esc(t.unit || '')}</span>${t.measure ? `<button class="btn small ghost" data-act="lab-use" data-arg="${esc(t.id)}" ${dis}>Record the reading</button>` : ''}<button class="btn small primary" data-act="lab-check" data-arg="${esc(t.id)}" ${dis}>Check</button></div>`;
    else if (t.kind === 'verdict') input = `<div class="row" style="gap:8px">${['pass', 'fail'].map(o => `<button class="chip" data-act="lab-answer" data-arg="${esc(t.id)}:${o}" aria-pressed="${v === o}" ${dis}>${o === 'pass' ? 'Pass' : 'Fail'}</button>`).join('')}</div>`;
    else input = `<div class="options">${choiceOrder(lab.id, t.id, (t.options || []).length).map((k, d) => `<button class="option" data-act="lab-answer" data-arg="${esc(t.id)}:${k}" aria-pressed="${v === k}" ${dis}><span class="key">${'ABCDEFGH'[d] || d + 1}</span><span>${esc(t.options[k])}</span></button>`).join('')}</div>`;
    return `<div class="lab-task ${ok === true ? 'ok' : ''}" data-task="${esc(t.id)}"><div class="q-stem"><span class="muted tnum">${i + 1}.</span> ${inline(t.prompt)}</div>${input}${result}</div>`;
  }
  // Mount the instrument panel into the lab card after each paint. The module is optional.
  function mountInstrument() {
    const el = $('#instrument'); if (!el) return;
    const lab = LABS[el.dataset.lab]; const ins = window.FRAInstruments;
    if (!lab || !ins || typeof ins.render !== 'function') { el.innerHTML = '<p class="muted">This lab is unavailable: the instrument module did not load. The tasks below still work with your own kit.</p>'; return; }
    try { ins.render(el, lab, instUi(lab.id), { toast }); } catch (err) { console.warn('instrument failed to render', err); el.innerHTML = '<p class="muted">This lab is unavailable.</p>'; }
  }

  // ---------- PBQs (FRA.pbqs; spec 2026-10-14-comptia-pbqs-design) ----------
  // Display order and in-progress answers live here per PBQ so re-renders keep them; the saved
  // state (S.pbqs) holds only scores and the done flag.
  let pbqUiMap = {}; const pbqUi = id => pbqUiMap[id] || (pbqUiMap[id] = { order: {}, answers: {}, sel: {}, checked: false });
  const PBQ_HELPERS = { esc, inline };
  function pbqScore(pbq, answers) { const scores = {}; pbq.tasks.forEach(t => { scores[t.id] = FRAPbq.grade(t, answers[t.id]).score; }); const right = pbq.tasks.filter(t => scores[t.id] === 1).length; return { scores, frac: pbq.tasks.length ? right / pbq.tasks.length : 0 }; }
  function viewPbq(arg) {
    if (!pbqIds.length) return viewHome();
    if (arg && PBQS[arg]) return viewPbqOne(PBQS[arg]);
    const rows = pbqIds.map(id => { const p = PBQS[id]; const st = S.pbqs[id]; return `<button class="option pbq-row" data-act="pbq-open" data-arg="${esc(id)}"><span class="key">${st && st.done ? 'ok' : (p.tasks || []).length}</span><span><strong>${esc(p.title)}</strong><br><span class="ink2">${esc(DOMAINS[p.domain] ? DOMAINS[p.domain].short : '')} &middot; ${plural((p.tasks || []).length, 'task')}${st && st.at ? ` &middot; best ${Math.round((st.best || 0) * 100)}%` : ''}</span></span></button>`; }).join('');
    return `<div class="content stack" style="gap:18px">
      <div><div class="eyebrow">PBQs</div><h1>Performance-based questions</h1><p class="ink2" style="margin-top:6px">The real exam opens with a handful of these: drag items into order, match terms, pick lines in a log, fill a configuration, type a command. Each one here grades every task and explains it. ${(T.pbqInTest || 0) ? `Your official-format test opens with ${T.pbqInTest} of them.` : ''}</p></div>
      <div class="card stack"><div class="row spread"><h3>${plural(pbqIds.length, 'PBQ')}</h3><span class="muted" style="font-size:.9rem">${pbqsDoneCount()} done</span></div><div class="options">${rows}</div></div>
    </div>`;
  }
  // The scenario card: the same markup on the PBQs tab and inside a test.
  function pbqScenarioHtml(p) {
    const sc = p.scenario || {};
    return `<div class="card lift stack pbq-scenario"><div class="eyebrow">${esc(DOMAINS[p.domain] ? DOMAINS[p.domain].short : 'Scenario')}</div><h2>${esc(p.title)}</h2><div class="lesson-body">${renderBody(sc.text || '')}</div>${sc.svg ? `<div class="pbq-fig">${sc.svg}</div>` : ''}${sc.log ? `<pre class="pbq-log">${esc(sc.log)}</pre>` : ''}</div>`;
  }
  function viewPbqOne(p) {
    const ui = pbqUi(p.id); const st = S.pbqs[p.id];
    const scenario = pbqScenarioHtml(p);
    const summary = ui.checked ? (() => { const { frac } = pbqScore(p, ui.answers); return `<div class="feedback ${frac === 1 ? 'good' : 'bad'}"><div class="verdict">${frac === 1 ? 'Every task right.' : `${Math.round(frac * 100)}% of tasks fully right.`}</div><div class="muted">Best so far: ${Math.round(((st && st.best) || 0) * 100)}%. Read each why, then retry or open the lesson.</div></div>`; })() : '';
    const btns = ui.checked
      ? `<button class="btn primary" data-act="pbq-retry" data-arg="${esc(p.id)}">Retry</button><button class="btn ghost" data-act="lesson" data-arg="${esc(p.lesson)}">Review the lesson</button>${p.also && L[p.also] ? `<button class="btn ghost" data-act="lesson" data-arg="${esc(p.also)}">See also: ${esc(L[p.also].title)}</button>` : ''}<button class="btn ghost" data-act="go" data-arg="pbq">All PBQs</button>`
      : `<button class="btn primary" data-act="pbq-check" data-arg="${esc(p.id)}">Check my answers</button><button class="btn ghost" data-act="go" data-arg="pbq">All PBQs</button>`;
    return `<div class="content stack" style="gap:18px">${scenario}<div class="card stack pbq-tasks" id="pbq" data-pbq-id="${esc(p.id)}"></div>${summary}<div class="row" style="gap:8px;flex-wrap:wrap">${btns}</div></div>`;
  }
  // Mount the task renderers into #pbq after each paint, like mountInstrument. data-pbq-ui names the
  // ui the mount uses, so the same PBQ answered inside a test keeps its own working answers.
  function mountPbq() {
    const el = $('#pbq'); if (!el) return; const p = PBQS[el.dataset.pbqId]; if (!p || !window.FRAPbq) return;
    try { FRAPbq.render(el, p, pbqUi(el.dataset.pbqUi || p.id), PBQ_HELPERS); } catch (err) { console.warn('PBQ failed to render', err); el.innerHTML = '<p class="muted">This PBQ is unavailable.</p>'; }
  }
  function checkPbq(p) {
    const ui = pbqUi(p.id); const el = $('#pbq'); if (!el) return;
    ui.answers = FRAPbq.collect(el, p, ui); ui.checked = true;
    const { scores, frac } = pbqScore(p, ui.answers); const ps = pbqStat(p.id);
    ps.tasks = scores; ps.best = Math.max(ps.best || 0, frac); ps.at = Date.now();
    const wasDone = ps.done; ps.done = ps.done || frac === 1;
    // Check writes S.pbqs only; it records no lesson attempt. A per-task recordAnswer loop here
    // would let one Check master the PBQ's lesson in one shot (a streak of 3 at confidence 4), the
    // same way labs record nothing. The official-format test (Task 5) is where a PBQ task counts
    // as a question; pbqPseudoQ stays defined below for that.
    save(); if (!wasDone && ps.done) { if (window.FRASync) FRASync.pushNow(); toast('PBQ done'); }
  }
  // A PBQ task as an inline question record: results pages, retraining, and the strength chart read
  // review items through fat(), so a task travels as a generated-style question tied to the PBQ's lesson.
  function pbqPseudoQ(p, t) { return { gen: true, pbq: p.id, task: t.id, id: `pbq:${p.id}:${t.id}`, t: p.lesson, q: t.prompt, a: [FRAPbq.expectedText(t)], c: 0, e: (p.why || {})[t.id] || '' }; }

  // Shared question card. sess: { items, i, answers, sel, conf, submitted, noConf }
  function questionCard(sess, opts) {
    const q = fat(sess.items[sess.i]); const n = sess.items.length;
    const submitted = !!sess.submitted; const sel = sess.sel; const conf = sess.conf; const hasConf = !sess.noConf;
    const l = L[q.t];
    const optionsHtml = q.a.map((opt, k) => {
      let cls = 'option'; const pressed = sel === k ? 'true' : 'false';
      if (submitted && opts.immediate) { if (k === q.c) cls += ' correct'; else if (k === sel) cls += ' wrong'; }
      return `<button class="${cls}" data-act="opt" data-arg="${k}" aria-pressed="${pressed}" ${submitted ? 'disabled' : ''}><span class="key">${letters[k]}</span><span>${esc(opt)}</span></button>`;
    }).join('');
    const confHtml = hasConf ? `<div class="confidence"><span class="eyebrow">How sure are you?</span>${CONF.map(([v, name]) => `<button class="chip" data-act="conf" data-arg="${v}" aria-pressed="${conf === v ? 'true' : 'false'}" ${submitted ? 'disabled' : ''}><span class="k">${v}</span>${name}</button>`).join('')}</div>` : '';
    let feedback = '';
    if (submitted && opts.immediate) {
      const correct = sel === q.c;
      feedback = `<div class="feedback ${correct ? 'good' : 'bad'}"><div class="verdict">${correct ? (hasConf && conf <= 2 ? 'Correct, but you were not sure, so it does not count. Read why.' : 'Correct') : `Incorrect. The answer is ${letters[q.c]}.`}</div><div>${esc(q.e)}</div>${l ? `<div class="muted" style="font-size:.9rem">Topic: ${esc(l.title)} (Unit ${l.unit.n})</div>` : ''}</div>`;
    }
    const canSubmit = sel != null && (conf != null || !hasConf);
    // Tests only (opts.nav): Previous steps back through answered questions; a reviewed question offers Next in place
    // of Submit and Skip. A pick without its sureness rating (starter only) holds both buttons until it is rated.
    const nav = opts.nav || null; const unrated = hasConf && sel != null && conf == null;
    const prevBtn = nav && nav.prev ? `<button class="btn ghost" data-act="test-prev" ${nav.review && unrated ? 'disabled' : ''}>&larr; Previous</button>` : '';
    const keys = `<kbd>A</kbd>–<kbd>D</kbd> answer, ${hasConf ? '<kbd>1</kbd>–<kbd>5</kbd> confidence, ' : ''}`;
    const controls = submitted
      ? `<div class="row spread"><span class="kbd-hint"><kbd>Enter</kbd> continue</span><button class="btn primary" data-act="next">Continue</button></div>`
      : nav && nav.review
        ? `<div class="row spread"><div class="row" style="gap:10px">${prevBtn}<span class="kbd-hint">${keys}<kbd>Enter</kbd> next</span></div><button class="btn primary" data-act="test-next" ${unrated ? 'disabled' : ''}>Next &rarr;</button></div>`
        : `<div class="row spread"><div class="row" style="gap:10px">${prevBtn}<span class="kbd-hint">${keys}<kbd>Enter</kbd> submit</span></div><div class="row">${opts.allowSkip ? `<button class="btn ghost" data-act="skip">Skip</button>` : ''}<button class="btn primary" data-act="submit" ${canSubmit ? '' : 'disabled'}>${nav && nav.last ? 'Finish test' : 'Submit'}</button></div></div>`;
    return `<div class="quiz">
      <div class="q-head"><span class="eyebrow">${opts.title || 'Question'} ${opts.showNumber ? `${sess.i + 1} of ${n}` : ''}</span><span class="row" style="gap:6px">${opts.right || ''}${fbBtn(q, sess.kind)}</span></div>
      <div class="q-stem">${esc(q.q)}</div>
      <div class="options">${optionsHtml}</div>
      ${confHtml}
      ${feedback}
      ${controls}
    </div>`;
  }

  // ---------- tests ----------
  const isTest = k => k === 'starter' || k === 'full' || k === 'practice' || k === 'custom';
  const TEST_LABEL = { starter: 'Starter test', full: `${EXAM_N}-question test`, practice: 'Practice test', custom: 'Custom test' };
  const testLabel = e => e.setup && e.setup.mode === 'standard' ? `Standard test (${e.setup.count || e.setup.n} questions)` : e.setup && e.setup.mode === 'custom' ? `Custom test (${e.setup.count || e.setup.n} questions)` : TEST_LABEL[e.kind];
  const examMinutes = ex => ex.minutes == null ? (ex.kind === 'starter' ? 0 : EXAM_MINUTES) : ex.minutes;
  // An official-format test: the real exam's format with a time limit. It is always timed and is the course's final gate.
  const isOfficial = FRAMerge.isOfficialRecord;
  // A record is judged against the bar that applied to it: the real exam's score for an official-format test, the practice bar otherwise.
  const barFor = e => isOfficial(e) ? OFFICIAL_PCT : PASS_PCT;
  function viewExam() {
    const ex = S.active && isTest(S.active.kind) ? S.active : null;
    if (!ex) return viewTestsHub();
    if (ex.i >= ex.items.length) return finishExam();
    // One PBQ task is one question, so the learner's progress is counted in questions: the item
    // list is shorter than the test whenever a PBQ is in it, and the test is advertised, recorded,
    // and scored in questions.
    const prog = { total: qCount(ex.items, ex.items.length), done: qCount(ex.items, ex.answers.length), at: qCount(ex.items, ex.i) };
    const nav = { prev: ex.i > 0, review: ex.i < ex.answers.length, last: ex.i === ex.items.length - 1 };
    if (isPbqItem(ex.items[ex.i])) return viewExamPbq(ex, nav, prog);
    const q = fat(ex.items[ex.i]);
    return `<div class="content">
      <div class="exam-head"><span class="pill accent">${testLabel(ex)}</span><span class="tnum">Question ${prog.at + 1} of ${prog.total}</span><div class="meter"><i style="width:${100 * prog.done / prog.total}%"></i></div>${(S.settings.timer || isOfficial(ex)) && examMinutes(ex) ? `<span class="timer" id="timer">--:--</span>` : ''}<button class="btn ghost small" data-act="abandon-exam">Quit</button></div>
      <div class="card lift">${questionCard(ex, { immediate: false, allowSkip: true, title: DOMAINS[L[q.t].domain].short, nav })}</div>
      <p class="muted" style="margin-top:12px;font-size:.9rem">No feedback until the end. ${ex.noConf ? 'No confidence ratings on this test, like the real exam. Every wrong answer is explained on the results page.' : 'Every wrong answer and every guess is explained on the results page.'} ${prog.done} answered so far.</p>
    </div>`;
  }
  // A PBQ inside a test: the same exam head, the scenario, and the task cards with one Submit for the
  // whole PBQ. Nothing is graded on screen; every task is scored with the questions at the end.
  function viewExamPbq(ex, nav, prog) {
    const p = PBQS[ex.items[ex.i].pbq];
    if (!p) { ex.answers[ex.i] = { pbq: ex.items[ex.i].pbq, answers: {} }; ex.i++; return viewExam(); }
    const ui = pbqUi('test:' + p.id);
    // A submitted PBQ comes back with its answers; working answers already in hand win, so stepping
    // back and forth never throws away what the learner just built.
    const stored = nav.review ? ex.answers[ex.i] : null;
    if (stored && stored.answers && !Object.keys(ui.answers || {}).length) { ui.answers = Object.assign({}, stored.answers); ui.sel = {}; }
    const n = ex.items.slice(0, ex.i + 1).filter(isPbqItem).length, of = ex.items.filter(isPbqItem).length;
    const prevBtn = nav.prev ? `<button class="btn ghost" data-act="test-prev">&larr; Previous</button>` : '';
    const btn = nav.review ? `<button class="btn primary" data-act="next">Continue &rarr;</button>` : `<button class="btn primary" data-act="submit">Submit this PBQ</button>`;
    return `<div class="content">
      <div class="exam-head"><span class="pill accent">${testLabel(ex)}</span><span class="tnum">PBQ ${n} of ${of}</span><div class="meter"><i style="width:${100 * prog.done / prog.total}%"></i></div>${(S.settings.timer || isOfficial(ex)) && examMinutes(ex) ? `<span class="timer" id="timer">--:--</span>` : ''}<button class="btn ghost small" data-act="abandon-exam">Quit</button></div>
      ${pbqScenarioHtml(p)}
      <div class="card stack pbq-tasks" id="pbq" data-pbq-id="${esc(p.id)}" data-pbq-ui="test:${esc(p.id)}"></div>
      <div class="row spread" style="margin-top:12px;gap:10px;flex-wrap:wrap"><div class="row" style="gap:10px">${prevBtn}</div>${btn}</div>
      <p class="muted" style="margin-top:12px;font-size:.9rem">${plural(p.tasks.length, 'task')}, each one scored as a question. No feedback until the end. Every task is explained on the results page. ${prog.done} of ${prog.total} submitted so far.</p>
    </div>`;
  }
  function viewTestsHub() {
    const exams = S.exams.slice().reverse(); const st = stage();
    return `<div class="content stack" style="gap:18px">
      <div><div class="eyebrow">Tests</div><h1>Starter, full, and practice tests</h1><p class="ink2" style="margin-top:6px">The starter test is ${STARTER_N} questions, ${T.starterPerDomain} per domain. Full and practice tests are ${EXAM_N} questions weighted like the real exam: ${TESTED_IDS.map(d => `${DOMAINS[d].quota} ${DOMAINS[d].short}`).join(', ')}. Unseen questions are chosen first. The setup card below runs the real exam's format or a test of your own design.${course.generatedNote ? ' ' + esc(course.generatedNote) : ''}</p></div>
      <div class="card lift stack"><div class="row spread"><div><h3>${st === 'ready' ? 'Cleared to book the exam' : st === 'official' ? 'Final step: the official-format test' : `Passes: ${S.passes} of ${PASSES_NEEDED} in your last ${PASS_WINDOW}`}</h3><p class="ink2">${st === 'starter' ? 'Start with the starter test; it builds your tutorial.' : st === 'tutorial' || st === 'retrain' ? `Finish your ${st === 'tutorial' ? 'tutorial' : 'retraining'} first, then the next test unlocks here. You can still take a test early.` : st === 'official' ? `You have qualified. Pass the official-format test (${REAL_N} questions in ${REAL_MIN} minutes, timed) at ${OFFICIAL_PCT}%, the real exam's passing score, and you are cleared to book the real thing.` : `Score ${PASS_PCT}% or better on ${PASSES_NEEDED} of your last ${PASS_WINDOW} tests, then pass the official-format test (${REAL_N} questions in ${REAL_MIN} minutes, timed) at ${OFFICIAL_PCT}% and you are cleared to book the real thing.`}</p></div>
        <div class="row">${st === 'starter' ? `<button class="btn primary" data-act="start-exam" data-arg="starter">Starter test</button>` : `<button class="btn" data-act="start-exam" data-arg="starter">Retake starter</button>`}${st !== 'starter' ? (testsLocked('full') ? `<button class="btn primary" data-act="upgrade">Unlock the ${EXAM_N}-question test</button>` : `<button class="btn ${st === 'fulltest' || st === 'practice' ? 'primary' : ''}" data-act="start-exam" data-arg="${S.exams.some(e => e.kind === 'full' || e.kind === 'practice') ? 'practice' : 'full'}">${S.exams.some(e => e.kind === 'full' || e.kind === 'practice') ? 'Practice test' : `${EXAM_N}-question test`}</button>`) : ''}${st === 'official' && !testsLocked('full') ? `<button class="btn primary" data-act="start-standard">Official-format test</button>` : ''}</div></div>
        <label class="row" style="font-size:.92rem;gap:8px"><input type="checkbox" data-act="toggle-timer" ${S.settings.timer ? 'checked' : ''}> Show the countdown timer on timed tests (the official-format test is always timed)</label></div>
      ${setupCard()}
      ${exams.length ? `<div class="card"><h3 style="margin-bottom:10px">History</h3><div class="table-wrap"><table class="plain"><thead><tr><th>Date</th><th>Test</th><th>Score</th><th>Calibration</th><th></th></tr></thead><tbody>
        ${exams.map((e, k) => { const cm = e.review.filter(r => !r.correct && r.conf >= 4).length, g = e.review.filter(r => r.correct && r.conf <= 2).length;
          return `<tr><td>${fmtDate(e.date)}</td><td>${testLabel(e)}</td><td class="tnum">${e.score}/${e.total} (${e.pct}%) ${e.kind !== 'starter' ? `<span class="pill ${e.pct >= barFor(e) ? 'good' : 'bad'}">${e.pct >= barFor(e) ? 'PASS' : 'BELOW ' + barFor(e) + '%'}</span>` : ''}</td><td class="muted" style="font-size:.9rem">${e.noConf ? 'no confidence ratings' : `${cm} confident miss${cm === 1 ? '' : 'es'}, ${g} guess${g === 1 ? '' : 'es'}`}</td><td><button class="btn small ghost" data-act="go" data-arg="results:${S.exams.length - 1 - k}">Review</button></td></tr>`; }).join('')}
      </tbody></table></div></div>` : ''}
    </div>`;
  }
  function setupCard() {
    if (testsLocked('full')) return '';
    const s = currentSetup(); const std = apportion(REAL_N, pctWeights());
    return `<div class="card lift stack" id="setup"><div><h3>Set up a test</h3><p class="ink2">Take the real exam's format, or choose your own question count, time limit, and domain mix.</p></div>
      <div class="row spread" style="align-items:center;gap:10px;flex-wrap:wrap"><div style="flex:1;min-width:240px"><strong>Standard: the real exam's format.</strong> <span class="ink2">${REAL_N} questions in ${REAL_MIN} minutes, weighted like the real exam: ${TESTED_IDS.filter(d => std[d]).map(d => `${std[d]} ${DOMAINS[d].short}`).join(', ')}. No confidence question, just answers, like the real thing. Counts toward qualifying.</span></div><button class="btn primary" data-act="start-standard">Start standard test</button></div>
      <div class="setup-grid"><label class="field">Questions (5 to ${MAX_N})<input type="number" id="su-n" min="5" max="${MAX_N}" value="${s.n}"></label><label class="field">Time limit in minutes (0 for none)<input type="number" id="su-min" min="0" max="600" value="${s.minutes}"></label></div>
      <div class="field">Domain mix as relative weights (the exam's percentages are the defaults; 0 leaves a domain out)<div class="setup-grid">${TESTED_IDS.map(d => `<label class="field"><span>${esc(DOMAINS[d].short)} <span class="muted">(exam ${DOMAINS[d].pct}%)</span></span><input type="number" class="su-w" data-d="${d}" min="0" max="100" value="${s.weights[d]}"></label>`).join('')}</div></div>
      <p class="ink2" id="su-preview" style="font-size:.95rem">${setupPreview(s)}</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" data-act="start-custom">Start custom test</button><button class="btn ghost small" data-act="setup-reset">Reset to exam defaults</button><span class="muted" style="font-size:.9rem">Custom tests feed your weak topics and retraining but do not count toward qualifying.</span></div></div>`;
  }
  const nextFlowKind = () => S.exams.some(e => e.kind === 'full' || e.kind === 'practice') ? 'practice' : 'full';
  function startExam(kind, setup) {
    let items, minutes = kind === 'starter' ? 0 : EXAM_MINUTES, quotas = null; let pbqItems = [];
    if (kind === 'starter') items = buildStarter();
    else {
      if (setup) { quotas = apportion(setup.n, setup.weights); minutes = clampMin(setup.minutes); }
      // The official-format test opens with PBQs, like the real exam. Practice, starter, and custom
      // tests never carry one. quotas here are the multiple-choice quotas the tasks were taken from.
      if (setup && setup.mode === 'standard' && (T.pbqInTest || 0) > 0 && pbqIds.length) {
        pbqItems = pickPbqs(T.pbqInTest, setup.n); quotas = cutQuotas(quotas, pbqItems);
        // A new test is a new attempt: the working answers a PBQ holds from an earlier test in this
        // page session are not answers to this one, so each pick starts empty rather than opening
        // with the last attempt's typed and selected answers already in place and graded.
        pbqItems.forEach(id => { pbqUiMap['test:' + id] = { order: {}, answers: {}, sel: {}, checked: false }; });
      }
      items = buildExam(quotas);
    }
    const tasks = pbqItems.reduce((n, id) => n + PBQS[id].tasks.length, 0);
    const meta = setup ? { mode: setup.mode, n: setup.n, minutes, weights: setup.weights, quotas, count: items.length + tasks } : null;
    // Only the starter test asks a sureness question; every other test is scored on the answer alone, like the real exam.
    S.active = { kind, items: pbqItems.map(id => ({ pbq: id })).concat(items.map(slim)), i: 0, answers: [], sel: null, conf: null, submitted: false, startedAt: Date.now(), minutes, setup: meta, noConf: kind !== 'starter' };
    go('exam');
  }
  function finishExam() {
    const ex = S.active; const items = ex.items.map(fat);
    let score = 0; const byDomain = {}; DOMAIN_IDS.forEach(d => { byDomain[d] = { c: 0, t: 0 }; });
    const review = [];
    items.forEach((q, k) => {
      // A PBQ: every task is one question. Each one is graded now, recorded against the PBQ's lesson
      // like any answer, and carried into the review as an inline pseudo-question, so the results
      // page, the strength chart, and retraining read it the way they read a generated question.
      if (isPbqItem(q)) {
        const pbq = PBQS[q.pbq]; if (!pbq) return;
        const a = ex.answers[k] || { pbq: q.pbq, answers: {} }; const scores = {};
        pbq.tasks.forEach(t => {
          const g = FRAPbq.grade(t, a.answers[t.id]); scores[t.id] = g.score;
          const pq = pbqPseudoQ(pbq, t); const conf = g.correct ? 4 : 3;
          const res = recordAnswer(pq, g.correct ? 0 : -1, conf);
          const d = pbq.domain; byDomain[d].t++; if (res.correct) { byDomain[d].c++; score++; }
          review.push({ q: pq, choice: g.correct ? 0 : -1, pick: FRAPbq.answerText(t, a.answers[t.id]), conf, correct: res.correct, pbq: pbq.id, task: t.id, score: g.score });
        });
        // A test records the PBQ's best score, never its done flag: done is earned on the PBQs tab,
        // where every task shows its why and can be retried.
        const right = pbq.tasks.filter(t => scores[t.id] === 1).length; const ps = pbqStat(pbq.id);
        ps.tasks = scores; ps.best = Math.max(ps.best || 0, pbq.tasks.length ? right / pbq.tasks.length : 0); ps.at = Date.now();
        return;
      }
      const a = ex.answers[k] || { choice: -1, conf: 1, skipped: true };
      // Without a confidence rating, a right answer counts as sure (4) and a wrong one as plain wrong (3).
      const conf = ex.noConf || a.conf == null ? (a.choice === q.c ? 4 : 3) : a.conf;
      const res = recordAnswer(q, a.choice, conf);
      const d = L[q.t].domain; byDomain[d].t++; if (res.correct) { byDomain[d].c++; score++; }
      review.push({ q: slim(q), choice: a.choice, pick: a.choice >= 0 ? q.a[a.choice] : null, conf, correct: res.correct });
    });
    // One task is one question, so the count comes from the review, not the item list.
    const total = review.length; const p = pct(score, total);
    const rec = { id: 'x-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: Date.now(), kind: ex.kind, score, total, pct: p, byDomain, review, seconds: Math.round((Date.now() - ex.startedAt) / 1000), minutes: ex.minutes, setup: ex.setup || null, noConf: !!ex.noConf };
    // Which PBQs this attempt used, so the next official-format test can draw different ones. Only a
    // record that carried PBQs gets the field; every other record keeps the shape it has always had.
    const usedPbqs = items.filter(isPbqItem).map(x => x.pbq); if (usedPbqs.length) rec.pbqs = usedPbqs;
    S.exams.push(rec); const examIdx = S.exams.length - 1;
    if (ex.kind === 'starter') { S.plan = planFromStarter(rec, examIdx); if (!S.plan.lessons.length) S.plan = null; S.path = null; markPathChanged(); }
    else if (ex.kind === 'custom') {
      // Custom tests train and feed the weak-topic list but never count toward qualifying, and never replace a retraining plan still in progress.
      if (!S.plan || !planRemaining().length) { const plan = planFromTest(rec, examIdx); S.plan = plan.lessons.length ? plan : null; }
    } else {
      // Recomputed from the whole log rather than incremented, so this path and the merge
      // replay in engine/merge.js can never disagree about the passes or the official pass.
      const r = FRAMerge.recomputeQualification(S.exams, RULE_OPTS());
      S.passes = r.passes; S.official = r.official;
      const plan = planFromTest(rec, examIdx); S.plan = plan.lessons.length ? plan : null;
    }
    S.active = null;
    S.view = { name: 'results', arg: String(examIdx) }; save();
    if (window.FRASync) FRASync.pushNow();
    return viewResults(String(examIdx));
  }
  // The plain-words breakdown behind a retraining score or a weakest-topic row.
  function whyText(x) {
    const parts = [];
    if (x.here) parts.push(x.here === 1 ? 'missed here' : `missed ${x.here} here`);
    if (x.before) parts.push(x.before === 1 ? 'missed on your last test' : `missed ${x.before} on your last test`);
    if (x.cpWrong) parts.push(`checkpoint ${Math.max(0, CHECKPOINT_N - x.cpWrong)} of ${CHECKPOINT_N}`);
    return parts.join(' · ');
  }
  // Where you stand: exam domains ranked strongest to weakest over the last two tests and recent
  // checkpoints (engine/strength.js), then the weakest topics. idx pins "this test".
  function strengthCard(idx) {
    const r = FRAStrength.compute(S, STRENGTH_META, idx);
    if (!r.hasData) return `<div class="card strength stack"><h3>Where you stand</h3><p class="ink2">Your first test fills this in.</p></div>`;
    const bars = r.domains.map(d => `<div class="bar-row"><span class="label">${esc(d.short)} <span class="muted">${d.pct}%</span>${d.thisTest ? `<span class="tag muted">this test ${d.thisTest.c}/${d.thisTest.t}</span>` : ''}</span><div class="track"><i class="${d.acc == null ? 'dim' : ''}" style="width:${d.acc == null ? 100 : d.acc}%"></i></div><span class="value">${d.acc == null ? '&mdash;' : d.acc + '%'}</span></div>`).join('');
    const weak = r.weakest.length ? `<div class="weakest stack" style="gap:8px"><h3>Weakest topics</h3><div class="topic-list">${r.weakest.map(x => `<div class="topic-item"><div><div class="t-title">${esc(x.title)}</div><div class="t-sub">${esc(DOMAINS[L[x.id].domain].short)} · ${esc(whyText(x))}</div></div><button class="btn small ghost" data-act="lesson" data-arg="${x.id}">Lesson</button></div>`).join('')}</div></div>` : '';
    return `<div class="card strength stack"><div><h3>Where you stand</h3><p class="muted" style="font-size:.9rem;margin-top:4px">Strongest to weakest. This test counts most, your previous test half, and your recent checkpoints half. The starter test is not included.</p></div><div class="bars">${bars}</div>${weak}</div>`;
  }
  // The path picker: a depth per missed topic, presets for all of them, and the estimate for what is left.
  function retrainCard(idx) {
    const plan = S.plan; const rem = planRemaining(); const p = presetOf(plan);
    const presets = ['suggested', 'drill', 'lesson', 'deep'].map(k => `<button class="chip preset" data-act="retrain-preset" data-arg="${k}" aria-pressed="${p === k}">${PRESET_LABEL[k]}</button>`).join('') + (p === 'custom' ? `<span class="chip preset" data-arg="custom" aria-pressed="true">Custom</span>` : '');
    const rows = plan.lessons.map(en => { const l = L[en.id]; if (!l) return ''; const m = modeOf(en); const done = planDone(en.id);
      return `<div class="retrain-row ${done ? 'done' : ''}" data-id="${en.id}"><div class="row spread" style="gap:8px;align-items:flex-start"><div><div class="t-title">${esc(l.title)}</div><div class="t-sub">${esc(DOMAINS[l.domain].short)}${en.why ? ' · ' + esc(whyText(en.why)) : ''}${en.suggested ? ` · suggested: ${MODE_LABEL[en.suggested].toLowerCase()}` : ''}</div></div>${done ? '<span class="pill good">DONE</span>' : `<button class="btn small ghost" data-act="retrain-open" data-arg="${en.id}">Open</button>`}</div><div class="modes">${MODES.map(k => `<button class="chip mode" data-act="retrain-mode" data-arg="${en.id}:${k}" aria-pressed="${m === k}">${MODE_SHORT[k]}</button>`).join('')}</div></div>`; }).join('');
    const startBtn = rem.length ? `<button class="btn primary" data-act="retrain-start">${rem.length < plan.lessons.length ? 'Continue retraining' : 'Start retraining'}</button>` : '';
    return `<div class="card lift stack retrain-card"><div class="row spread"><div><div class="eyebrow">Retraining</div><h3>${rem.length ? `${plural(rem.length, 'topic')} to retrain, about ${planMinutes(rem)} minutes` : 'Retraining complete'}</h3><p class="ink2">Pick a depth for each topic, or one depth for all of them. Drill: a refresher, then questions until three in a row. Lesson: the lesson and its checkpoint. Extended: the lesson with its deeper explanation, then the checkpoint. You can take the next test at any time, finished or not.</p></div>${startBtn}</div>
      <div class="preset-row row" style="gap:6px;flex-wrap:wrap">${presets}</div>
      <div class="stack" style="gap:8px">${rows}</div>
      <p class="muted" style="font-size:.9rem">How the suggestion works: one miss with no history suggests a drill. A repeat miss suggests the lesson. Missed on both of your last two tests, or a failed checkpoint too, suggests the extended lesson. Your last test counts half as much as this one; the starter test never counts.</p>
      <div class="row">${startBtn}<button class="btn ghost small" data-act="go" data-arg="tutorial">See the full plan</button></div></div>`;
  }
  // A custom test taken while retraining from another test is still in progress does not replace
  // that plan on its own; the learner can keep going or rebuild from this test's misses.
  function planInProgressCard(idx) {
    const src = S.exams[S.plan.examIdx]; const rem = planRemaining();
    return `<div class="card lift stack"><div><div class="eyebrow">Retraining in progress</div><h3>${plural(rem.length, 'topic')} left from your ${src ? testLabel(src).toLowerCase() : 'test'}${src ? ` on ${fmtDate(src.date)}` : ''}</h3><p class="ink2">This custom test does not replace it. Keep going, or build a new path from this test's misses instead.</p></div><div class="row"><button class="btn primary" data-act="retrain-start">Continue retraining</button><button class="btn" data-act="retrain-adopt" data-arg="${idx}">Build a path from this test instead</button></div></div>`;
  }
  // A full or practice test with misses that is not the plan's source: usually an older test whose
  // plan a later test replaced. The learner can retrain from it instead.
  function olderTestCard(idx) {
    const later = !!(S.plan && S.plan.source === 'test' && S.plan.examIdx > idx);
    const replacing = !!(S.plan && !later && planRemaining().length);
    const note = later ? 'Your retraining now comes from a later test.' : replacing ? 'Retraining from this test would replace the tutorial you are on.' : 'Nothing is being retrained from this test yet.';
    return `<div class="card soft stack" style="gap:8px"><div class="eyebrow">Retraining</div><p class="ink2">${note} The misses below are still explained.</p><div class="row"><button class="btn small" data-act="retrain-adopt" data-arg="${idx}">Retrain from this test instead</button></div></div>`;
  }
  function viewResults(arg) {
    const idx = parseInt(String(arg).replace('results:', ''), 10); const e = S.exams[idx];
    if (!e) return viewTestsHub();
    const isStarter = e.kind === 'starter';
    const passed = e.pct >= barFor(e); const ringColor = isStarter ? 'var(--accent)' : passed ? 'var(--good)' : e.pct >= 70 ? 'var(--warn)' : 'var(--bad)';
    const misses = e.review.filter(r => !r.correct); const guesses = e.review.filter(r => r.correct && r.conf <= 2);
    const confident = misses.filter(r => r.conf >= 4).length;
    const mins = Math.max(1, Math.round(e.seconds / 60));
    const planIsFromThis = S.plan && S.plan.examIdx === idx; const rem = planIsFromThis ? planRemaining() : [];
    let headline, planCard;
    if (isStarter) {
      headline = e.pct >= 90 && !guesses.length ? 'Strong start.' : e.pct >= 60 ? 'A solid base with clear gaps.' : 'Starting from the ground up, which is fine.';
      const latest = idx === lastStarterIdx(); const chosen = S.path && S.path.examIdx === idx ? S.path.scope : null;
      if (latest && !chosen) {
        // The path choice: the tailored tutorial or the whole course, whatever the score.
        const tailored = planFromStarter(e, idx).lessons;
        planCard = `<div class="card lift stack path-choice"><div><div class="eyebrow">Choose your path</div><h3>A tailored tutorial, or the whole course?</h3><p class="ink2">Pick either one, whatever your score. Every lesson ends with a checkpoint, and the ${EXAM_N}-question test comes after the lessons. You can switch later from the Tutorial tab.</p></div>
          <div class="paths">
            <button class="option path" data-act="path" data-arg="tailored:${idx}"><span class="key">1</span><span><strong>Tailored tutorial</strong><br><span class="ink2">${tailored.length ? `${plural(tailored.length, 'lesson')}, about ${planMinutes(tailored)} minutes, chosen from these results. Missed ${ALL_WORD} questions in a domain: every lesson in it. Missed one, or guessed: its core lessons plus the exact topic.` : 'Nothing to teach from these results, so you go straight to the test.'}</span></span></button>
            <button class="option path" data-act="path" data-arg="full:${idx}"><span class="key">2</span><span><strong>The whole course</strong><br><span class="ink2">All ${plural(lessons.length, 'lesson')} in order, about ${fullCourseMinutes()} minutes. Lessons tied to a question you missed or guessed still open with your answer and the correct one.</span></span></button>
          </div></div>
          ${window.FRAAuth && !FRAAuth.isSignedIn() ? `<p class="muted">Studying on more than one device? <button class="btn ghost small" data-act="sign-in">Save my progress</button></p>` : ''}`;
      } else if (planIsFromThis && S.plan.scope === 'full') {
        planCard = `<div class="card lift stack"><div class="row spread"><div><div class="eyebrow">Your path: the whole course</div><h3>${plural(S.plan.lessons.length, 'lesson')} in order, about ${planMinutes(S.plan.lessons)} minutes</h3></div><button class="btn primary" data-act="lesson" data-arg="${rem.length ? rem[0].id : S.plan.lessons[0].id}">Start the course</button></div>
        <p class="ink2" style="font-size:.95rem">Lessons tied to a question you missed or guessed open with your answer and the correct one.</p>
        <div class="row"><button class="btn ghost small" data-act="go" data-arg="tutorial">See the full plan</button>${latest ? `<button class="btn ghost small" data-act="path" data-arg="tailored:${idx}">Switch to the tailored tutorial</button>` : ''}</div></div>`;
      } else {
        planCard = planIsFromThis ? `<div class="card lift stack"><div class="row spread"><div><div class="eyebrow">Your tutorial</div><h3>${plural(S.plan.lessons.length, 'lesson')}, about ${planMinutes(S.plan.lessons)} minutes</h3></div><button class="btn primary" data-act="lesson" data-arg="${rem.length ? rem[0].id : S.plan.lessons[0].id}">Start the tutorial</button></div>
        <div class="row" style="gap:8px">${TESTED_IDS.map(d => `<span class="pill ${S.plan.depth[d] === 'rebuild' ? 'bad' : S.plan.depth[d] === 'core' ? 'warn' : S.plan.depth[d] === 'light' ? '' : 'good'}">${DOMAINS[d].short}: ${S.plan.depth[d] === 'rebuild' ? 'all lessons' : S.plan.depth[d] === 'core' ? 'core lessons' : S.plan.depth[d] === 'light' ? 'light review' : 'solid'}</span>`).join('')}</div>
        <p class="ink2" style="font-size:.95rem">Missed ${ALL_WORD} questions in a domain: you get every lesson in that domain. Missed one, or guessed: you get that domain's core lessons plus the exact topic. Confident and correct on ${ALL_WORD}: nothing from that domain.</p>
        <div class="row"><button class="btn ghost small" data-act="go" data-arg="tutorial">See the full plan</button>${latest ? `<button class="btn ghost small" data-act="path" data-arg="full:${idx}">Switch to the whole course</button>` : ''}</div></div>`
        : `<div class="ready-banner"><strong>Every answer right and confident.</strong> There is nothing to teach yet, so the ${EXAM_N}-question test is next. <button class="btn primary small" data-act="start-exam" data-arg="full" style="margin-left:8px">Start it</button>${latest ? `<button class="btn small" data-act="path" data-arg="full:${idx}" style="margin-left:8px">Do the whole course instead</button>` : ''}</div>`;
      }
    } else {
      headline = passed ? (S.official && S.official.examIdx === idx ? 'Official-format test passed. You are cleared to book the exam.' : 'Passing score.') : e.pct >= 70 ? 'Close. Not there yet.' : 'Below the line. Now you know what to retrain.';
      planCard = planIsFromThis ? retrainCard(idx)
        : e.kind === 'custom' && misses.length && S.plan && S.plan.source === 'test' && planRemaining().length ? planInProgressCard(idx)
        : e.kind !== 'custom' && misses.length ? olderTestCard(idx)
        : e.kind === 'custom' ? `<div class="ready-banner"><strong>${misses.length || guesses.length ? 'Your misses and guesses now feed your weak-topic list.' : 'No misses and no guesses.'}</strong> Custom tests do not count toward qualifying. <button class="btn primary small" data-act="go" data-arg="exam" style="margin-left:8px">Set up another</button></div>`
        : `<div class="ready-banner"><strong>${e.noConf ? 'No misses.' : 'No misses and no guesses.'}</strong> ${stage() === 'ready' ? 'You are cleared to book the exam.' : stage() === 'official' ? 'You have qualified; the official-format test is the final step.' : 'Nothing to retrain. Keep your last five strong with another practice test.'} ${stage() === 'official' ? `<button class="btn primary small" data-act="start-standard" style="margin-left:8px">Official-format test</button>` : stage() !== 'ready' ? `<button class="btn primary small" data-act="start-exam" data-arg="practice" style="margin-left:8px">Practice test</button>` : ''}</div>`;
    }
    // Each miss: what you picked, what was right, and why -- the bank's explanation says why the
    // correct answer is correct and, for most questions, why the others are not. The lesson link
    // is optional; the learner can read the review and go straight to the next test.
    // A missed PBQ task reads the same way: the prompt, what the learner built, the expected answer,
    // the why, and the PBQ's lesson. Its answer has no option letter, so pickText is skipped.
    const reviewItem = (r, wrong) => { const q = fat(r.q); if (!q) return '';
      const head = `<div class="row" style="gap:6px;margin-bottom:4px"><span class="pill ${wrong ? (e.noConf || r.conf >= 4 ? 'bad' : 'warn') : 'warn'}">${e.noConf ? (wrong ? 'Wrong' : 'Right') : KIND_LABEL[kindOf(r.correct, r.conf)]}</span><span class="pill">${DOMAINS[L[q.t].domain].short}</span></div>`;
      const lesson = `<div class="ans muted row" style="gap:6px;flex-wrap:wrap">Lesson: ${esc(L[q.t].title)} · <button class="btn small ghost" data-act="lesson" data-arg="${q.t}">Review the lesson</button>${fbBtn(q, e.kind + '-results')}</div>`;
      if (q.pbq) return `<div class="review-item">${head}<div class="stem">PBQ task: ${inline(q.q)}</div>${wrong ? `<div class="ans"><span class="ink2">Your answer:</span> <span style="color:var(--bad)">${esc(r.pick == null ? 'nothing' : r.pick)}</span></div>` : ''}<div class="ans"><span class="ink2">Correct answer:</span> <span style="color:var(--good)">${esc(q.a[0])}</span></div><div class="ans"><span class="ink2">Why:</span> ${inline(q.e)}</div>${lesson}</div>`;
      return `<div class="review-item">${head}<div class="stem">${esc(q.q)}</div>${wrong ? `<div class="ans"><span class="ink2">Your answer:</span> <span style="color:var(--bad)">${pickText(q, r, wrong) || 'skipped'}</span></div>` : ''}<div class="ans"><span class="ink2">Correct answer:</span> <span style="color:var(--good)">${letters[q.c]}. ${esc(q.a[q.c])}</span></div><div class="ans"><span class="ink2">Why:</span> ${esc(q.e)}</div>${lesson}</div>`; };
    // The next step, offered at the top and the bottom so the review never traps the learner.
    const nk = nextFlowKind();
    const nextBtn = isStarter ? '' : testsLocked('full') ? `<button class="btn primary" data-act="upgrade">Unlock the full course</button>`
      : e.kind === 'custom' ? `<button class="btn primary" data-act="go" data-arg="exam">Set up another test</button>`
      : stage() === 'official' ? `<button class="btn primary" data-act="start-standard">Take the official-format test</button>`
      : stage() === 'ready' ? `<button class="btn primary" data-act="start-exam" data-arg="practice">One more practice test</button>`
      : `<button class="btn primary" data-act="start-exam" data-arg="${nk}">Next ${nk === 'full' ? `${EXAM_N}-question test` : 'practice test'}</button>`;
    return `<div class="content stack" style="gap:18px">
      <div class="row spread" style="align-items:flex-end;gap:12px;flex-wrap:wrap"><div><div class="eyebrow">${testLabel(e)} · ${fmtDate(e.date)} · ${mins} min${e.minutes ? ` of ${e.minutes}` : ''}</div><h1>${headline}</h1></div>${nextBtn}</div>
      <div class="card lift"><div class="score-hero"><div class="score-ring" style="--pct:${e.pct};--ring-color:${ringColor}"><div>${e.pct}%</div></div>
        <div class="stack" style="gap:8px"><div><strong>${e.score} of ${e.total} correct</strong>${e.noConf ? '' : ` (${e.score - guesses.length} sure, ${guesses.length} guessed)`}, ${misses.length} wrong. ${isStarter ? 'The starter test measures where to begin, not whether you would pass.' : `${esc(course.realExamNote)} Practice tests here pass at ${PASS_PCT}%; the official-format test uses the real exam's passing score, ${OFFICIAL_PCT}%.`}</div>
        <div class="row" style="gap:8px">${e.noConf ? '' : `<span class="pill ${confident ? 'bad' : 'good'}">${confident} confident miss${confident === 1 ? '' : 'es'}</span><span class="pill ${guesses.length ? 'warn' : 'good'}">${guesses.length} guess${guesses.length === 1 ? '' : 'es'}</span>`}${!isStarter ? (e.kind === 'custom' ? '<span class="pill">not counted toward qualifying</span>' : `<span class="pill ${S.passes >= PASSES_NEEDED ? 'good' : ''}">${S.passes} of your last ${PASS_WINDOW} passed</span>`) : ''}</div>
        <div class="muted" style="font-size:.9rem">${e.noConf ? 'No confidence ratings on this test, like the real exam. Every wrong answer is explained below and goes into your retraining.' : 'A confident miss is wrong at confidence 4 or 5. A guess is right at confidence 1 or 2. Both go into your tutorial.'}</div></div></div></div>
      ${isStarter ? `<div class="card stack"><h3>By domain</h3><div class="bars">${TESTED_IDS.map(d => `<div class="bar-row"><span class="label">${DOMAINS[d].short}</span><div class="track"><i style="width:${pct(e.byDomain[d].c, e.byDomain[d].t)}%"></i></div><span class="value">${e.byDomain[d].c}/${e.byDomain[d].t}</span></div>`).join('')}</div></div>` : strengthCard(idx)}
      ${planCard}
      ${misses.length ? `<div class="card"><h3 style="margin-bottom:6px">Wrong answers explained (${misses.length})</h3>${misses.map(r => reviewItem(r, true)).join('')}</div>` : ''}
      ${guesses.length ? `<div class="card"><h3 style="margin-bottom:6px">Right, but you were not sure (${guesses.length})</h3><p class="muted" style="font-size:.9rem;margin-bottom:6px">These count as gaps. Read why the answer is right so it stops being a guess.</p>${guesses.map(r => reviewItem(r, false)).join('')}</div>` : ''}
      <div class="row">${nextBtn}<button class="btn ghost" data-act="go" data-arg="home">Home</button><button class="btn ghost" data-act="go" data-arg="exam">All tests</button></div>
    </div>`;
  }

  // ---------- drills (optional extra practice on weak topics) ----------
  function viewTrain() {
    const tr = S.active && S.active.kind === 'train' ? S.active : null;
    if (!entitled()) return `<div class="content stack" style="gap:18px"><div><div class="eyebrow">Drills</div><h1>Extra practice on weak topics</h1></div>${paywall('Drilling')}</div>`;
    if (!tr) {
      const weak = weakTopics();
      return `<div class="content stack" style="gap:18px">
        <div><div class="eyebrow">Drills</div><h1>Extra practice on weak topics</h1><p class="ink2" style="margin-top:6px">Drills are optional and run alongside your tutorial. A session covers up to three of your weakest topics: a quick refresher, then questions with instant feedback. Miss one and it comes back reworded a few questions later. A topic is done after three confident correct answers in a row.</p></div>
        ${weak.length ? `<div class="card lift stack"><div class="row spread"><div><h3>${plural(weak.length, 'topic')} need work</h3><p class="ink2">About 15 minutes per session.</p></div><button class="btn primary" data-act="start-train">Start session</button></div><div class="topic-list">${weak.map(t => topicRow(t)).join('')}</div></div>`
          : `<div class="card lift stack"><h3>No weak topics on record</h3><p class="ink2">${S.exams.length ? 'Everything you have been tested on is mastered.' : 'Take the starter test first and the weak-topic list will build itself.'}</p><div class="row"><button class="btn" data-act="pick-train">Drill a topic anyway</button></div></div>`}
      </div>`;
    }
    if (tr.phase === 'pick') {
      return `<div class="content stack" style="gap:18px"><div><div class="eyebrow">Drills</div><h1>Pick a topic to drill</h1></div>
        <div class="stack" style="gap:6px">${lessons.map(l => `<button class="option" data-act="train-topic" data-arg="${l.id}" style="align-items:center"><span class="led ${ledClass(l.id)}"></span><span style="flex:1">${esc(l.title)} <span class="muted">· Unit ${l.unit.n}</span></span><span class="pill">${topicPriority(l.id)} pts</span></button>`).join('')}</div>
        <button class="btn ghost" data-act="abandon-train">Cancel</button></div>`;
    }
    if (tr.ti >= tr.topics.length) {
      const done = tr.log; const c = done.filter(x => x.correct).length; const still = weakTopics();
      const fromPlan = !!tr.fromPlan; const topic0 = tr.topics[0];
      S.active = null; save();
      if (fromPlan && L[topic0]) {
        // A retraining drill: done means three in a row (the entry is complete); otherwise ten
        // questions went by without one, and the learner can drill again or take the lesson instead.
        const finished = planDone(topic0); const next = planRemaining()[0]; const st = stage();
        const nextBtn = next ? `<button class="btn primary" data-act="retrain-open" data-arg="${next.id}">Next: ${esc(L[next.id].title)}${modeOf(next) !== 'lesson' ? ` (${MODE_SHORT[modeOf(next)].toLowerCase()})` : ''}</button>`
          : st === 'official' ? `<button class="btn primary" data-act="start-standard">Retraining complete. Take the official-format test</button>`
          : st === 'ready' ? `<button class="btn primary" data-act="go" data-arg="ready">Retraining complete. See your readiness report</button>`
          : `<button class="btn primary" data-act="start-exam" data-arg="${nextFlowKind()}">Retraining complete. Take the next test</button>`;
        const none = !finished && !done.length;   // a topic with no drill questions at all
        return `<div class="content stack" style="gap:18px"><div><div class="eyebrow">Drill</div><h1>${finished ? 'Topic done.' : none ? 'No questions to drill.' : 'Still shaky.'}${none ? '' : ` ${c} of ${done.length} correct`}</h1><p class="ink2" style="margin-top:6px">${finished ? `Three in a row on ${esc(L[topic0].title)}. That counts as retrained.` : none ? `${esc(L[topic0].title)} has no drill questions yet. Take the lesson instead.` : `Ten questions on ${esc(L[topic0].title)} without three in a row. Drill it again, or switch this topic to the lesson.`}</p></div>
          <div class="row" style="flex-wrap:wrap">${finished ? nextBtn : `${none ? '' : `<button class="btn primary" data-act="retrain-open" data-arg="${topic0}">Drill it again</button>`}<button class="btn ${none ? 'primary' : ''}" data-act="retrain-switch" data-arg="${topic0}">Switch this topic to the lesson</button>`}<button class="btn ghost" data-act="go" data-arg="tutorial">Back to your tutorial</button></div></div>`;
      }
      return `<div class="content stack" style="gap:18px"><div><div class="eyebrow">Drill session complete</div><h1>${c} of ${done.length} correct</h1></div>
        <div class="card lift stack"><h3>Topics covered</h3><div class="topic-list">${tr.topics.map(t => `<div class="topic-item"><div><div class="t-title">${esc(L[t].title)}</div><div class="t-sub">${topicMastered(t) ? 'Mastered' : `${topicPriority(t)} priority points remaining`}</div></div><span class="pill ${topicMastered(t) ? 'good' : 'warn'}">${topicMastered(t) ? 'DONE' : 'KEEP GOING'}</span></div>`).join('')}</div></div>
        <div class="row">${still.length ? `<button class="btn primary" data-act="start-train">Next session (${still.length} left)</button>` : ''}<button class="btn ghost" data-act="go" data-arg="home">Home</button></div></div>`;
    }
    const topic = tr.topics[tr.ti]; const l = L[topic];
    const header = `<div class="row spread"><div class="row" style="gap:8px"><span class="pill accent">Topic ${tr.ti + 1} of ${tr.topics.length}</span><span class="pill">${DOMAINS[l.domain].short}</span><span class="pill ${tr.streak >= 2 ? 'good' : ''}">streak ${tr.streak}/3</span></div><button class="btn ghost small" data-act="abandon-train">End session</button></div>`;
    if (tr.phase === 'lesson') {
      return `<div class="content stack" style="gap:18px">${header}
        <div class="row spread"><div><div class="eyebrow">Refresher</div><h1>${esc(l.title)}</h1></div><button class="btn small ghost fb-btn" data-act="fb-open" data-kind="lesson" data-arg="${topic}">&#9873; Feedback</button></div>
        <div class="hook"><span class="eyebrow">Remember</span><div>${inline(l.hook)}</div></div>
        <details class="lesson-fold" ${topicPriority(topic) >= 6 ? 'open' : ''}><summary>Read the full lesson</summary><article class="lesson-body">${renderBody(l.body)}</article></details>
        ${deepSection(topic)}
        <div class="row"><button class="btn primary lg" data-act="train-drills">Start drills</button></div></div>`;
    }
    if (tr.i >= tr.items.length) { extendQueue(tr); if (tr.i >= tr.items.length) { tr.ti++; tr.phase = 'lesson'; tr.i = 0; tr.items = []; tr.answers = []; tr.streak = 0; tr.drills = 0; save(); return viewTrain(); } }
    return `<div class="content stack" style="gap:18px">${header}
      <div class="card lift">${questionCard(tr, { immediate: true, title: esc(l.title) })}</div>
      <p class="muted" style="font-size:.9rem">Drill ${tr.drills + 1}. Three correct in a row completes this topic.</p></div>`;
  }
  // opts.plan marks a session opened from a retraining entry: its end screen leads to the next entry
  // (or the next test) instead of another weak-topic session, and End session returns to the tutorial.
  function startTrain(topics, opts) {
    const list = topics && topics.length ? topics : weakTopics().slice(0, 3);
    if (!list.length) { S.active = { kind: 'train', phase: 'pick' }; go('train'); return; }
    S.active = { kind: 'train', topics: list, ti: 0, phase: 'lesson', items: [], i: 0, answers: [], sel: null, conf: null, submitted: false, noConf: true, streak: 0, drills: 0, log: [], used: [], fromPlan: !!(opts && opts.plan) };
    go('train');
  }
  function extendQueue(tr) {
    const topic = tr.topics[tr.ti]; const used = new Set(tr.used || []);
    const fresh = pickForLesson(topic, 4, used, 0.4);
    if (!fresh.length) { const misses = tr.answers.filter(a => !a.correct).map(a => a.q); misses.forEach(q => tr.items.push(slim(fat(q)))); return; }
    fresh.forEach(q => { tr.items.push(slim(q)); tr.used.push(q.id); });
  }

  // ---------- progress ----------
  function viewProgress() {
    const mastered = lessons.filter(l => topicMastered(l.id)).length;
    return `<div class="wide stack" style="gap:18px">
      <div><div class="eyebrow">Progress</div><h1>${mastered} of ${lessons.length} topics mastered</h1></div>
      ${CERT ? (g => `<div class="card stack"><div class="row spread"><div><h3>Certificate of completion</h3><p class="ink2">${g.ok ? 'Earned. Open it to add your name and print it.' : 'Unlocks when every lesson is passed, every lab is done, and the official-format test is passed.'}</p></div><button class="btn ${g.ok ? 'primary' : ''}" data-act="go" data-arg="certificate">${g.ok ? 'Open' : 'What is left'}</button></div></div>`)(certGate()) : ''}
      <div class="card stack"><h3>Accuracy by domain</h3>${domainBars()}</div>
      <div class="card"><h3 style="margin-bottom:10px">Every topic</h3><div class="table-wrap"><table class="plain"><thead><tr><th>Unit</th><th>Lesson</th><th>Checkpoint</th><th>Answered</th><th>Priority</th><th>Status</th></tr></thead><tbody>
        ${lessons.map(l => { const ls = lstat(l.id); const t = S.topics[l.id] || { attempts: 0, correct: 0 }; const p = topicPriority(l.id); const m = topicMastered(l.id);
          return `<tr><td class="tnum muted">${l.unit.n}</td><td><button class="btn small ghost" data-act="lesson" data-arg="${l.id}" style="padding-left:0">${esc(l.title)}</button></td><td>${ls.status === 'passed' ? `<span class="pill good">passed ${ls.best}/${CHECKPOINT_N}</span>` : ls.status === 'read' ? '<span class="pill">read</span>' : '<span class="muted">—</span>'}</td><td class="tnum">${t.correct}/${t.attempts}</td><td class="tnum">${p}</td><td><span class="led ${m ? 'green' : t.attempts ? 'amber' : 'off'}" style="display:inline-block;vertical-align:middle"></span> ${m ? 'mastered' : t.attempts ? 'in progress' : 'not started'}</td></tr>`; }).join('')}
      </tbody></table></div></div>
      <div class="card stack"><h3>Move your progress to another device</h3><p class="ink2">Copy this code, paste it into the same box on your other device, and press Load. Progress and saved feedback live only in this browser otherwise.</p>
        <textarea class="io" id="io" spellcheck="false">${esc(JSON.stringify(exportable()))}</textarea>
        <div class="row"><button class="btn" data-act="copy">Copy</button><button class="btn" data-act="import">Load from box</button><span style="flex:1"></span><button class="btn danger small" data-act="reset">Reset everything</button></div></div>
    </div>`;
  }
  function exportable() { const c = JSON.parse(JSON.stringify(S)); c.active = null; return c; }

  function viewReady() {
    const recent = S.exams.filter(e => e.kind === 'practice' || e.kind === 'full').slice(-PASS_WINDOW); const st = stage(); const ready = st === 'ready';
    return `<div class="content stack" style="gap:18px">
      <div><div class="eyebrow">Readiness report</div><h1>${ready ? 'Book the exam.' : 'Not yet.'}</h1></div>
      ${ready ? `<div class="ready-banner stack"><strong>You scored ${PASS_PCT}% or better on ${S.passes} of your last ${recent.length} tests${recent.length ? ` (${recent.map(e => e.pct + '%').join(', ')})` : ''}, and passed the official-format test at ${S.official.pct}% against its passing score of ${OFFICIAL_PCT}%, within its time limit.</strong><p>${esc(course.realExamNote)} You have margin. Schedule it for the next week or two while the material is fresh, and do one drill session a day until then.</p></div>` : st === 'official' ? `<div class="card stack"><p>You have qualified: ${S.passes} of your last ${PASS_WINDOW} tests at ${PASS_PCT}% or better. The final step is the official-format test: ${REAL_N} questions in ${REAL_MIN} minutes, timed and weighted like the real exam, at ${OFFICIAL_PCT}% or better, the real exam's passing score.</p><div class="row"><button class="btn primary" data-act="start-standard">Start the official-format test</button></div></div>` : `<div class="card"><p>You need ${Math.max(0, PASSES_NEEDED - S.passes)} more pass${PASSES_NEEDED - S.passes === 1 ? '' : 'es'} at ${PASS_PCT}% or better among your last ${PASS_WINDOW} tests, then the official-format test.</p></div>`}
      <div class="card stack"><h3>Exam day</h3><ul style="margin:0;padding-left:20px;line-height:1.7">
        ${(course.examDay || []).map(t => `<li>${inline(t)}</li>`).join('')}
      </ul></div>
      <div class="row"><button class="btn" data-act="start-exam" data-arg="practice">One more practice test</button><button class="btn ghost" data-act="go" data-arg="home">Home</button></div>
    </div>`;
  }

  // ---------- certificate of completion ----------
  function certGate() {
    const lessonsLeft = lessons.filter(l => lstat(l.id).status !== 'passed').length;
    const labsLeft = labIds.filter(id => !labDone(id)).length;
    const officialLeft = S.official ? 0 : 1;
    // Earned once, earned for good: a lab Redo (which clears that lab's `done`) or any later
    // state change must not revoke a certificate already issued. S.certAt is stamped the first
    // time the page renders it, and S.official is kept in the condition so viewCertificate may
    // always dereference S.official.pct.
    const earned = !lessonsLeft && !labsLeft && !officialLeft;
    return { ok: earned || !!(S.certAt > 0 && S.official), lessonsLeft, labsLeft, officialLeft };
  }
  // The signed-in account's name when it has one, else the name typed on the certificate page.
  function certName() {
    const u = window.FRAAuth && FRAAuth.isSignedIn() ? FRAAuth.user() : null;
    return (u && u.name) || (S.settings.certName || '');
  }
  function viewCertificate() {
    if (!CERT) return viewProgress();
    const g = certGate();
    if (!g.ok) {
      return `<div class="content stack" style="gap:18px">
        <div><div class="eyebrow">Certificate of completion</div><h1>Not yet.</h1></div>
        <div class="card stack"><p>The certificate unlocks when every lesson is passed, every lab is done, and the official-format test is passed.</p>
          <ul style="margin:0;padding-left:20px;line-height:1.7">
            <li>${g.lessonsLeft ? `${plural(g.lessonsLeft, 'lesson')} left to pass` : 'Every lesson passed'}</li>
            ${labIds.length ? `<li>${g.labsLeft ? `${plural(g.labsLeft, 'lab')} left to finish` : 'Every lab done'}</li>` : ''}
            <li>${g.officialLeft ? 'The official-format test, not yet passed' : 'Official-format test passed'}</li>
          </ul>
          <div class="row"><button class="btn" data-act="go" data-arg="course">All lessons</button><button class="btn ghost" data-act="go" data-arg="progress">Progress</button></div></div>
      </div>`;
    }
    if (!S.certAt) { S.certAt = Date.now(); save(); }
    const name = certName(); const u = window.FRAAuth && FRAAuth.isSignedIn() ? FRAAuth.user() : null;
    const exam = course.exam || {};
    return `<div class="content stack" style="gap:18px">
      <div class="no-print row spread" style="align-items:flex-start"><div><div class="eyebrow">Certificate of completion</div><h1>Earned.</h1></div><div class="row"><button class="btn primary" data-act="print-cert" ${name ? '' : 'disabled'}>Print or save as PDF</button></div></div>
      ${u && u.name ? '' : `<div class="card no-print row" style="gap:10px;flex-wrap:wrap;align-items:flex-end"><label class="field" style="flex:1;min-width:220px">Your name, as it should appear<input type="text" id="cert-name" value="${esc(S.settings.certName || '')}" maxlength="80"></label><button class="btn" data-act="cert-name">Save name</button></div>`}
      <div class="certificate card">
        <div class="cert-brand"><span class="mark">FR</span> ${esc(course.brand)}</div>
        <div class="cert-title">Certificate of completion</div>
        <div class="cert-name">${name ? esc(name) : '<span class="muted">Your name</span>'}</div>
        <div class="cert-body">has completed <strong>${esc(course.name)}</strong>${exam.title ? `, preparation for the ${esc([exam.vendor, exam.title].filter(Boolean).join(' '))}${exam.code ? ` (${esc(exam.code)})` : ''}` : ''}: all ${lessons.length} lessons with their checkpoints${labIds.length ? `, all ${plural(labIds.length, 'lab')}` : ''}, and the official-format test at ${S.official.pct}%.</div>
        <div class="cert-date">${fmtDate(S.certAt)}</div>
      </div>
    </div>`;
  }

  // ---------- deeper explanations ----------
  function deepSection(id) {
    const l = L[id]; const deep = FRA.deep && FRA.deep[id]; if (!l || !deep) return '';
    if (deepOpen !== id) return `<div class="row deep-cta"><button class="btn" data-act="deep-toggle" data-arg="${id}">Need a deeper explanation?</button><span class="muted" style="font-size:.9rem">A slower walkthrough of this lesson with worked examples.</span></div>`;
    return `<section class="card deep stack" id="deep"><div class="row spread"><div><div class="eyebrow">Deeper explanation</div><h3>${esc(l.title)}, explained slowly</h3></div><button class="btn small ghost" data-act="deep-toggle" data-arg="${id}">Hide</button></div>
      <article class="lesson-body deep-body">${renderBody(deep)}</article>
      <div class="row spread"><button class="btn small ghost fb-btn" data-act="fb-open" data-kind="lesson" data-arg="${id}">&#9873; Feedback on this explanation</button><button class="btn small ghost" data-act="deep-toggle" data-arg="${id}">Hide</button></div></section>`;
  }

  // ---------- cheat sheet ----------
  function csBlock(b) {
    if (b.type === 'table') return `${b.title ? `<h3>${inline(b.title)}</h3>` : ''}<div class="table-wrap"><table class="cs-table"><thead><tr>${b.cols.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    if (b.type === 'list') return `<div class="cs-list ${b.cols === 2 ? 'two' : ''}">${b.title ? `<h3>${inline(b.title)}</h3>` : ''}<ul>${b.items.map(i => `<li>${inline(i)}</li>`).join('')}</ul></div>`;
    if (b.type === 'note') return `<div class="tip">${inline(b.text)}</div>`;
    return '';
  }
  // The Acronyms section: every glossary entry, alphabetical, with the acronym clickable for the deeper explanation.
  function acrSection(n) {
    if (!ACR_KEYS.length) return '';
    const keys = ACR_KEYS.slice().sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()) || a.localeCompare(b));
    return `<section class="cs-section cs-acronyms" id="cs-acronyms"><h2><span class="cs-num">${String(n).padStart(2, '0')}</span>Acronyms</h2><p class="ink2 cs-acr-intro">Every acronym used in this course, ${keys.length} in all. In lessons and on this sheet, hover over an acronym for the short version; click it, or click one below, for the longer explanation.</p><div class="table-wrap"><table class="cs-table acr-table"><thead><tr><th>Acronym</th><th>Stands for</th><th>Meaning</th></tr></thead><tbody>${keys.map(k => [ACR[k]].concat(ACR[k].alt ? [ACR[k].alt] : []).map((a, i) => `<tr><td><button class="acr-key" data-act="acr" data-arg="${esc(k)}" data-sense="${i}">${esc(k)}</button></td><td>${esc(a.full)}</td><td>${esc(a.tip)}</td></tr>`).join('')).join('')}</tbody></table></div></section>`;
  }
  function acrModal() {
    if (!acrOpen || !ACR[acrOpen.key]) return '';
    const a = acrEntry(acrOpen.key, acrOpen.sense);
    return `<div class="modal-back" data-act="acr-close"><div class="modal stack acr-modal" role="dialog" aria-modal="true" aria-labelledby="acr-title">
      <div><div class="eyebrow">Acronym</div><h3 id="acr-title"><span class="acr-big">${esc(acrOpen.key)}</span>${esc(a.full)}</h3></div>
      <p class="acr-tip-text"><strong>${esc(a.tip)}</strong></p>
      <div class="lesson-body acr-more">${renderBody(a.more || '')}</div>
      <div class="row spread"><button class="btn ghost small" data-act="acr-all">All acronyms</button><button class="btn primary" data-act="acr-close">Close</button></div>
    </div></div>`;
  }
  // Hover tooltip: one shared element, positioned under the acronym and kept inside the viewport.
  let acrTipEl = null;
  function acrShow(el) {
    const a = acrEntry(el.dataset.arg, el.dataset.sense); if (!a) return;
    if (!acrTipEl) { acrTipEl = document.createElement('div'); acrTipEl.className = 'acr-tip'; acrTipEl.id = 'acr-tip'; acrTipEl.setAttribute('role', 'tooltip'); document.body.appendChild(acrTipEl); }
    acrTipEl.innerHTML = `<b>${esc(el.dataset.arg)}: ${esc(a.full)}</b>${esc(a.tip)}`;
    acrTipEl.style.maxWidth = Math.min(340, window.innerWidth - 16) + 'px'; acrTipEl.style.display = 'block';
    const r = el.getBoundingClientRect(); const tw = acrTipEl.offsetWidth, th = acrTipEl.offsetHeight;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - tw / 2, window.innerWidth - tw - 8));
    let top = r.bottom + 8; if (top + th > window.innerHeight - 8) top = r.top - th - 8;
    acrTipEl.style.left = left + 'px'; acrTipEl.style.top = Math.max(8, top) + 'px';
  }
  function acrHide() { if (acrTipEl) acrTipEl.style.display = 'none'; }

  function viewCheatsheet() {
    const cs = FRA.cheatsheet; if (!cs) return '<div class="content"><p>No cheat sheet loaded.</p></div>';
    const intro = S.view.arg === 'intro';
    if (!S.seen.cheat) { S.seen.cheat = true; save(); }
    const printBtn = `${/^http/.test(location.protocol) ? `<a class="btn" href="/${esc(course.id)}/flashcards/">Flashcards</a>` : ''}<button class="btn primary" data-act="print-cheat">Print or save as PDF</button>`;
    return `<div class="wide cs stack" style="gap:16px">
      <div class="no-print row spread" style="align-items:flex-start">
        <div><div class="eyebrow">Cheat sheet</div><h1>${esc(cs.title)}</h1><p class="ink2" style="margin-top:6px;max-width:720px">${esc(cs.intro)}</p></div>
        <div class="row">${printBtn}</div>
      </div>
      ${intro ? `<div class="callout accent no-print"><strong>Start here.</strong><div class="ans">This sheet is everything the exam expects you to recall from memory. Print it now, or save it as a PDF, and keep it beside you through the course. When you are ready, the ${STARTER_N}-question starter test builds your tutorial.</div><div class="row" style="margin-top:6px"><button class="btn primary" data-act="cheat-continue">Continue to the starter test</button><button class="btn ghost" data-act="go" data-arg="home">Skip for now</button></div></div>` : ''}
      <nav class="cs-toc no-print" aria-label="Sections">${cs.sections.map((s, i) => `<a href="#cs-${s.id}">${i + 1}. ${esc(s.title)}</a>`).join('')}${ACR_KEYS.length ? `<a href="#cs-acronyms">${cs.sections.length + 1}. Acronyms</a>` : ''}</nav>
      <div class="print-only cs-print-head"><h1>${esc(cs.title)}</h1><p>${esc(cs.intro)}</p></div>
      ${cs.sections.map((s, i) => `<section class="cs-section" id="cs-${s.id}"><h2><span class="cs-num">${String(i + 1).padStart(2, '0')}</span>${esc(s.title)}</h2>${s.blocks.map(csBlock).join('')}</section>`).join('')}
      ${acrSection(cs.sections.length + 1)}
      <div class="row no-print">${printBtn}${intro ? `<button class="btn" data-act="cheat-continue">Continue to the starter test</button>` : `<button class="btn ghost" data-act="go" data-arg="home">Home</button>`}</div>
    </div>`;
  }
  function cheatCallout() {
    return `<div class="callout accent"><div class="row spread"><div><div class="eyebrow">New</div><strong>The memorization sheet</strong><div class="ans ink2">Every port, mask, standard, and step order the exam expects cold. Print it and keep it beside you.</div></div><div class="row"><button class="btn small" data-act="go" data-arg="cheatsheet">Open</button><button class="btn small" data-act="print-cheat">Print</button><button class="btn small ghost" data-act="cheat-dismiss">Dismiss</button></div></div></div>`;
  }
  // The lab kit, listed on Home until the kit lab (course.kitLab) is done. Spec section 2.
  function kitCard() {
    const kit = Array.isArray(course.kit) ? course.kit : [];
    if (!kit.length || (course.kitLab && labDone(course.kitLab))) return '';
    const lab = course.kitLab ? LABS[course.kitLab] : null; const l = lab ? L[lab.lesson] : null;
    return `<div class="card stack kit-card" style="gap:8px"><div class="row spread"><h3>Your lab kit</h3>${l ? `<button class="btn small" data-act="lesson" data-arg="${esc(l.id)}">Open the kit lab</button>` : ''}</div>
      <p class="ink2">About $60 to $100 of parts. No kit yet? Every kit lab also runs on the virtual meter.</p>
      <div class="lab-kit"><ul>${kit.map(k => `<li>${inline(k)}</li>`).join('')}</ul></div></div>`;
  }

  // ---------- feedback ----------
  function fbBtn(q, where) { const i = fbReg.push({ q, where }) - 1; return `<button class="btn small ghost fb-btn" data-act="fb-open" data-kind="question" data-arg="${i}" title="Report a problem with this question">&#9873; Flag</button>`; }
  function fbModal() {
    if (!fb) return '';
    const cats = FB_CATS[fb.kind === 'question' ? 'question' : fb.kind === 'lesson' ? 'lesson' : 'overall'];
    return `<div class="modal-back" data-act="fb-cancel"><div class="modal stack" role="dialog" aria-modal="true" aria-labelledby="fb-title">
      <div><div class="eyebrow">Feedback</div><h3 id="fb-title">${esc(fb.title)}</h3>${fb.sub ? `<p class="muted" style="font-size:.9rem;margin-top:4px">${esc(fb.sub)}</p>` : ''}${fb.note ? `<p class="ink2" style="font-size:.9rem;margin-top:4px">${esc(fb.note)}</p>` : ''}</div>
      ${fb.kind === 'lesson' ? `<div class="field">Rate this lesson: 1 is confusing, 10 is great${ratingChips(fb.ref.lesson, fb.rating != null ? fb.rating : null)}</div>` : ''}
      <label class="field">What is the issue?<select id="fb-cat">${fb.kind === 'lesson' ? '<option value="">Nothing in particular, just the rating</option>' : ''}${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
      <label class="field">Details${fb.kind === 'lesson' ? ' (optional with a rating)' : ''}<textarea id="fb-text" rows="4" placeholder="${fb.kind === 'lesson' ? 'What was unclear, wrong, or missing?' : 'What is wrong, and what should it say instead?'}"></textarea></label>
      <div class="row spread"><span class="muted" style="font-size:.85rem">Saved in this browser. Export it from the Feedback tab.</span><div class="row"><button class="btn ghost" data-act="fb-cancel">Cancel</button><button class="btn primary" data-act="fb-save">Save feedback</button></div></div>
    </div></div>`;
  }
  function saveFeedback(item) {
    const f = Object.assign({ id: 'fb-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now(), sent: false }, item);
    S.feedback = S.feedback || []; S.feedback.push(f); save();
    if (FEEDBACK_ENDPOINT && typeof fetch === 'function') {
      try { fetch(FEEDBACK_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ course: course.id }, f)) }).then(r => { if (r.ok) { f.sent = true; save(); } }).catch(() => { /* offline; stays local */ }); } catch (e) { /* ignore */ }
    }
    return f;
  }
  const FB_KIND = { question: 'Question', lesson: 'Lesson', unit: 'Unit', site: 'Website', page: 'Page', overall: 'Overall' };
  function fbContext(f) {
    const r = f.ref || {}; const l = r.lesson ? L[r.lesson] : null; const u = r.unit ? units.find(x => x.id === r.unit) : null;
    if (f.kind === 'question') return `${l ? l.title : 'Question'}${r.where ? ' · ' + (WHERE_LABEL[r.where] || r.where) : ''}`;
    if (l) return `${l.title} (Unit ${l.unit.n})`;
    if (u) return `Unit ${u.n}: ${u.title}`;
    if (f.kind === 'page') return `Page: ${r.view || ''}${r.arg ? ' ' + r.arg : ''}`;
    return f.kind === 'site' ? 'The website' : 'The course overall';
  }
  function feedbackReport() {
    const items = S.feedback || []; const rated = ratedLessons();
    const lines = [`# ${course.name} feedback (${plural(items.length, 'item')}, ${plural(rated.length, 'lesson rating')}, exported ${new Date().toISOString().slice(0, 10)})`, ''];
    if (rated.length) { lines.push('## Lesson ratings (1 confusing to 10 great)', ''); rated.forEach(id => lines.push(`- ${L[id].title} (${id}): ${S.ratings[id].r}/10`)); lines.push(''); }
    items.forEach((f, i) => {
      const r = f.ref || {}; const l = r.lesson ? L[r.lesson] : null;
      lines.push(`## ${i + 1}. ${FB_KIND[f.kind] || f.kind} · ${f.cat || 'Uncategorized'} · ${new Date(f.ts).toISOString().slice(0, 10)}`);
      lines.push(`- About: ${fbContext(f)}`);
      if (l) lines.push(`- Lesson id: ${l.id}`);
      if (f.rating != null) lines.push(`- Rating: ${f.rating}/10`);
      if (r.stem) { lines.push(`- Question${r.qid ? ' ' + r.qid : ' (generated at run time)'}: ${r.stem}`); (r.options || []).forEach((o, k) => lines.push(`  - ${letters[k]}. ${o}${k === r.correct ? ' (marked correct)' : ''}`)); }
      lines.push(`- Feedback: ${f.text || '(rating only)'}`, '');
    });
    return lines.join('\n');
  }
  const ratedLessons = () => Object.keys(S.ratings || {}).filter(id => L[id] && S.ratings[id] && S.ratings[id].r >= 1).sort((a, b) => L[a].index - L[b].index);
  function copyText(txt, msg) {
    const done = () => toast(msg || 'Copied');
    try { navigator.clipboard.writeText(txt).then(done, () => fallback()); } catch (err) { fallback(); }
    function fallback() { const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy'); } ta.remove(); }
  }
  function viewFeedback() {
    const items = (S.feedback || []).slice().reverse(); const rated = ratedLessons(); const any = items.length || rated.length;
    const mailto = FEEDBACK_EMAIL ? `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(course.name + ' feedback')}&body=${encodeURIComponent(feedbackReport().slice(0, 1800))}` : '';
    return `<div class="content stack" style="gap:18px">
      <div><div class="eyebrow">Feedback</div><h1>Help refine this course</h1><p class="ink2" style="margin-top:6px">Flag any question from its &#9873; button, rate any lesson from 1 to 10 at the end of the lesson or from its feedback button, or write anything here about a unit, a lesson, the site, or the course overall.</p></div>
      <div class="card lift stack">
        <h3>Send feedback</h3>
        <label class="field">About<select id="fb-area"><option value="overall">The course overall</option><option value="site">The website: bugs, design, usability</option><optgroup label="Units">${units.map(u => `<option value="unit:${u.id}">Unit ${u.n}: ${esc(u.title)}</option>`).join('')}</optgroup><optgroup label="Lessons">${lessons.map(l => `<option value="lesson:${l.id}">${esc(l.title)}</option>`).join('')}</optgroup></select></label>
        <label class="field">Type<select id="fb-cat">${FB_CATS.overall.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
        <label class="field">Your feedback<textarea id="fb-text" rows="5" placeholder="What should change, and why?"></textarea></label>
        <div class="row"><button class="btn primary" data-act="fb-save-page">Save feedback</button></div>
      </div>
      ${rated.length ? `<div class="card stack"><h3>Lesson ratings (${rated.length})</h3><div class="topic-list">${rated.map(id => `<div class="topic-item"><div><div class="t-title">${esc(L[id].title)}</div><div class="t-sub">Unit ${L[id].unit.n} · ${fmtDate(S.ratings[id].ts)}</div></div><div class="row"><span class="pill ${S.ratings[id].r >= 7 ? 'good' : S.ratings[id].r >= 4 ? 'warn' : 'bad'}">${S.ratings[id].r}/10</span><button class="btn small ghost" data-act="lesson" data-arg="${id}">Lesson</button></div></div>`).join('')}</div></div>` : ''}
      <div class="card stack">
        <div class="row spread"><h3>Saved feedback (${items.length})</h3><div class="row"><button class="btn small" data-act="fb-copy" ${any ? '' : 'disabled'}>Copy report</button><button class="btn small" data-act="fb-download" ${any ? '' : 'disabled'}>Download JSON</button>${mailto ? `<a class="btn small" href="${mailto}">Email</a>` : ''}${items.length ? `<button class="btn small danger" data-act="fb-clear">Clear all</button>` : ''}</div></div>
        ${items.length ? items.map(f => `<div class="review-item"><div class="row" style="gap:6px;margin-bottom:4px"><span class="pill accent">${FB_KIND[f.kind] || f.kind}</span><span class="pill">${esc(f.cat || '')}</span>${f.rating != null ? `<span class="pill ${f.rating >= 7 ? 'good' : f.rating >= 4 ? 'warn' : 'bad'}">${f.rating}/10</span>` : ''}<span class="muted" style="font-size:.85rem">${fmtDate(f.ts)}${f.sent ? ' · sent' : ''}</span><span style="flex:1"></span><button class="btn small ghost" data-act="fb-delete" data-arg="${f.id}">Delete</button></div><div class="stem">${esc(fbContext(f))}</div>${f.ref && f.ref.stem ? `<div class="ans muted">${esc(f.ref.stem)}</div>` : ''}<div class="ans">${f.text ? esc(f.text) : '<span class="muted">(rating only)</span>'}</div></div>`).join('') : '<p class="muted">Nothing saved yet.</p>'}
        <p class="muted" style="font-size:.85rem">Feedback stays in this browser and travels with the progress code on the Progress page. Copy the report and paste it into a message to the course author.</p>
      </div>
    </div>`;
  }

  // ---------- timer ----------
  function startTimer() {
    stopTimer(); if (!S.settings.timer && !isOfficial(S.active)) return;
    const tick = () => {
      const ex = S.active; if (!ex || !isTest(ex.kind) || !examMinutes(ex)) { stopTimer(); return; }
      const remain = examMinutes(ex) * 60 - Math.floor((Date.now() - ex.startedAt) / 1000);
      const el = $('#timer'); if (el) { const m = Math.max(0, Math.floor(remain / 60)), s = Math.max(0, remain % 60); el.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; el.classList.toggle('low', remain < 300); }
      if (remain <= 0) { stopTimer(); ex.i = ex.items.length; save(); toast('Time is up. Scoring your test.'); render(); }
    };
    tick(); timerHandle = setInterval(tick, 1000);
  }
  function stopTimer() { if (timerHandle) { clearInterval(timerHandle); timerHandle = null; } }

  // ---------- actions ----------
  function sessionForView() {
    const a = S.active; if (!a) return null;
    if (a.kind === 'checkpoint' && S.view.name === 'lesson' && S.view.arg === a.lesson) return a;
    if (isTest(a.kind) && S.view.name === 'exam') return a;
    if (a.kind === 'train' && S.view.name === 'train' && a.phase === 'drill') return a;
    return null;
  }
  // ---------- moving through a test ----------
  // A test scores nothing until it ends, so the learner can step back through answered questions, change an
  // answer, or fill a skipped one, like the real exam. The frontier is answers.length: questions before it are
  // answered (or skipped) and open for review; the one at it is new. The selection on screen is always the
  // answer, so leaving a reviewed question saves it; leaving the new question keeps its unsubmitted pick as a
  // draft that comes back when the learner returns to it.
  const testAnswer = (sess, sel, conf) => { const skipped = sel == null; return { choice: skipped ? -1 : sel, conf: sess.noConf ? null : skipped ? 1 : conf, skipped }; };
  // Reading a PBQ's tasks out of the mounted container: the answer a submitted PBQ carries in the session.
  function pbqTestAnswer(sess) {
    const p = PBQS[sess.items[sess.i].pbq]; if (!p) return { pbq: sess.items[sess.i].pbq, answers: {} };
    const el = $('#pbq'); const ui = pbqUi('test:' + p.id);
    return { pbq: p.id, answers: el ? FRAPbq.collect(el, p, ui) : (ui.answers || {}) };
  }
  function testLeave(sess) {
    // Leaving a submitted PBQ saves whatever its tasks hold now, the same way leaving a reviewed
    // question saves the selection on screen. The one at the frontier keeps its answers in the ui.
    if (isPbqItem(sess.items[sess.i])) { if (sess.i < sess.answers.length) sess.answers[sess.i] = pbqTestAnswer(sess); return; }
    if (sess.i < sess.answers.length) sess.answers[sess.i] = testAnswer(sess, sess.sel, sess.conf);
    else sess.draft = { sel: sess.sel, conf: sess.conf };
  }
  function testShow(sess, k) {
    sess.i = k; sess.submitted = false;
    const it = sess.items[k];
    if (isPbqItem(it)) { sess.sel = null; sess.conf = null; const a = sess.answers[k]; if (a && a.answers) { const ui = pbqUi('test:' + it.pbq); ui.answers = Object.assign({}, a.answers); ui.sel = {}; } return; }
    if (k < sess.answers.length) { const a = sess.answers[k]; sess.sel = a.skipped || a.choice < 0 ? null : a.choice; sess.conf = a.skipped ? null : a.conf; }
    else { const d = sess.draft || {}; sess.sel = d.sel == null ? null : d.sel; sess.conf = d.conf == null ? null : d.conf; sess.draft = null; }
  }
  // A pick on the starter without its sureness rating is not an answer yet, so it holds the learner on the question.
  // A PBQ has no sureness rating, so it never holds anyone.
  const testUnrated = sess => !isPbqItem(sess.items[sess.i]) && sess.i < sess.answers.length && !sess.noConf && sess.sel != null && sess.conf == null;
  function testPrev(sess) { if (!isTest(sess.kind) || sess.i <= 0 || testUnrated(sess)) return; testLeave(sess); testShow(sess, sess.i - 1); save(); render(); }
  function testNext(sess) { if (!isTest(sess.kind) || sess.i >= sess.answers.length || testUnrated(sess)) return; testLeave(sess); testShow(sess, sess.i + 1); save(); render(); }
  function submitAnswer(sess, skipped) {
    // A PBQ submits as a whole: every task answer is banked now and graded with the questions at the
    // end, so the learner sees no verdict here. A reviewed one moves on, keeping any change it holds.
    if (isTest(sess.kind) && isPbqItem(sess.items[sess.i])) {
      if (sess.i < sess.answers.length) return testNext(sess);
      sess.answers[sess.i] = pbqTestAnswer(sess);
      sess.i++; sess.sel = null; sess.conf = null; sess.submitted = false; sess.draft = null; save(); render(); return;
    }
    const q = fat(sess.items[sess.i]);
    if (isTest(sess.kind)) {
      if (sess.i < sess.answers.length) return testNext(sess); // a reviewed question moves on with whatever is selected
      sess.answers[sess.i] = testAnswer(sess, skipped ? null : sess.sel, sess.conf);
      sess.i++; sess.sel = null; sess.conf = null; sess.submitted = false; sess.draft = null; save(); render(); return;
    }
    const choice = skipped ? -1 : sess.sel; const conf = sess.noConf ? null : skipped ? 1 : sess.conf;
    // Without a sureness rating (checkpoints and drills), a right answer records as sure (4) and a
    // wrong one as plain wrong (3), the same defaults finishExam uses for tests.
    const res = recordAnswer(q, choice, conf == null ? (choice === q.c ? 4 : 3) : conf);
    sess.answers[sess.i] = { choice, pick: choice >= 0 ? q.a[choice] : null, conf, correct: res.correct, q: slim(q) };
    sess.submitted = true;
    if (sess.kind === 'train') {
      sess.drills++; sess.log.push({ t: q.t, correct: res.correct });
      sess.streak = res.correct ? sess.streak + 1 : 0;
      if (!res.correct) {
        const again = pickForLesson(q.t, 1, new Set(sess.used || []), gens[q.t] ? 0.6 : 0)[0];
        if (again) { sess.items.splice(Math.min(sess.items.length, sess.i + 3), 0, slim(again)); sess.used.push(again.id); }
      }
    }
    save(); render();
  }
  function advance(sess) {
    if (sess.kind === 'checkpoint') {
      sess.i++; sess.sel = null; sess.conf = null; sess.submitted = false;
      let passedNow = false;
      if (sess.i >= sess.items.length) { const score = cpScore(sess); const ls = lstat(sess.lesson); ls.attempts++; ls.best = Math.max(ls.best, score); ls.lastScore = score; ls.lastAt = Date.now(); if (score >= CHECKPOINT_PASS) { ls.status = 'passed'; ls.passedAt = Date.now(); passedNow = true; } }
      save(); if (passedNow && window.FRASync) FRASync.pushNow(); render(); return;
    }
    if (sess.kind === 'train') {
      sess.i++; sess.sel = null; sess.conf = null; sess.submitted = false;
      const doneTopic = sess.streak >= 3 || sess.drills >= 10;
      if (doneTopic) { const t = sess.topics[sess.ti]; if (sess.streak >= 3) { const ts = tstat(t); ts.streak = Math.max(ts.streak, 3); ts.hist = []; ts.drilledAt = Date.now(); } sess.ti++; sess.phase = 'lesson'; sess.i = 0; sess.items = []; sess.answers = []; sess.streak = 0; sess.drills = 0; }
      else if (sess.i >= sess.items.length) extendQueue(sess);
      save(); render();
    }
  }

  app.addEventListener('click', e => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    if (btn.tagName === 'INPUT') return;
    const act = btn.dataset.act; const arg = btn.dataset.arg;
    switch (act) {
      case 'toggle-rail': railOpen = !railOpen; $('.rail').classList.toggle('open', railOpen); return;
      case 'go': { if (arg && arg.startsWith('results:')) return go('results', arg); return go(arg || 'home'); }
      case 'nav': railOpen = false; return go(arg);
      case 'course': railOpen = false; return go('course', arg);
      case 'lesson': railOpen = false; if (deepOpen !== arg) deepOpen = null; if (S.active && S.active.kind === 'checkpoint' && S.active.lesson !== arg) S.active = null; return go('lesson', arg);
      case 'start-checkpoint': { const items = pickForLesson(arg, CHECKPOINT_N, new Set(), 0.3); if (!items.length) { toast('No questions for this lesson yet.'); return; } S.active = { kind: 'checkpoint', lesson: arg, items: items.map(slim), i: 0, answers: [], sel: null, conf: null, submitted: false, noConf: true }; save(); render(); return; }
      case 'finish-checkpoint': { S.active = null; save(); if (arg === '__stay') return render(); if (arg === '__test') return startExam(S.exams.some(x => x.kind === 'full' || x.kind === 'practice') ? 'practice' : 'full'); const en = planEntry(arg); if (en && S.plan && S.plan.source === 'test' && modeOf(en) !== 'lesson') return openEntry(en); return go('lesson', arg); }
      case 'opt': { const s = sessionForView(); if (!s || s.submitted) return; s.sel = parseInt(arg, 10); save(); render(); return; }
      case 'conf': { const s = sessionForView(); if (!s || s.submitted) return; s.conf = parseInt(arg, 10); save(); render(); return; }
      // A PBQ has no option to select and no sureness to rate, so Submit this PBQ goes straight through.
      case 'submit': { const s = sessionForView(); if (!s) return; if (isTest(s.kind) && isPbqItem(s.items[s.i])) return submitAnswer(s, false); if (s.submitted || s.sel == null || (s.conf == null && !s.noConf)) return; submitAnswer(s, false); return; }
      case 'path': { const [scope, idx] = String(arg).split(':'); choosePath(scope === 'full' ? 'full' : 'tailored', parseInt(idx, 10)); render(); toast(scope === 'full' ? 'The whole course it is.' : 'Tailored tutorial chosen.'); return; }
      case 'retrain-preset': { if (!S.plan || S.plan.source !== 'test' || !PRESET_LABEL[arg] || arg === 'custom') return; applyPreset(S.plan, arg); save(); render(); return; }
      case 'retrain-mode': { const [id, m] = String(arg).split(':'); const en = planEntry(id); if (!en || !S.plan || S.plan.source !== 'test' || !MODES.includes(m)) return; en.mode = m; S.plan.changedAt = Date.now(); save(); render(); return; }
      case 'retrain-adopt': {
        const i = parseInt(arg, 10); const rec = S.exams[i]; if (!rec || rec.kind === 'starter') return;
        if (S.plan && S.plan.source === 'starter' && planRemaining().length && !confirm('This replaces the tutorial you are on with retraining from this test. Continue?')) return;
        const plan = planFromTest(rec, i); if (!plan.lessons.length) { toast('Nothing to retrain from that test.'); return; }
        S.plan = plan; save(); render(); toast('Retraining now comes from this test.'); return; }
      case 'lab-use': { const lab = labOfView(); const t = lab && lab.tasks.find(x => x.id === arg); const ins = window.FRAInstruments; if (!t || !ins) return;
        const v = ins.current(lab, instUi(lab.id), t); if (v == null) { toast('Take the reading on the instrument first.'); return; }
        const el = $(`#lab-${t.id}`); if (el) el.value = String(v); return; }
      case 'lab-check': { const lab = labOfView(); const t = lab && lab.tasks.find(x => x.id === arg); if (!t) return;
        const el = $(`#lab-${t.id}`); const raw = el ? String(el.value).trim() : ''; if (!raw) { toast('Type the reading first.'); return; }
        checkLab(lab, t, raw); render(); return; }
      case 'lab-answer': { const i = String(arg).indexOf(':'); const tid = String(arg).slice(0, i), val = String(arg).slice(i + 1); const lab = labOfView(); const t = lab && lab.tasks.find(x => x.id === tid); if (!t) return;
        checkLab(lab, t, t.kind === 'verdict' ? val : parseInt(val, 10)); render(); return; }
      case 'lab-redo': { const lab = LABS[arg]; if (!lab) return; S.labs[lab.id] = { done: false, at: Date.now(), values: {}, ok: {} }; save(); render(); return; }
      case 'pbq-open': { if (!PBQS[arg]) return; return go('pbq', arg); }
      case 'pbq-check': { const p = PBQS[arg]; if (!p) return; checkPbq(p); render(); return; }
      case 'pbq-retry': { if (!PBQS[arg]) return; pbqUiMap[arg] = { order: {}, answers: {}, sel: {}, checked: false }; render(); return; }
      // Saving the same name again is not a settings change: restamping settingsAt would hand the
      // merge a newer settings side for nothing.
      case 'cert-name': { const el = $('#cert-name'); const v = el ? String(el.value).trim().slice(0, 80) : ''; const same = v === (S.settings.certName || ''); S.settings.certName = v; if (!same) markSettingsChanged(); save(); render(); if (v) toast('Name saved'); return; }
      case 'print-cert': { if (S.view.name !== 'certificate') go('certificate'); setTimeout(() => window.print(), 120); return; }
      case 'sign-in': { FRAAuth.beginSignIn(location.pathname + location.hash); return; }
      case 'sign-out': {
        // Sign-out clears the token, never the local blob. The learner keeps studying
        // exactly as an anonymous visitor would, with everything they have done so far.
        FRAAuth.signOut(); if (window.FRASync) FRASync.reset(); render(); return;
      }
      case 'rate': {
        const id = btn.dataset.lesson; const r = parseInt(arg, 10); if (!L[id] || !(r >= 1 && r <= 10)) return;
        S.ratings = S.ratings || {}; S.ratings[id] = { r, ts: Date.now() }; save();
        if (fb && fb.kind === 'lesson' && fb.ref.lesson === id) { fb.rating = r; btn.closest('.rate-row').querySelectorAll('.rate').forEach(c => c.setAttribute('aria-pressed', c === btn ? 'true' : 'false')); return; }
        const l = L[id]; fb = { kind: 'lesson', ref: { lesson: id, view: S.view.name }, title: 'Feedback on this lesson', sub: `${l.title} · Unit ${l.unit.n}`, rating: r, note: `Rating ${r}/10 saved. Add a comment if you like, or just close this.` };
        render(); const ta = $('#fb-text'); if (ta) ta.focus(); toast(`Rated ${r}/10`); return; }
      case 'acr': { if (!ACR[arg]) return; acrOpen = { key: arg, sense: btn.dataset.sense === '1' ? 1 : 0 }; fb = null; render(); return; }
      case 'acr-close': { if (btn.classList.contains('modal-back') && e.target !== btn) return; acrOpen = null; render(); return; }
      case 'acr-all': { acrOpen = null; go('cheatsheet'); const el = $('#cs-acronyms'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); return; }
      case 'skip': { const s = sessionForView(); if (!s || s.submitted) return; submitAnswer(s, true); return; }
      case 'test-prev': { const s = sessionForView(); if (s) testPrev(s); return; }
      case 'test-next': { const s = sessionForView(); if (s) testNext(s); return; }
      // Continue on a submitted PBQ: nothing was graded on screen, so there is no feedback to leave behind.
      case 'next': { const s = sessionForView(); if (!s) return; if (isTest(s.kind) && isPbqItem(s.items[s.i])) return testNext(s); if (!s.submitted) return; advance(s); return; }
      case 'start-exam': {
        if (testsLocked(arg === 'starter' ? 'starter' : 'full')) { toast('The full course is needed for this test.'); return go('exam'); }
        if (S.active && S.active.kind !== 'checkpoint' && !confirm('You have an unfinished session. Start a new test and discard it?')) return;
        if (arg === 'starter' && S.plan && planRemaining().length && !confirm('Retaking the starter test will rebuild your tutorial from the new results. Continue?')) return;
        startExam(arg === 'starter' ? 'starter' : arg === 'full' ? 'full' : 'practice'); return;
      }
      case 'start-standard': case 'start-custom': {
        if (testsLocked('full')) { toast('The full course is needed for this test.'); return go('exam'); }
        if (S.active && S.active.kind !== 'checkpoint' && !confirm('You have an unfinished session. Start a new test and discard it?')) return;
        if (act === 'start-standard') { startExam(nextFlowKind(), { mode: 'standard', n: REAL_N, minutes: REAL_MIN, weights: pctWeights() }); return; }
        const s = readSetupFromForm() || currentSetup();
        startExam('custom', { mode: 'custom', n: s.n, minutes: s.minutes, weights: s.weights }); return;
      }
      case 'setup-reset': { S.settings.testSetup = null; markSettingsChanged(); save(); render(); return; }
      case 'abandon-exam': { if (!confirm('Quit this test? Your answers so far will be discarded.')) return; S.active = null; save(); return go('exam'); }
      case 'resume': { const a = S.active; if (!a) return go('home'); if (a.kind === 'train') return go('train'); if (a.kind === 'checkpoint') return go('lesson', a.lesson); return go('exam'); }
      case 'start-train': { if (S.active && S.active.kind !== 'checkpoint' && S.active.kind !== 'train' && !confirm('You have an unfinished test. Discard it and drill instead?')) return; startTrain(); return; }
      case 'pick-train': { S.active = { kind: 'train', phase: 'pick' }; return go('train'); }
      case 'train-topic': { startTrain([arg]); return; }
      case 'train-drills': { const tr = S.active; if (!tr) return; tr.phase = 'drill'; tr.items = []; tr.i = 0; tr.answers = []; tr.used = tr.used || []; extendQueue(tr); save(); render(); return; }
      case 'abandon-train': { const fromPlan = !!(S.active && S.active.fromPlan); S.active = null; save(); return go(fromPlan ? 'tutorial' : 'train'); }
      case 'retrain-open': { openEntry(planEntry(arg)); return; }
      case 'retrain-start': { const rem = planRemaining(); if (rem.length) openEntry(rem[0]); else go('tutorial'); return; }
      case 'retrain-switch': { const en = planEntry(arg); if (!en) return; en.mode = 'lesson'; S.plan.changedAt = Date.now(); save(); openEntry(en); return; }
      case 'upgrade': { if (course.upgradeUrl) { location.href = course.upgradeUrl; return; } toast('The full course is not for sale yet. Everything is free for now.'); return; }
      case 'deep-toggle': { deepOpen = deepOpen === arg ? null : arg; render(); if (deepOpen) { const el = $('#deep'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
      case 'print-cheat': { if (S.view.name !== 'cheatsheet') go('cheatsheet'); setTimeout(() => window.print(), 120); return; }
      case 'cheat-continue': { S.seen.cheat = true; save(); startExam('starter'); return; }
      case 'cheat-dismiss': { S.seen.cheat = true; save(); render(); return; }
      case 'fb-open': {
        const kind = btn.dataset.kind;
        if (kind === 'question') { const r = fbReg[parseInt(arg, 10)]; if (!r) return; const q = r.q; const l = L[q.t];
          fb = { kind, ref: { qid: q.gen ? null : q.id, gen: !!q.gen, lesson: q.t, stem: q.q, options: q.a, correct: q.c, where: r.where, view: S.view.name }, title: 'Flag this question', sub: `${l ? l.title : ''} · ${WHERE_LABEL[r.where] || r.where}` }; }
        else if (kind === 'lesson') { const l = L[arg]; if (!l) return; fb = { kind, ref: { lesson: l.id, view: S.view.name }, title: 'Feedback on this lesson', sub: `${l.title} · Unit ${l.unit.n}`, rating: S.ratings && S.ratings[l.id] ? S.ratings[l.id].r : null }; }
        else fb = { kind: 'page', ref: { view: S.view.name, arg: S.view.arg }, title: 'Feedback on this page', sub: '' };
        render(); const ta = $('#fb-text'); if (ta) ta.focus(); return; }
      case 'fb-cancel': { if (btn.classList.contains('modal-back') && e.target !== btn) return; fb = null; render(); return; }
      case 'fb-save': { if (!fb) return; const text = (($('#fb-text') || {}).value || '').trim(); const cat = ($('#fb-cat') || {}).value || '';
        if (!text && !(fb.kind === 'lesson' && fb.rating != null)) { toast(fb.kind === 'lesson' ? 'Pick a rating or write a sentence first.' : 'Write a sentence or two first.'); return; }
        const item = { kind: fb.kind, ref: fb.ref, cat, text }; if (fb.kind === 'lesson' && fb.rating != null) item.rating = fb.rating;
        saveFeedback(item); fb = null; render(); toast('Feedback saved'); return; }
      case 'fb-save-page': { const text = (($('#fb-text') || {}).value || '').trim(); const cat = ($('#fb-cat') || {}).value || ''; const area = ($('#fb-area') || {}).value || 'overall'; if (!text) { toast('Write a sentence or two first.'); return; }
        const kind = area.startsWith('lesson:') ? 'lesson' : area.startsWith('unit:') ? 'unit' : area; const ref = area.startsWith('lesson:') ? { lesson: area.slice(7) } : area.startsWith('unit:') ? { unit: area.slice(5) } : {};
        saveFeedback({ kind, ref, cat, text }); render(); toast('Feedback saved'); return; }
      case 'fb-delete': { S.feedback = (S.feedback || []).filter(f => f.id !== arg); save(); render(); return; }
      case 'fb-clear': { if (!confirm('Delete all saved feedback in this browser?')) return; S.feedback = []; save(); render(); return; }
      case 'fb-copy': { copyText(feedbackReport(), 'Report copied'); return; }
      case 'fb-download': { try { const blob = new Blob([JSON.stringify({ course: course.id, feedback: S.feedback || [], ratings: S.ratings || {} }, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${course.id}-feedback.json`; document.body.appendChild(a); a.click(); a.remove(); } catch (err) { toast('Download blocked; use Copy report.'); } return; }
      case 'copy': { const ta = $('#io'); ta.select(); try { navigator.clipboard.writeText(ta.value).then(() => toast('Copied')); } catch (err) { document.execCommand('copy'); toast('Copied'); } return; }
      case 'import': { try { const obj = JSON.parse($('#io').value); if (!obj || (obj.v !== 2 && obj.v !== 3)) throw new Error('bad'); S = adoptRule(Object.assign(fresh(), obj, { v: 3, course: course.id })); S.active = null; S.view = { name: 'home' }; if (window.FRASync) FRASync.forgetOwner(); save(); toast('Progress loaded'); render(); } catch (err) { toast('That code could not be read.'); } return; }
      case 'reset': { if (!confirm('Erase all progress in this browser? Saved feedback is kept.')) return; const keep = S.feedback || []; S = fresh(); S.feedback = keep; save(); render(); return; }
    }
  });
  app.addEventListener('change', e => { const el = e.target.closest('[data-act="toggle-timer"]'); if (el) { S.settings.timer = el.checked; markSettingsChanged(); save(); } });
  app.addEventListener('input', e => { if (e.target.closest && e.target.closest('#su-n, #su-min, .su-w')) { const s = readSetupFromForm(); const p = $('#su-preview'); if (p && s) p.textContent = setupPreview(s); } });
  document.addEventListener('keydown', e => {
    if (fb) { if (e.key === 'Escape') { fb = null; render(); } return; }
    if (acrOpen) { if (e.key === 'Escape') { acrOpen = null; render(); } return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('acr')) { e.preventDefault(); acrOpen = { key: e.target.dataset.arg, sense: e.target.dataset.sense === '1' ? 1 : 0 }; render(); return; }
    if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('lab-in')) { e.preventDefault(); const b = $(`[data-act="lab-check"][data-arg="${e.target.dataset.task}"]`); if (b && !b.disabled) b.click(); return; }
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const s = sessionForView(); if (!s) return;
    // A PBQ in a test has no A-D options and no sureness, and FRAPbq owns the keys inside its tasks:
    // the answer keys and Enter stay out of it so nothing submits the PBQ by accident.
    const onPbq = isTest(s.kind) && isPbqItem(s.items[s.i]);
    const k = e.key.toUpperCase();
    if (!onPbq && !s.submitted && letters.includes(k)) { s.sel = letters.indexOf(k); save(); render(); e.preventDefault(); return; }
    if (!onPbq && !s.submitted && !s.noConf && /^[1-5]$/.test(k)) { s.conf = parseInt(k, 10); save(); render(); e.preventDefault(); return; }
    if (isTest(s.kind) && e.key === 'ArrowLeft') { e.preventDefault(); testPrev(s); return; }
    if (isTest(s.kind) && e.key === 'ArrowRight') { e.preventDefault(); testNext(s); return; }
    if (!onPbq && e.key === 'Enter') { e.preventDefault(); if (s.submitted) advance(s); else if (isTest(s.kind) && s.i < s.answers.length) testNext(s); else if (s.sel != null && (s.conf != null || s.noConf)) submitAnswer(s, false); }
  });
  app.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('.acr'); if (el) acrShow(el); });
  app.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('.acr')) acrHide(); });
  app.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('.acr'); if (el) acrShow(el); });
  app.addEventListener('focusout', e => { if (e.target.closest && e.target.closest('.acr')) acrHide(); });
  window.addEventListener('scroll', acrHide, true);
  document.addEventListener('click', e => { if (railOpen && !e.target.closest('.rail') && !e.target.closest('.rail-toggle')) { railOpen = false; const r = $('.rail'); if (r) r.classList.remove('open'); } });

  // Developer self-test: only when opened as a local file with #selftest. Drives the whole flow without clicks.
  function runSelfTest() {
    const log = []; S = fresh();
    startExam('starter'); let ex = S.active;
    ex.items.forEach((it, k) => { const q = fat(it); const wrong = (q.c + 1) % 4; ex.answers[k] = k < Math.round(STARTER_N * 0.6) ? { choice: wrong, conf: 5 } : k < Math.round(STARTER_N * 0.8) ? { choice: q.c, conf: 1 } : { choice: q.c, conf: 5 }; });
    ex.i = ex.items.length; render();
    if (!S.exams[0] || S.exams[0].kind !== 'starter') throw new Error('starter not recorded');
    if (S.exams[0].total !== STARTER_N || S.exams[0].review.some(r => UNTESTED.has(L[fat(r.q).t].domain))) throw new Error('starter test drew from an untested domain or the wrong count');
    log.push(`starter ${S.exams[0].pct}% plan=${S.plan ? S.plan.lessons.length : 0} depth=${JSON.stringify(S.plan && S.plan.depth)} stage=${stage()}`);
    // Path choice: the results page offers tailored versus the whole course; "full" covers every lesson, "tailored" restores the list.
    go('results', 'results:0'); if (document.querySelectorAll('[data-act="path"]').length < 2) throw new Error('path choice not offered on starter results');
    const tailoredN = S.plan.lessons.length; choosePath('full', 0); render();
    if (!S.plan || S.plan.lessons.length !== lessons.length || S.plan.scope !== 'full' || !S.path || S.path.scope !== 'full') throw new Error('whole-course path did not cover every lesson');
    if ($('.path-choice')) throw new Error('path choice still offered after choosing');
    if (!S.plan.lessons.some(e => e.reasons.some(r => r.q))) throw new Error('whole-course plan lost the starter-test reasons');
    go('tutorial'); if (!document.body.textContent.includes('whole course')) throw new Error('tutorial page does not show the whole-course path');
    choosePath('tailored', 0); render(); if (!S.plan || S.plan.lessons.length !== tailoredN || S.plan.scope !== 'tailored') throw new Error('switching back to tailored did not restore the plan');
    log.push(`path choice tailored=${tailoredN} full=${lessons.length} switch ok`);
    const first = S.plan.lessons[0].id; go('lesson', first);
    const items = pickForLesson(first, CHECKPOINT_N, new Set(), 0.3);
    S.active = { kind: 'checkpoint', lesson: first, items: items.map(slim), i: 0, answers: [], sel: null, conf: null, submitted: false, noConf: true };
    for (let k = 0; k < CHECKPOINT_N; k++) { const s = S.active; s.sel = fat(s.items[s.i]).c; submitAnswer(s, false); advance(s); }
    log.push(`lesson ${first} status=${lstat(first).status} planDone=${planDone(first)} remaining=${planRemaining().length}`);
    S.active = null; startExam('full'); ex = S.active;
    ex.items.forEach((it, k) => { const q = fat(it); ex.answers[k] = k % 10 === 0 ? { choice: (q.c + 1) % 4, conf: 2 } : k % 7 === 0 ? { choice: q.c, conf: 1 } : { choice: q.c, conf: 4 }; });
    ex.i = ex.items.length; render();
    log.push(`full ${S.exams[1].pct}% passes=${S.passes} retrain=${S.plan ? S.plan.lessons.length + ' ' + S.plan.source : 'none'} stage=${stage()}`);
    if (S.exams[1].review.some(r => UNTESTED.has(L[fat(r.q).t].domain))) throw new Error('a test drew from an untested domain');
    // Retraining paths: every entry carries a suggested mode and a score; the results page shows the
    // strength chart and the picker; a drill entry opens a plan-flagged drill session.
    if (S.plan) {
      if (!S.plan.lessons.every(e => MODES.includes(e.mode) && MODES.includes(e.suggested) && typeof e.score === 'number' && e.why)) throw new Error('retraining entries lack mode, suggested, score, or why');
      go('results', 'results:1'); if (!$('.retrain-card') || !$('.strength .bar-row') || document.querySelectorAll('.retrain-row').length !== S.plan.lessons.length) throw new Error('results page lacks the path picker or the strength chart');
      const e0 = S.plan.lessons[0]; const keep = e0.mode; e0.mode = 'drill'; openEntry(e0);
      if (!S.active || S.active.kind !== 'train' || !S.active.fromPlan || S.active.topics[0] !== e0.id) throw new Error('a drill entry did not open a plan drill session');
      S.active = null; e0.mode = keep; applyPreset(S.plan, 'deep'); if (presetOf(S.plan) !== 'deep' || !S.plan.lessons.every(e => e.mode === 'deep')) throw new Error('the All extended preset did not apply'); applyPreset(S.plan, 'suggested');
      log.push(`retrain entries=${S.plan.lessons.length} preset=${presetOf(S.plan)} modes=${S.plan.lessons.map(e => e.mode).join(',')} minutes=${planMinutes(S.plan.lessons)}`);
    }
    // Test setup: the standard apportionment must sum to the real exam's count; a custom test must honor its size and leave the passes alone.
    const std = apportion(REAL_N, pctWeights()); if (TESTED_IDS.reduce((a, d) => a + std[d], 0) !== REAL_N) throw new Error('standard apportionment does not sum to ' + REAL_N);
    const passesBefore = S.passes, planBefore = S.plan; const cw = {}; TESTED_IDS.forEach((d, i) => { cw[d] = i === 0 ? 3 : 1; });
    S.active = null; startExam('custom', { mode: 'custom', n: 12, minutes: 0, weights: cw }); ex = S.active;
    if (ex.items.length !== 12) throw new Error('custom test built ' + ex.items.length + ' items, expected 12');
    if (ex.minutes !== 0) throw new Error('custom test time limit not honored');
    ex.items.forEach((it, k) => { const q = fat(it); ex.answers[k] = { choice: q.c, conf: 4 }; }); ex.i = ex.items.length; render();
    if (S.exams[2].kind !== 'custom' || S.passes !== passesBefore || S.plan !== planBefore) throw new Error('custom test changed the passes or the plan');
    log.push(`custom ${S.exams[2].pct}% n=${S.exams[2].total} quotas=${JSON.stringify(S.exams[2].setup.quotas)} label=${testLabel(S.exams[2])}`);
    go('exam'); if (!$('#su-n')) throw new Error('test setup card did not render');
    saveFeedback({ kind: 'question', ref: { qid: lessons[0].id + '-1', lesson: lessons[0].id, stem: 'self-test stem', options: ['a', 'b', 'c', 'd'], correct: 0, where: 'checkpoint' }, cat: 'Typo', text: 'self-test feedback' });
    log.push(`feedback items=${S.feedback.length} report=${feedbackReport().length} chars`);
    // Ratings: a chip click stores the rating and opens the lesson feedback form; saving with no comment keeps the rating.
    go('lesson', lessons[0].id); const chip = document.querySelector('.rate-card .rate[data-arg="8"]'); if (!chip) throw new Error('rating chips missing on the lesson page');
    chip.click();
    if (!S.ratings[lessons[0].id] || S.ratings[lessons[0].id].r !== 8 || !fb || fb.rating !== 8 || !$('.modal .rate[aria-pressed="true"]')) throw new Error('rating chip did not store the rating and open the form');
    const fbBefore = S.feedback.length; $('[data-act="fb-save"]').click();
    if (fb || S.feedback.length !== fbBefore + 1 || S.feedback[S.feedback.length - 1].rating !== 8) throw new Error('rating-only feedback did not save');
    if (!feedbackReport().includes('Lesson ratings')) throw new Error('feedback report lacks the ratings section');
    log.push(`rating ${lessons[0].id}=${S.ratings[lessons[0].id].r}/10 saved as feedback item ${S.feedback.length}`);
    // Checkpoints ask no sureness: no chips on screen, and all-correct passes on the answers alone.
    const plainId = lessons.map(l => l.id).find(id => lstat(id).status !== 'passed' && (byLesson[id] || []).length >= CHECKPOINT_N);
    if (plainId) { const second = plainId; go('lesson', second);
      const items2 = pickForLesson(second, CHECKPOINT_N, new Set(), 0.3);
      S.active = { kind: 'checkpoint', lesson: second, items: items2.map(slim), i: 0, answers: [], sel: null, conf: null, submitted: false, noConf: true };
      render(); if ($('.confidence')) throw new Error('checkpoint still shows the sureness chips');
      for (let k = 0; k < CHECKPOINT_N; k++) { const s = S.active; s.sel = fat(s.items[s.i]).c; submitAnswer(s, false); advance(s); }
      log.push(`no-sureness checkpoint ${second} status=${lstat(second).status} best=${lstat(second).best} (expected passed, ${CHECKPOINT_N})`);
      if (lstat(second).status !== 'passed') throw new Error('a checkpoint answered all-correct without sureness did not pass'); }
    const missingDeep = lessons.filter(l => !(FRA.deep && FRA.deep[l.id])).map(l => l.id);
    if (missingDeep.length) throw new Error('lessons without a deeper explanation: ' + missingDeep.join(', '));
    const deepId = lessons.find(l => FRA.deep && FRA.deep[l.id]).id; go('lesson', deepId); deepOpen = deepId; render();
    const deepPre = document.querySelectorAll('#deep pre, #deep .md-table').length, deepOl = document.querySelectorAll('#deep ol').length;
    log.push(`deep ${deepId} rendered pre=${deepPre} ol=${deepOl}`);
    if (!deepPre) throw new Error('deep explanation did not render fenced blocks'); deepOpen = null;
    for (const v of ['tutorial', 'home', 'progress', 'train', 'exam', 'ready', 'course', 'cheatsheet', 'feedback']) go(v);
    go('results', 'results:1'); go('results', 'results:0'); go('lesson', S.plan.lessons[0].id);
    const callouts = document.querySelectorAll('.callout').length;
    log.push(`lesson view callouts=${callouts}`);
    // Acronym links in lessons (never inside code or fenced blocks), the modal, and the cheat sheet's Acronyms section.
    if (ACR_KEYS.length) {
      let links = 0; for (const l of lessons.slice(0, 5)) { go('lesson', l.id); links += document.querySelectorAll('.lesson-body .acr').length; }
      if (!links) throw new Error('no acronym links rendered in the first five lessons');
      if (document.querySelector('.lesson-body pre .acr, .lesson-body code .acr')) throw new Error('acronym links inside code');
      const withLinks = lessons.find(l => { go('lesson', l.id); return !!document.querySelector('.lesson-body .acr'); }); if (!withLinks) throw new Error('no lesson renders an acronym link');
      const acrEl = document.querySelector('.lesson-body .acr'); acrOpen = { key: acrEl.dataset.arg, sense: acrEl.dataset.sense === '1' ? 1 : 0 }; render();
      if (!$('#acr-title') || !document.body.textContent.includes(acrEntry(acrOpen.key, acrOpen.sense).full)) throw new Error('acronym modal did not render'); acrOpen = null;
      // Every key gets a row, and a key with a second meaning gets one row per meaning.
      const senses = ACR_KEYS.reduce((t, k) => t + (ACR[k].alt ? 2 : 1), 0);
      go('cheatsheet'); const rows = document.querySelectorAll('#cs-acronyms tbody tr').length; if (rows !== senses) throw new Error(`cheat sheet acronyms section has ${rows} rows, expected ${senses}`);
      log.push(`acronyms keys=${ACR_KEYS.length} senses=${senses} links in 5 lessons=${links} modal ok sheet rows=${rows}`);
    } else log.push('acronyms: no glossary in this pack');
    // Labs: every lab validates against its instrument (ranges contain the truth, verdicts match
    // the scenario's limits), the card renders, and finishing every task marks the lab done.
    if (labIds.length) {
      const ins = window.FRAInstruments; if (!ins) throw new Error('this pack has labs but engine/instruments.js is not loaded');
      const problems = labIds.reduce((all, id) => all.concat(ins.validate(LABS[id]).map(p => id + ': ' + p)), []);
      if (problems.length) throw new Error('lab problems: ' + problems.join('; '));
      const lab = LABS[labIds[0]]; go('lesson', lab.lesson); if (!$('#lab') || !$('#instrument')) throw new Error('lab card did not render');
      lab.tasks.forEach(t => checkLab(lab, t, t.kind === 'reading' ? (t.expect[0] + t.expect[1]) / 2 : t.expect));
      if (!labDone(lab.id) || labsDoneCount() < 1) throw new Error('completing every task did not mark the lab done');
      S.labs[lab.id] = { done: false, at: Date.now(), values: {}, ok: {} };
      log.push(`labs ${labIds.length} validated; ${lab.id} completes and clears`);
    } else log.push('labs: none in this pack');
    // PBQs: the boot check above already rejects a malformed entry (its id must be its key, its
    // lesson must exist, three to six tasks with unique ids and known kinds, a why for each, and an
    // expect that points at real slots in the task's own arrays). What only a whole pack can show is
    // checked here: every PBQ sits in a domain the tests draw from,
    // and the static page's set is exactly three (or all of them in a pack that ships fewer).
    if (pbqIds.length) {
      const offDomain = pbqIds.filter(id => !TESTED_IDS.some(d => String(d) === String(PBQS[id].domain)));
      if (offDomain.length) throw new Error('pbqs in an untested domain: ' + offDomain.join(', '));
      const seoIds = pbqIds.filter(id => PBQS[id].seo === true); const wantSeo = Math.min(3, pbqIds.length);
      if (seoIds.length !== wantSeo) throw new Error(`${seoIds.length} pbqs are marked seo: true, expected ${wantSeo}`);
      const taskN = pbqIds.reduce((n, id) => n + PBQS[id].tasks.length, 0);
      log.push(`pbqs ${pbqIds.length} validated; ${taskN} tasks, ${seoIds.length} on the static page`);
    } else log.push('pbqs: none in this pack');
    // The final gate: enough passes among the last few tests qualify the learner, then only a timed
    // official-format pass at the real exam's score clears them, permanently.
    // A task's model answer is what the pack wrote in expect: the index sequence, the chosen indexes,
    // the index, the first accepted string per field, or the first accepted command.
    const modelAnswer = t => t.kind === 'form' ? (t.fields || []).reduce((a, f) => { a[f.id] = (f.expect || [])[0]; return a; }, {}) : t.kind === 'command' ? (t.expect || [])[0] : Array.isArray(t.expect) ? t.expect.slice() : t.expect;
    const pbqModel = id => PBQS[id].tasks.reduce((a, t) => { a[t.id] = modelAnswer(t); return a; }, {});
    const allRight = sess => { sess.items.forEach((it, k) => { if (isPbqItem(it)) { sess.answers[k] = { pbq: it.pbq, answers: pbqModel(it.pbq) }; return; } const q = fat(it); sess.answers[k] = { choice: q.c, conf: null }; }); sess.i = sess.items.length; render(); };
    const allWrong = sess => { sess.items.forEach((it, k) => { if (isPbqItem(it)) { sess.answers[k] = { pbq: it.pbq, answers: {} }; return; } const q = fat(it); sess.answers[k] = { choice: (q.c + 1) % 4, conf: null }; }); sess.i = sess.items.length; render(); };
    // Resetting the count without trimming the log would leave state the replay cannot
    // reproduce: recomputeQualification would still see the earlier full/custom passes and recount them.
    S.plan = null; S.passes = 0; S.official = null; S.exams = S.exams.filter(e => e.kind === 'starter');
    // A fail first: under the window rule it must not stop the later passes from qualifying.
    S.active = null; startExam('practice'); if (!S.active.noConf || $('.confidence')) throw new Error('practice test still asks for sureness'); allWrong(S.active);
    if (S.passes !== 0 || stage() === 'official') throw new Error('a failed practice test counted as a pass');
    for (let r = 0; r < PASSES_NEEDED; r++) { S.active = null; startExam('practice'); allRight(S.active); }
    if (S.passes !== PASSES_NEEDED || S.official || stage() !== 'official') throw new Error(`expected the official stage after ${PASSES_NEEDED} passes, got ${stage()} passes ${S.passes}`);
    go('results', 'results:' + (S.exams.length - 1)); if (!$('[data-act="start-standard"]')) throw new Error('results page after qualifying does not offer the official-format test');
    S.settings.timer = false; S.active = null; startExam('practice', { mode: 'standard', n: REAL_N, minutes: REAL_MIN, weights: pctWeights() }); ex = S.active;
    if (!isOfficial(ex)) throw new Error('standard test not recognized as official'); go('exam'); if (!$('#timer')) throw new Error('official test did not show the timer with the timer setting off'); S.settings.timer = true;
    // The standard test asks no confidence question: no chips, and Submit works on the option alone.
    if (!ex.noConf || $('.confidence')) throw new Error('standard test still shows the confidence chips');
    // The official-format test opens with its PBQs when the pack ships them: the whole PBQ submits at
    // once, with no option to pick and no sureness to rate, and each of its tasks counts as a question.
    // Every leading PBQ is submitted in turn; they must sit together at the front.
    if (isPbqItem(ex.items[0])) {
      if (!$('#pbq') || !document.querySelectorAll('.pbq-task').length) throw new Error('the official-format test did not render its PBQ tasks');
      const want = Math.min(T.pbqInTest, pbqIds.length), got = ex.items.filter(isPbqItem).length;
      if (got !== want) throw new Error(`expected ${want} PBQs in the official-format test, got ${got}`);
      while (isPbqItem(ex.items[ex.i])) {
        const k = ex.i;
        if (!$('#pbq') || !document.querySelectorAll('.pbq-task').length) throw new Error('PBQ ' + k + ' did not render its tasks');
        $('[data-act="submit"]').click();
        if (ex.i !== k + 1 || !ex.answers[k] || ex.answers[k].pbq !== ex.items[k].pbq) throw new Error('submitting PBQ ' + k + ' recorded no task answers');
      }
      if (ex.items.slice(ex.i).some(isPbqItem)) throw new Error('the official-format test did not open with all of its PBQs');
    }
    const i0 = ex.i;
    $(`[data-act="opt"][data-arg="${fat(ex.items[i0]).c}"]`).click(); if ($('[data-act="submit"]').disabled) throw new Error('standard test submit stayed disabled without a confidence rating');
    $('[data-act="submit"]').click(); if (ex.i !== i0 + 1 || ex.answers[i0].conf != null) throw new Error('standard test answer not recorded without confidence');
    allRight(ex);
    if (!S.exams[S.exams.length - 1].noConf || /guess/i.test($('.score-hero').textContent)) throw new Error('standard test results still talk about guesses');
    if (!S.official || stage() !== 'ready') throw new Error(`official pass did not clear the learner: stage ${stage()}`);
    go('ready'); if (!document.body.textContent.includes('Book the exam')) throw new Error('readiness report does not say to book');
    log.push(`official ${S.exams[S.exams.length - 1].total} questions in ${REAL_MIN} min passed; stage=${stage()}`);
    S.active = null; startExam('practice', { mode: 'standard', n: REAL_N, minutes: REAL_MIN, weights: pctWeights() }); const failing = S.active; allWrong(failing);
    if (!S.official) throw new Error('a failed test revoked the official pass; it is permanent');
    { const keepPlan = S.plan; S.plan = null; if (stage() !== 'ready') throw new Error(`official pass did not keep the learner cleared: stage ${stage()}`); S.plan = keepPlan; }
    if (S.passes !== Math.min(PASSES_NEEDED + 1, PASS_WINDOW - 1)) throw new Error(`window did not slide as expected: passes ${S.passes}`);
    if (!/Your answer/.test(document.body.textContent) || !/Correct answer/.test(document.body.textContent) || !/Why:/.test(document.body.textContent)) throw new Error('the review lacks the your-answer / correct-answer / why lines');
    if (!$('[data-act="lesson"]') || !$('[data-act="start-exam"]')) throw new Error('the review lacks the lesson link or the next-test button');
    // A failed standard test explains every wrong answer with no guess language, and its retraining callouts carry no confidence.
    const lastRec = S.exams[S.exams.length - 1];
    if (!lastRec.noConf || !document.body.textContent.includes('Wrong answers explained') || document.querySelectorAll('.review-item').length !== lastRec.total || /guess/i.test($('.score-hero').textContent)) throw new Error('standard test results did not explain every wrong answer without guess language');
    if (!S.plan || S.plan.source !== 'test') throw new Error('failed standard test built no retraining plan');
    go('lesson', S.plan.lessons[0].id); if ([...document.querySelectorAll('.callout .eyebrow')].some(el => /confidence/.test(el.textContent))) throw new Error('callout shows a confidence for a test that had none');
    log.push(`failed standard test: passes=${S.passes} official kept=${!!S.official} stage=${stage()} wrong explained=${lastRec.total}`);
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    document.body.insertAdjacentHTML('beforeend', `<pre id="selftest">OK\n${log.join('\n')}</pre>`);
  }
  if (location.hash === '#selftest' && location.protocol === 'file:') {
    try { runSelfTest(); } catch (err) { document.body.insertAdjacentHTML('beforeend', `<pre id="selftest">FAIL ${esc(err.stack || err)}</pre>`); }
  } else {
    const hv = viewFromHash(location.hash); if (hv) S.view = hv;
    else if (location.hash === '#cheatsheet-print') S.view = { name: 'cheatsheet' };
    // Sync is optional and additive: everything below is a no-op while signed out, so
    // anonymous study takes exactly the path it always has.
    if (window.FRASync && window.FRAAuth) {
      FRASync.init({
        courseId: course.id,
        getState: function () { return S; },
        // mergeState() (engine/merge.js) returns no view/active -- both are device-local
        // and deliberately never synced -- so assigning its result wholesale would delete
        // the view the learner is on and any exam in progress, and save() would then
        // persist the loss. Both pull() and the 412 retry loop adopt through here, so
        // carrying the two device-local fields across is done once, at the choke point.
        // keepDeviceLocal === false is the identity-switch path: a different account's
        // state is landing here, and the previous learner's open exam (their picks and
        // their confidence) and current view must not follow it, exactly as `import`
        // lands on home with no session.
        adopt: function (next, keepDeviceLocal) {
          if (keepDeviceLocal !== false) { next.view = S.view; next.active = S.active; }
          else { next.view = { name: 'home' }; next.active = null; }
          S = next; save(); render();
        },
        onStatus: function (s) { syncStatus = s; paintSyncBadge(); },
        // Called when a pull finds a DIFFERENT account owns the progress in this browser.
        // The blob is copied aside rather than merged into the new account or thrown away,
        // so nothing a learner did is ever lost to a shared browser.
        // One slot per stash, keyed by the moment it was taken: a single fixed key meant
        // a browser passed A -> B -> C silently overwrote A's progress with B's. There is
        // deliberately no UI for these yet; the point is that nothing is destroyed.
        // Each stash is tagged with the account it belongs to, so sync can hand it back
        // (merged) when that account signs in here again. Bounded: only the newest
        // STASH_KEEP per course survive, oldest pruned, so a much-shared browser cannot
        // grow localStorage a full blob per switch toward the origin quota.
        stash: function (ownerSub) {
          try {
            const raw = localStorage.getItem(STORE_KEY);
            if (raw == null) return;
            const rec = { sub: ownerSub || null, at: Date.now(), state: JSON.parse(raw) };
            // "<ms>-<n>": stashKeys() orders by the leading ms (parseInt stops at the dash);
            // the counter only keeps two same-ms stashes from overwriting each other.
            localStorage.setItem(STORE_KEY + '.stash.' + rec.at + '-' + (++stashSeq), JSON.stringify(rec));
            pruneStashes();
          } catch (e) { /* ignore */ }
        },
        // Remove and return the states of every stash tagged for `sub` (oldest first, so a
        // later stash's newer values win in the merge). Untagged legacy stashes stay put.
        takeStashes: function (sub) {
          const out = [];
          try {
            stashKeys().forEach(function (k) {
              let rec = null;
              try { rec = JSON.parse(localStorage.getItem(k)); } catch (e) { rec = null; }
              if (rec && rec.sub && rec.sub === sub && rec.state) {
                out.push(rec.state);
                localStorage.removeItem(k);
              }
            });
          } catch (e) { /* ignore */ }
          return out;
        },
        fresh: function () { return fresh(); },
        // A 401 means the session ended mid-pull; the topbar still shows the account until
        // something repaints it.
        onSignedOut: function () { render(); }
      });
      if (FRAAuth.isSignedIn()) FRASync.pull();
      window.addEventListener('focus', function () { FRASync.maybePull(); });
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') FRASync.pushNow();
      });
    }
    render();
    if (location.hash === '#cheatsheet-print') setTimeout(() => window.print(), 400);
  }
})();
