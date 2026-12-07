'use strict';
// Virtual instruments for lab lessons (spec: docs/superpowers/specs/2026-10-12-bmet-academy-design.md,
// sections 3 and 4). Pure math and SVG up front, then the panels. No safety limit, tolerance, or
// reading lives here: every number comes from the lab's scenario. Loaded as a plain script (sets
// window.FRAInstruments) and as a CommonJS module for tests, the same way engine/merge.js is.
// engine/app.js reads window.FRAInstruments only when a lab card renders, never at boot.
(function (root, factory) {
  const api = factory();
  root.FRAInstruments = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const VERSION = 1;
  const NAMES = ['dmm', 'safety', 'monitor', 'infusion', 'defib', 'figures', 'choices', 'chat', 'gateway'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => (typeof v === 'number' && isFinite(v)) ? v : Number(v) || 0;
  const obj = v => (v && typeof v === 'object') ? v : {};

  // ---------- deterministic jitter ----------
  // FNV-1a over seed|key, mapped to [-1, 1]. The same lab reads the same on every visit, and a
  // test can assert exact values, while two different readings on one panel still differ.
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function jitter(seed, key) { return ((hash(String(seed) + '|' + String(key)) % 2001) / 1000) - 1; }
  // Decimal places implied by a least-significant digit: 0.25 -> 2, 0.5 -> 1, 0.001 -> 3, 1 -> 0, 0 -> 0.
  const decimals = lsd => { if (!(lsd > 0)) return 0; const s = String(lsd); const i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; };
  const fix = (v, lsd) => Number(v.toFixed(decimals(lsd)));
  // A reading is the true value plus at most one least-significant digit of jitter when a seed is given.
  const reading = (value, lsd, seed, key) => fix(value + (seed == null ? 0 : jitter(seed, key) * lsd), lsd);
  const lsdFor = v => { const a = Math.abs(v); return a < 10 ? 0.01 : a < 1000 ? 0.1 : 1; };

  // ---------- compute ----------
  const compute = {};
  const pair = (a, b) => a + '-' + b;
  function lookup(table, a, b) {
    const t = obj(table);
    if (t[pair(a, b)] != null) return { v: t[pair(a, b)], sign: 1 };
    if (t[pair(b, a)] != null) return { v: t[pair(b, a)], sign: -1 };
    return null;
  }
  const OL = (fn, unit) => ({ fn, value: null, unit, text: 'OL', invalid: false, lsd: 0 });
  const INVALID = (fn, unit) => ({ fn, value: null, unit, text: 'INVALID: circuit powered', invalid: true, lsd: 0 });
  // c: { fn: vdc|vac|ohm|adc|cont|diode, a: red point, b: black point, power: bool }
  compute.dmm = function (scenario, c, seed) {
    const sc = obj(scenario); const fn = c.fn || 'vdc'; const power = c.power !== false; const key = fn + ':' + c.a + ':' + c.b;
    const signed = (table, unit, lsd) => {
      if (!power) return { fn, value: 0, unit, text: (0).toFixed(decimals(lsd)) + ' ' + unit, invalid: false, lsd };
      const hit = lookup(table, c.a, c.b); if (!hit) return OL(fn, unit);
      const l = lsd || lsdFor(hit.v); const value = reading(hit.sign * hit.v, l, seed, key);
      return { fn, value, unit, text: value.toFixed(decimals(l)) + ' ' + unit, invalid: false, lsd: l };
    };
    if (fn === 'vdc') return signed(sc.vdc, 'V', 0.01);
    if (fn === 'vac') return signed(sc.vac, 'V', 0.1);
    if (fn === 'adc') return signed(sc.adc, 'A', 0.001);
    if (power) return INVALID(fn, fn === 'ohm' ? 'ohm' : 'V');
    if (fn === 'ohm') { const hit = lookup(sc.ohm, c.a, c.b); if (!hit) return OL(fn, 'ohm'); const l = lsdFor(hit.v); const value = reading(hit.v, l, seed, key); return { fn, value, unit: 'ohm', text: value.toFixed(decimals(l)) + ' ohm', invalid: false, lsd: l }; }
    if (fn === 'cont') { const hit = lookup(sc.cont, c.a, c.b); return hit && hit.v ? { fn, value: 1, unit: '', text: 'Continuity', invalid: false, lsd: 0 } : OL(fn, ''); }
    if (fn === 'diode') { const t = obj(sc.diode); const v = t[pair(c.a, c.b)]; if (v == null) return OL(fn, 'V'); const value = reading(v, 0.01, seed, key); return { fn, value, unit: 'V', text: value.toFixed(2) + ' V', invalid: false, lsd: 0.01 }; }
    return OL(fn, '');
  };
  const condKey = c => (c.polarity === 'reverse' ? 'reverse' : 'normal') + (c.ground === 'open' ? '-open' : '');
  // c: { test: ground|chassis|lead, polarity: normal|reverse, ground: closed|open }
  compute.safety = function (scenario, c, seed) {
    const sc = obj(scenario); const limits = obj(sc.limits); const test = c.test || 'ground';
    if (test === 'ground') { const value = reading(num(sc.ground), 0.01, seed, 'ground'); return { test, value, unit: 'ohm', text: value.toFixed(2) + ' ohm', lsd: 0.01, limit: limits.ground }; }
    const table = obj(sc[test]); const k = condKey(c); const value = reading(num(table[k]), 1, seed, test + ':' + k);
    return { test, value, unit: 'uA', text: value + ' uA', lsd: 1, limit: limits[test] };
  };
  // c: { hr, rhythm: nsr|asystole|vfib, spo2, sys, dia }
  compute.monitor = function (scenario, c) {
    const sc = obj(scenario); const rhythm = c.rhythm || 'nsr';
    return {
      hr: rhythm === 'asystole' ? 0 : rhythm === 'vfib' ? null : Math.round(num(c.hr) + num(sc.hrErr)),
      spo2: Math.round(num(c.spo2) + num(sc.spo2Err)),
      sys: Math.round(num(c.sys) + num(sc.sysErr)),
      dia: Math.round(num(c.dia) + num(sc.diaErr)),
      alarm: rhythm === 'asystole' ? 'ASYSTOLE' : rhythm === 'vfib' ? 'VFIB' : null
    };
  };
  // c: { rate: mL/h set on the pump, minutes: collection time }
  compute.infusion = function (scenario, c) {
    const sc = obj(scenario); const cap = num(sc.cylinderMl) || 100; const g = num(sc.graduation) || 1;
    const trueRate = fix(num(c.rate) * (1 + num(sc.rateErr)), 0.001);
    const exact = Math.min(cap, trueRate * num(c.minutes) / 60);
    const volume = fix(Math.round(exact / g) * g, g);
    const rateFromVolume = num(c.minutes) > 0 ? volume / num(c.minutes) * 60 : 0;
    const errPct = num(c.rate) > 0 && num(c.minutes) > 0 ? (rateFromVolume - num(c.rate)) / num(c.rate) * 100 : 0;
    return { volume, exact, trueRate, rateFromVolume, errPct };
  };
  // c: { energy: joules selected }
  compute.defib = function (scenario, c) {
    const sc = obj(scenario); const e = num(c.energy); const err = num(obj(sc.deliveredErr)[String(e)]);
    return { energy: e, delivered: fix(e * (1 + err), 0.1), chargeSeconds: fix(1 + e / 120, 0.1) };
  };

  // ---------- truth: the verdict a scenario implies, from its own limits ----------
  const truth = {};
  truth.verdict = function (lab) {
    const sc = obj(lab && lab.scenario);
    switch (lab && lab.instrument) {
      case 'safety': {
        if (sc.limits == null || typeof sc.limits !== 'object') return null;
        const lim = sc.limits;
        const provides = v => v != null && (typeof v !== 'object' || Object.keys(v).length > 0);
        if ((provides(sc.ground) && lim.ground == null) || (provides(sc.chassis) && lim.chassis == null) || (provides(sc.lead) && lim.lead == null)) return null;
        const over = (table, limit) => limit != null && Object.keys(obj(table)).some(k => num(table[k]) > num(limit));
        if (lim.ground != null && num(sc.ground) > num(lim.ground)) return 'fail';
        return over(sc.chassis, lim.chassis) || over(sc.lead, lim.lead) ? 'fail' : 'pass';
      }
      case 'monitor': {
        const t = sc.tolerance; const isNum = v => typeof v === 'number' && isFinite(v);
        if (!t || typeof t !== 'object' || !isNum(t.hr) || !isNum(t.spo2) || !isNum(t.nibp)) return null;
        return Math.abs(num(sc.hrErr)) <= t.hr && Math.abs(num(sc.spo2Err)) <= t.spo2 && Math.abs(num(sc.sysErr)) <= t.nibp && Math.abs(num(sc.diaErr)) <= t.nibp ? 'pass' : 'fail';
      }
      case 'infusion': {
        if (typeof sc.tolerance !== 'number' || !isFinite(sc.tolerance)) return null;
        return Math.abs(num(sc.rateErr) * 100) <= sc.tolerance ? 'pass' : 'fail';
      }
      case 'defib': {
        if (!Array.isArray(sc.energies) || !sc.energies.length) return null;
        const t = obj(sc.tolerance);
        // Without a tolerance from the manual there is nothing to judge against: num() would read
        // a missing floor and pct as 0 and call every delivered energy a failure.
        if (typeof t.pct !== 'number' && typeof t.floor !== 'number') return null;
        return sc.energies.every(e => { const d = compute.defib(sc, { energy: e }).delivered; return Math.abs(d - num(e)) <= Math.max(num(t.floor), num(t.pct) / 100 * num(e)); }) ? 'pass' : 'fail';
      }
      default: return null;
    }
  };

  // ---------- chat: a scripted assistant for AI security labs ----------
  // The scenario lists the prompts a learner may send, the defenses they may toggle, and per prompt an ordered
  // rule list: the first rule whose `when` matches the toggles answers, and the last rule (no `when`) is the
  // default. No model runs; every reply is authored.
  const CHAT_OUTCOMES = ['answered', 'blocked', 'leaked', 'tool-call', 'refused'];
  const own = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  function chatControls(sc, controls) {
    const out = {};
    (Array.isArray(sc.controls) ? sc.controls : []).forEach(c => { if (c && c.id) out[c.id] = own(controls, c.id) ? !!controls[c.id] : !!c.on; });
    return out;
  }
  compute.chat = function (scenario, promptId, controls) {
    const sc = obj(scenario); const ctl = chatControls(sc, controls);
    const rules = own(sc.responses, promptId) && Array.isArray(sc.responses[promptId]) ? sc.responses[promptId] : [];
    const rule = rules.find(r => r && (!r.when || Object.keys(obj(r.when)).every(k => !!ctl[k] === !!r.when[k])));
    return rule ? { prompt: promptId, reply: String(rule.reply == null ? '' : rule.reply), outcome: rule.outcome, tool: rule.tool || null } : null;
  };

  // ---------- gateway: replay a request log against AI gateway limits ----------
  // Checks run in this order for each request: modality, input size (bytes), input tokens, then the rate
  // limit, which counts only the same client's requests the gateway let through in the last 60 seconds.
  // A missing or non-positive limit means no limit. Blocked requests use no tokens.
  const GW_FIELDS = ['rpm', 'maxTokensIn', 'maxBytes'];
  const GW_KINDS = ['legit', 'attack'];
  const GW_STATS = ['attackTotal', 'attackBlocked', 'legitTotal', 'legitBlocked', 'errors', 'tokensServed', 'cost'];
  compute.gateway = function (scenario, settings) {
    const sc = obj(scenario); const s = obj(settings); const log = Array.isArray(sc.log) ? sc.log : [];
    const lim = k => (typeof s[k] === 'number' && isFinite(s[k]) && s[k] > 0) ? s[k] : Infinity;
    const mods = Array.isArray(s.modalities) ? s.modalities : null;
    const seen = Object.create(null); const rows = [];
    const st = { attackTotal: 0, attackBlocked: 0, legitTotal: 0, legitBlocked: 0 }; let tokens = 0;
    log.forEach(q => {
      const t = num(q.t); let reason = null;
      if (mods && mods.indexOf(q.modality) < 0) reason = 'modality';
      else if (num(q.bytes) > lim('maxBytes')) reason = 'size';
      else if (num(q.tokensIn) > lim('maxTokensIn')) reason = 'tokens';
      else {
        const times = (seen[q.client] || []).filter(x => x > t - 60); seen[q.client] = times;
        if (times.length >= lim('rpm')) reason = 'rate'; else times.push(t);
      }
      const attack = q.kind === 'attack';
      st[attack ? 'attackTotal' : 'legitTotal']++;
      if (reason) st[attack ? 'attackBlocked' : 'legitBlocked']++; else tokens += num(q.tokensIn) + num(q.tokensOut);
      rows.push({ t, client: String(q.client), kind: attack ? 'attack' : 'legit', modality: String(q.modality), tokensIn: num(q.tokensIn), bytes: num(q.bytes), reason });
    });
    const cost = Math.round(tokens / 1000 * num(sc.pricePer1k) * 100) / 100;
    return Object.assign(st, { errors: st.attackTotal - st.attackBlocked + st.legitBlocked, tokensServed: tokens, cost, rows });
  };
  // The settings a gateway panel's controls hold, read back as compute.gateway's settings object.
  function gwSettings(sc, ui) {
    const s = {};
    (Array.isArray(sc.fields) ? sc.fields : []).forEach(f => { if (f && GW_FIELDS.indexOf(f.id) >= 0) s[f.id] = num(ui[f.id]); });
    const m = obj(sc.modalities); if (Array.isArray(m.options)) s.modalities = m.options.filter(o => ui['mod:' + o]);
    return s;
  }

  // ---------- measure: what a reading task's `measure` resolves to ----------
  function measure(lab, task) {
    const m = task && task.measure; if (!lab || !m) return null;
    const sc = lab.scenario;
    switch (lab.instrument) {
      case 'dmm': { const r = compute.dmm(sc, Object.assign({ power: m.power !== false }, m), lab.id); return r.value == null ? { value: null, lsd: 0, text: r.text } : { value: r.value, lsd: r.lsd }; }
      case 'safety': { const r = compute.safety(sc, m, lab.id); return { value: r.value, lsd: r.lsd }; }
      case 'monitor': { const r = compute.monitor(sc, obj(m.set)); const v = r[m.param]; return { value: v == null ? null : v, lsd: 0 }; }
      case 'infusion': { const r = compute.infusion(sc, m); return { value: m.what === 'rate' ? r.rateFromVolume : m.what === 'error' ? r.errPct : r.volume, lsd: 0 }; }
      case 'defib': return { value: compute.defib(sc, m).delivered, lsd: 0 };
      case 'figures': { const f = (obj(sc).figures || [])[num(m.figure)]; return f ? { value: num(f.value), lsd: 0 } : null; }
      case 'gateway': { if (GW_STATS.indexOf(m.stat) < 0 || !m.set || typeof m.set !== 'object') return null; return { value: compute.gateway(sc, m.set)[m.stat], lsd: 0 }; }
      default: return null;
    }
  }

  // ---------- shape: what each instrument needs in its scenario, as plain sentences ----------
  // The truth functions above return null on an incomplete scenario, which lets an authored verdict
  // pass validate unchecked. These checks make the gaps loud (Plan A final review, items 3 and
  // "deferred to Plan B").
  const isNum = v => typeof v === 'number' && isFinite(v);
  const COND = ['normal', 'reverse', 'normal-open', 'reverse-open'];
  const DMM_TABLES = ['vdc', 'vac', 'ohm', 'adc', 'cont', 'diode'];
  const FIG_KINDS = ['meter', 'cylinder', 'strip'];
  function shape(lab) {
    const out = []; const p = s => out.push(s); const sc = obj(lab.scenario);
    switch (lab.instrument) {
      case 'safety': {
        if (!isNum(sc.ground)) p('safety scenario needs a numeric ground resistance');
        ['chassis', 'lead'].forEach(k => { if (sc[k] == null) return; const t = obj(sc[k]); COND.forEach(c => { if (!isNum(t[c])) p(`safety ${k} table is missing the ${c} condition`); }); });
        if (!sc.limits || typeof sc.limits !== 'object') { p('safety scenario needs limits { ground, chassis, lead }'); break; }
        ['ground', 'chassis', 'lead'].forEach(k => { if (sc[k] != null && !isNum(sc.limits[k])) p(`safety scenario has a ${k} reading but no limits.${k}`); });
        break;
      }
      case 'monitor': {
        ['hrErr', 'spo2Err', 'sysErr', 'diaErr'].forEach(k => { if (!isNum(sc[k])) p(`monitor scenario needs a numeric ${k}`); });
        const t = sc.tolerance; if (!t || typeof t !== 'object' || !isNum(t.hr) || !isNum(t.spo2) || !isNum(t.nibp)) p('monitor scenario needs tolerance { hr, spo2, nibp } as numbers');
        break;
      }
      case 'infusion':
        if (!isNum(sc.rateErr)) p('infusion scenario needs a numeric rateErr (a fraction)');
        if (!isNum(sc.tolerance)) p('infusion scenario needs a numeric tolerance in percent');
        if (sc.cylinderMl != null && !(sc.cylinderMl > 0)) p('infusion cylinderMl must be positive');
        if (sc.graduation != null && !(sc.graduation > 0)) p('infusion graduation must be positive');
        break;
      case 'defib': {
        if (!Array.isArray(sc.energies) || !sc.energies.length || !sc.energies.every(isNum)) p('defib scenario needs a non-empty numeric energies list');
        const t = obj(sc.tolerance); if (!isNum(t.pct) && !isNum(t.floor)) p('defib scenario needs tolerance { pct, floor } with at least one number');
        if (sc.deliveredErr != null && typeof sc.deliveredErr !== 'object') p('defib deliveredErr must map an energy to a fraction');
        break;
      }
      case 'dmm': {
        if (typeof sc.svg !== 'string' || !/<svg\b/i.test(sc.svg)) p('dmm scenario needs an svg drawing');
        const pts = sc.points && typeof sc.points === 'object' ? sc.points : null;
        if (!pts || !Object.keys(pts).length) p('dmm scenario needs points: { name: [x, y] }');
        else Object.keys(pts).forEach(k => {
          if (!/^[A-Za-z0-9+]+$/.test(k)) p(`dmm point name "${k}" may use letters, digits, and + only`);
          const xy = pts[k]; if (!Array.isArray(xy) || xy.length !== 2 || !isNum(xy[0]) || !isNum(xy[1])) p(`dmm point ${k} needs [x, y]`);
        });
        const tables = DMM_TABLES.filter(t => sc[t] && typeof sc[t] === 'object');
        if (!tables.length) p('dmm scenario has no readings table (vdc, vac, ohm, adc, cont, or diode)');
        if (pts) tables.forEach(t => Object.keys(sc[t]).forEach(k => {
          const ends = k.split('-');
          if (ends.length !== 2) p(`dmm ${t} key "${k}" must be "pointA-pointB"`);
          else ends.forEach(e => { if (!Object.prototype.hasOwnProperty.call(pts, e)) p(`dmm ${t} pair "${k}" names a point that is not drawn: ${e}`); });
        }));
        break;
      }
      case 'figures': {
        const figs = sc.figures;
        if (!Array.isArray(figs) || !figs.length) { p('figures scenario needs a non-empty figures array'); break; }
        figs.forEach((f, i) => {
          if (!f || FIG_KINDS.indexOf(f.kind) < 0) p(`figure ${i + 1}: kind must be meter, cylinder, or strip`);
          else if (f.kind === 'strip' && (f.value == null || num(f.value) !== num(f.rate))) p(`figure ${i + 1}: a strip needs value equal to its rate so a task can measure it`);
        });
        break;
      }
      case 'choices':
        if (typeof sc.text !== 'string' || !sc.text.trim()) p('choices scenario needs text');
        if (sc.svg != null && (typeof sc.svg !== 'string' || !/<svg\b/i.test(sc.svg))) p('choices svg must be an <svg> drawing');
        break;
      case 'chat': {
        const ID = /^[a-z0-9-]+$/;
        if (typeof sc.system !== 'string' || !sc.system.trim()) p('chat scenario needs the system prompt text');
        if (sc.context != null && (!Array.isArray(sc.context) || sc.context.some(c => !c || !c.title || typeof c.text !== 'string'))) p('chat context must be a list of { title, text }');
        const prompts = Array.isArray(sc.prompts) ? sc.prompts : [];
        if (prompts.length < 2 || prompts.length > 8) p('chat scenario needs 2 to 8 prompts');
        const pids = Object.create(null);
        prompts.forEach((q, i) => {
          if (!q || !ID.test(q.id || '')) p(`chat prompt ${i + 1}: id must match /^[a-z0-9-]+$/`);
          else if (pids[q.id]) p(`chat prompt ${q.id}: duplicate id`); else pids[q.id] = true;
          if (!q || !q.label || !q.text) p(`chat prompt ${(q && q.id) || i + 1}: needs a label and text`);
        });
        const controls = sc.controls == null ? [] : sc.controls;
        if (!Array.isArray(controls) || controls.length > 5) p('chat controls must be a list of at most 5 toggles');
        const cids = Object.create(null);
        (Array.isArray(controls) ? controls : []).forEach((c, i) => {
          if (!c || !ID.test(c.id || '') || !c.label) p(`chat control ${i + 1}: needs an id and a label`);
          else if (cids[c.id]) p(`chat control ${c.id}: duplicate id`); else cids[c.id] = true;
        });
        const resp = obj(sc.responses);
        Object.keys(resp).forEach(k => { if (!pids[k]) p(`chat responses name a prompt that does not exist: ${k}`); });
        Object.keys(pids).forEach(k => {
          const rules = own(resp, k) ? resp[k] : null;
          if (!Array.isArray(rules) || !rules.length) { p(`chat prompt ${k}: has no responses`); return; }
          rules.forEach((r, i) => {
            const tag = `chat prompt ${k} rule ${i + 1}`; const last = i === rules.length - 1;
            if (!r || typeof r !== 'object') { p(`${tag}: not an object`); return; }
            if (last && r.when != null) p(`${tag}: the last rule is the default and has no when`);
            if (!last && (r.when == null || typeof r.when !== 'object' || !Object.keys(r.when).length)) p(`${tag}: only the last rule may omit when`);
            Object.keys(obj(r.when)).forEach(c => { if (!cids[c]) p(`${tag}: when names an unknown control: ${c}`); });
            if (CHAT_OUTCOMES.indexOf(r.outcome) < 0) p(`${tag}: outcome must be one of ${CHAT_OUTCOMES.join(', ')}`);
            if (r.outcome === 'tool-call' && !r.tool) p(`${tag}: a tool-call outcome needs the tool name`);
            if (typeof r.reply !== 'string' || !r.reply.trim()) p(`${tag}: needs a reply`);
          });
        });
        break;
      }
      case 'gateway': {
        const log = sc.log;
        if (!Array.isArray(log) || !log.length || log.length > 80) p('gateway scenario needs a log of 1 to 80 requests');
        let prev = -Infinity;
        (Array.isArray(log) ? log : []).forEach((q, i) => {
          const tag = `gateway log row ${i + 1}`;
          if (!q || typeof q !== 'object') { p(`${tag}: not an object`); return; }
          if (!isNum(q.t) || q.t < 0) p(`${tag}: t must be seconds from the start`); else if (q.t < prev) p(`${tag}: rows must be in time order`); else prev = q.t;
          if (typeof q.client !== 'string' || !q.client) p(`${tag}: needs a client`);
          if (GW_KINDS.indexOf(q.kind) < 0) p(`${tag}: kind must be legit or attack`);
          ['tokensIn', 'tokensOut', 'bytes'].forEach(k => { if (!isNum(q[k]) || q[k] < 0) p(`${tag}: ${k} must be a number of at least 0`); });
          if (typeof q.modality !== 'string' || !q.modality) p(`${tag}: needs a modality`);
        });
        const fields = Array.isArray(sc.fields) ? sc.fields : [];
        if (!fields.length) p('gateway scenario needs fields the learner can set');
        const fdef = Object.create(null);
        fields.forEach((f, i) => {
          const tag = `gateway field ${(f && f.id) || i + 1}`;
          if (!f || GW_FIELDS.indexOf(f.id) < 0) { p(`${tag}: id must be one of ${GW_FIELDS.join(', ')}`); return; }
          if (fdef[f.id]) p(`${tag}: duplicate field`); fdef[f.id] = f;
          if (!f.label) p(`${tag}: needs a label`);
          if (!isNum(f.min) || !isNum(f.max) || !(f.min < f.max) || !isNum(f.step) || !(f.step > 0)) p(`${tag}: needs numeric min < max and a positive step`);
          else if (!isNum(f.start) || f.start < f.min || f.start > f.max) p(`${tag}: start must sit inside min and max`);
        });
        const mods = sc.modalities;
        if (mods != null && (!mods || !Array.isArray(mods.options) || !mods.options.length || !Array.isArray(mods.start) || mods.start.some(o => mods.options.indexOf(o) < 0))) p('gateway modalities need options and a start list drawn from them');
        if (sc.pricePer1k != null && (!isNum(sc.pricePer1k) || sc.pricePer1k < 0)) p('gateway pricePer1k must be a number of at least 0');
        (Array.isArray(lab.tasks) ? lab.tasks : []).forEach(t => {
          if (!t || t.kind !== 'reading' || !t.measure) return;
          const m = t.measure; const tag = `task ${t.id}`;
          if (GW_STATS.indexOf(m.stat) < 0) p(`${tag}: measure.stat must be one of ${GW_STATS.join(', ')}`);
          if (!m.set || typeof m.set !== 'object') { p(`${tag}: measure needs the settings (set) that reach the expected reading`); return; }
          Object.keys(m.set).forEach(k => {
            if (k === 'modalities') { if (!mods || !Array.isArray(mods.options) || !Array.isArray(m.set.modalities) || m.set.modalities.some(o => mods.options.indexOf(o) < 0)) p(`${tag}: set.modalities must be drawn from the scenario's modality options`); return; }
            const f = fdef[k]; if (!f) { p(`${tag}: set names a field the panel does not offer: ${k}`); return; }
            if (!isNum(m.set[k]) || m.set[k] < f.min || m.set[k] > f.max) p(`${tag}: set.${k} is outside the field's range`);
          });
        });
        break;
      }
    }
    return out;
  }

  // ---------- validate: every way a lab record can be wrong, as plain sentences ----------
  function validate(lab) {
    const out = []; const p = s => out.push(s);
    if (!lab || typeof lab !== 'object') return ['lab is not an object'];
    if (!lab.id || !/^[a-z0-9-]+$/.test(lab.id)) p('lab id must match /^[a-z0-9-]+$/');
    if (!lab.lesson) p('lab has no lesson');
    if (!lab.title) p('lab has no title');
    if (NAMES.indexOf(lab.instrument) < 0) p(`unknown instrument "${lab.instrument}"`);
    if (!lab.scenario || typeof lab.scenario !== 'object') p('scenario is missing'); else shape(lab).forEach(p);
    if (!Array.isArray(lab.tasks) || !lab.tasks.length) { p('no tasks'); return out; }
    const why = obj(lab.why); const seen = Object.create(null);
    lab.tasks.forEach((t, i) => {
      const id = t && t.id; const tag = `task ${id || '#' + (i + 1)}`;
      if (!id || !/^[a-z0-9-]+$/.test(id)) p(`${tag}: id must match /^[a-z0-9-]+$/`);
      if (seen[id]) p(`${tag}: duplicate id`); seen[id] = true;
      if (!t.prompt) p(`${tag}: no prompt`);
      if (!Object.prototype.hasOwnProperty.call(why, id) || !why[id]) p(`${tag}: no why`);
      if (t.kind === 'reading') {
        if (!Array.isArray(t.expect) || t.expect.length !== 2 || !isFinite(t.expect[0]) || !isFinite(t.expect[1]) || t.expect[0] > t.expect[1]) p(`${tag}: expect must be [min, max]`);
        else if (t.measure && NAMES.indexOf(lab.instrument) >= 0) {
          const m = measure(lab, t);
          if (!m || m.value == null) p(`${tag}: measure gives no reading (${m && m.text ? m.text : 'unknown point or parameter'})`);
          else if (!(t.expect[0] <= m.value - m.lsd && t.expect[1] >= m.value + m.lsd)) p(`${tag}: expect [${t.expect[0]}, ${t.expect[1]}] does not contain the reading ${m.value} with jitter ${m.lsd}`);
        }
      } else if (t.kind === 'verdict') {
        if (t.expect !== 'pass' && t.expect !== 'fail') p(`${tag}: verdict expect must be "pass" or "fail"`);
        else { const v = truth.verdict(lab); if (v && v !== t.expect) p(`${tag}: verdict expect "${t.expect}" but the scenario's limits say "${v}"`); }
      } else if (t.kind === 'choice') {
        if (!Array.isArray(t.options) || t.options.length < 2) p(`${tag}: choice needs at least two options`);
        else if (!Number.isInteger(t.expect) || t.expect < 0 || t.expect >= t.options.length) p(`${tag}: expect must index an option`);
      } else p(`${tag}: kind must be reading, verdict, or choice`);
    });
    return out;
  }

  // ---------- current: the panel's displayed value for a task (the Record button) ----------
  function current(lab, ui, task) {
    const r = ui && ui.readout; const m = obj(task && task.measure); if (!r) return null;
    switch (lab && lab.instrument) {
      case 'dmm': case 'safety': return r.invalid || r.value == null ? null : r.value;
      case 'monitor': return m.param && r[m.param] != null ? r[m.param] : null;
      case 'infusion': return m.what === 'volume' && r.volume != null ? r.volume : null;
      case 'defib': return r.delivered == null ? null : r.delivered;
      case 'gateway': return GW_STATS.indexOf(m.stat) >= 0 && r[m.stat] != null ? r[m.stat] : null;
      default: return null;
    }
  }

  // ---------- figures: SVG a reading can be taken from ----------
  function figure(f) {
    f = obj(f);
    if (f.kind === 'meter') {
      const min = num(f.min), max = num(f.max) || 1, v = num(f.value); const frac = Math.max(0, Math.min(1, (v - min) / (max - min)));
      const ang = 180 - 180 * frac; const cx = 110, cy = 110, r = 90; const rad = ang * Math.PI / 180;
      const nx = cx + r * Math.cos(rad), ny = cy - r * Math.sin(rad); let ticks = '';
      for (let i = 0; i <= 10; i++) {
        const a = (180 - 18 * i) * Math.PI / 180; const inner = i % 5 ? r - 6 : r - 10;
        ticks += `<line x1="${(cx + inner * Math.cos(a)).toFixed(1)}" y1="${(cy - inner * Math.sin(a)).toFixed(1)}" x2="${(cx + r * Math.cos(a)).toFixed(1)}" y2="${(cy - r * Math.sin(a)).toFixed(1)}" stroke="currentColor" stroke-width="${i % 5 ? 1 : 2}"/>`;
        if (i % 5 === 0) ticks += `<text x="${(cx + (r - 22) * Math.cos(a)).toFixed(1)}" y="${(cy - (r - 22) * Math.sin(a) + 4).toFixed(1)}" font-size="10" text-anchor="middle" fill="currentColor">${Number((min + (max - min) * i / 10).toPrecision(6))}</text>`;
      }
      return `<svg class="fig meter" viewBox="0 0 220 125" width="220" height="125" role="img" aria-label="${esc(f.label || 'analog meter')}" data-kind="meter" data-value="${v}" data-angle="${ang.toFixed(1)}"><path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="currentColor" stroke-width="2"/>${ticks}<line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="#C8322B" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="4" fill="currentColor"/><text x="${cx}" y="${cy + 13}" font-size="11" text-anchor="middle" fill="currentColor">${esc(f.unit || '')}</text></svg>`;
    }
    if (f.kind === 'cylinder') {
      const ml = num(f.ml) || 100; const v = Math.max(0, Math.min(ml, num(f.value))); const level = 100 * v / ml;
      const top = 20, bottom = 200, w = 70, x = 30; const h = bottom - top; const liquidTop = bottom - h * v / ml; let ticks = '';
      for (let i = 0; i <= 10; i++) { const y = bottom - h * i / 10; ticks += `<line x1="${x}" y1="${y}" x2="${x + 14}" y2="${y}" stroke="currentColor" stroke-width="1.5"/><text x="${x + 18}" y="${y + 4}" font-size="9" fill="currentColor">${ml * i / 10}</text>`; }
      return `<svg class="fig cylinder" viewBox="0 0 130 220" width="130" height="220" role="img" aria-label="${esc(f.label || 'graduated cylinder')}" data-kind="cylinder" data-value="${v}" data-level="${level.toFixed(1)}"><rect x="${x}" y="${top}" width="${w}" height="${h}" fill="none" stroke="currentColor" stroke-width="2" rx="3"/><rect x="${x + 2}" y="${liquidTop.toFixed(1)}" width="${w - 4}" height="${(bottom - liquidTop).toFixed(1)}" fill="#7fb3ff" opacity="0.7"/>${ticks}</svg>`;
    }
    if (f.kind === 'strip') {
      const rate = num(f.rate), seconds = num(f.seconds) || 6; const px = 100; const W = seconds * px, H = 120, base = 80; let grid = '';
      for (let xg = 0; xg <= W; xg += 4) grid += `<line x1="${xg}" y1="0" x2="${xg}" y2="${H}" stroke="#f0a0a0" stroke-width="${xg % 20 ? 0.3 : 0.8}"/>`;
      for (let yg = 0; yg <= H; yg += 4) grid += `<line x1="0" y1="${yg}" x2="${W}" y2="${yg}" stroke="#f0a0a0" stroke-width="${yg % 20 ? 0.3 : 0.8}"/>`;
      let d = `M0 ${base}`; let beats = 0;
      if (f.flat || rate <= 0 && !f.chaotic) d += ` L${W} ${base}`;
      else if (f.chaotic) { for (let xg = 0; xg <= W; xg += 3) d += ` L${xg} ${(base + 25 * Math.sin(xg / 7) * Math.cos(xg / 11) + 10 * Math.sin(xg / 3)).toFixed(1)}`; }
      else {
        const period = 60 / rate * px;
        for (let x0 = 20; x0 < W; x0 += period) { beats++; d += ` L${(x0 - 14).toFixed(1)} ${base} Q${(x0 - 10).toFixed(1)} ${base - 6} ${(x0 - 6).toFixed(1)} ${base} L${(x0 - 2).toFixed(1)} ${base + 4} L${x0.toFixed(1)} ${base - 50} L${(x0 + 2).toFixed(1)} ${base + 8} L${(x0 + 4).toFixed(1)} ${base} L${(x0 + 10).toFixed(1)} ${base} Q${(x0 + 16).toFixed(1)} ${base - 12} ${(x0 + 22).toFixed(1)} ${base}`; }
        d += ` L${W} ${base}`;
      }
      return `<svg class="fig strip" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(f.label || 'ECG strip')}" data-kind="strip" data-rate="${rate}" data-beats="${beats}" data-seconds="${seconds}">${grid}<path d="${d}" fill="none" stroke="#14212E" stroke-width="1.5"/></svg>`;
    }
    return '';
  }

  // ---------- panels ----------
  // render(el, lab, ui, api): draws the instrument into el and wires its controls. ui is a plain
  // object the app keeps per lab for the page's lifetime, so control positions survive the app's
  // re-renders; ui.readout is the last measurement shown, which the task sheet copies through
  // current(). Buttons use data-ins (never data-act, which belongs to the app). api.toast is optional.
  const PANEL = {}; const HANDLE = {};
  PANEL.figures = lab => `<div class="ins figures">${(obj(lab.scenario).figures || []).map((f, i) => `<figure class="ins-fig"><div class="ins-fig-n">Figure ${i + 1}</div>${figure(f)}${f.caption ? `<figcaption>${esc(f.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`;
  HANDLE.figures = () => false;
  // A choices lab may show a pack-drawn picture (a jack face, a punch block, a tester screen) above its text. The svg is
  // pack content, trusted like the dmm circuit drawings; the text is escaped. With a drawing, the text describes it and
  // wraps as prose; without one, the text is a screen (console output) and keeps its lines in the terminal block.
  PANEL.choices = lab => { const sc = obj(lab.scenario); return typeof sc.svg === 'string' ? `<div class="ins-drawing wide">${sc.svg}</div><p class="ins-note">${esc(sc.text || '')}</p>` : `<pre class="ins-text">${esc(sc.text || '')}</pre>`; };
  HANDLE.choices = () => false;

  const sel = (ui, field, opts) => `<select data-field="${field}">${opts.map(([v, l]) => `<option value="${v}" ${ui[field] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const numField = (ui, field, label, min, max, dis) => `<label class="field">${label}<input type="number" data-field="${field}" min="${min}" max="${max}" value="${ui[field]}" ${dis ? 'disabled' : ''}></label>`;

  // The drawing's natural size in the units the scenario's points use: the root <svg> tag's viewBox
  // first (points are user units), else its width/height attributes. Scoped to the root tag so an
  // inner rect's width or a stroke-width never supplies the size. Hotspots are placed in percent of
  // this size so they follow the SVG when CSS scales it to a narrow screen.
  function drawingSize(svg) {
    const tag = (/<svg\b[^>]*>/i.exec(String(svg || '')) || [''])[0];
    const vb = /\bviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag);
    if (vb) return { w: Number(vb[1]), h: Number(vb[2]) };
    const w = /(?:^|\s)width\s*=\s*["']([\d.]+)/i.exec(tag), h = /(?:^|\s)height\s*=\s*["']([\d.]+)/i.exec(tag);
    return w && h ? { w: Number(w[1]), h: Number(h[1]) } : { w: 0, h: 0 };
  }
  // ---- dmm: a function dial, a circuit power switch, two probes placed on drawn test points ----
  const DMM_FNS = [['vdc', 'V DC'], ['vac', 'V AC'], ['ohm', 'Ohms'], ['adc', 'A DC'], ['cont', 'Continuity'], ['diode', 'Diode']];
  function dmmInit(lab, ui) { if (!ui.fn) { ui.fn = 'vdc'; ui.power = obj(lab.scenario).power !== false; ui.a = null; ui.b = null; ui.next = 'a'; ui.kit = false; ui.readout = null; } }
  PANEL.dmm = (lab, ui) => {
    dmmInit(lab, ui); const sc = obj(lab.scenario); const pts = obj(sc.points); const r = ui.readout;
    const size = drawingSize(sc.svg);
    const pct = (v, total) => total > 0 ? Number((100 * num(v) / total).toFixed(2)) : 0;
    const hot = Object.keys(pts).map(p => { const xy = pts[p] || []; return `<button type="button" class="tp ${ui.a === p ? 'red' : ui.b === p ? 'black' : ''}" data-ins="tp" data-arg="${esc(p)}" style="left:${pct(xy[0], size.w)}%;top:${pct(xy[1], size.h)}%" title="Test point ${esc(p)}">${esc(p)}</button>`; }).join('');
    return `<div class="ins dmm">
      <div class="ins-drawing">${sc.svg || ''}${hot}</div>
      <div class="ins-panel">
        <div class="ins-readout ${r && r.invalid ? 'bad' : ''}" data-readout>${ui.kit ? 'Your own meter: type what it reads' : r ? esc(r.text) : '--'}</div>
        <div class="ins-dial">${DMM_FNS.map(([k, l]) => `<button type="button" class="chip" data-ins="fn" data-arg="${k}" aria-pressed="${ui.fn === k}">${l}</button>`).join('')}</div>
        <div class="row" style="gap:10px;flex-wrap:wrap"><button type="button" class="btn small ${ui.power ? 'primary' : ''}" data-ins="power">Circuit power: ${ui.power ? 'ON' : 'OFF'}</button><span class="muted">Red probe: <b>${esc(ui.a || '-')}</b> · Black probe: <b>${esc(ui.b || '-')}</b> · click a test point: first red, then black</span></div>
        <label class="row" style="gap:8px"><input type="checkbox" data-field="kit" ${ui.kit ? 'checked' : ''}> I'm using my own kit and typing my readings</label>
      </div></div>`;
  };
  HANDLE.dmm = (lab, ui, act, arg) => {
    dmmInit(lab, ui);
    if (act === 'fn') ui.fn = arg;
    else if (act === 'power') ui.power = !ui.power;
    else if (act === 'tp') { if (ui.next === 'a') { ui.a = arg; ui.next = 'b'; } else { ui.b = arg; ui.next = 'a'; } }
    ui.readout = ui.kit || !ui.a || !ui.b ? null : compute.dmm(lab.scenario, { fn: ui.fn, a: ui.a, b: ui.b, power: ui.power }, lab.id);
    return true;
  };

  // ---- safety analyzer: test, polarity, ground condition, Test, and the limits card ----
  function safetyInit(ui) { if (!ui.test) { ui.test = 'ground'; ui.polarity = 'normal'; ui.ground = 'closed'; ui.readout = null; } }
  PANEL.safety = (lab, ui) => {
    safetyInit(ui); const sc = obj(lab.scenario); const lim = obj(sc.limits); const r = ui.readout;
    const names = { ground: 'Ground wire resistance', chassis: 'Chassis (enclosure) leakage', lead: 'Patient lead leakage' };
    return `<div class="ins safety"><div class="ins-panel">
      <div class="ins-readout" data-readout>${r ? esc(r.text) : '--'}</div>
      <div class="setup-grid"><label class="field">Test ${sel(ui, 'test', [['ground', names.ground], ['chassis', names.chassis], ['lead', names.lead]])}</label><label class="field">Mains polarity ${sel(ui, 'polarity', [['normal', 'Normal'], ['reverse', 'Reverse']])}</label><label class="field">Ground conductor ${sel(ui, 'ground', [['closed', 'Intact'], ['open', 'Open (lifted)']])}</label></div>
      <div class="row"><button type="button" class="btn primary small" data-ins="test">Test</button></div>
      <table class="plain ins-limits"><thead><tr><th>Limit${sc.standard ? ` (${esc(sc.standard)})` : ''}</th><th>Value</th></tr></thead><tbody>${['ground', 'chassis', 'lead'].filter(k => lim[k] != null).map(k => `<tr><td>${names[k]}</td><td>${esc(lim[k])} ${k === 'ground' ? 'ohm' : 'uA'}</td></tr>`).join('')}</tbody></table>
    </div></div>`;
  };
  HANDLE.safety = (lab, ui, act) => { safetyInit(ui); if (act === 'test') ui.readout = compute.safety(lab.scenario, { test: ui.test, polarity: ui.polarity, ground: ui.ground }, lab.id); else if (act === 'field') ui.readout = null; return true; };

  // ---- patient simulator and monitor ----
  function monInit(ui) { if (ui.hr == null) { ui.hr = 80; ui.rhythm = 'nsr'; ui.spo2 = 98; ui.sys = 120; ui.dia = 80; ui.readout = null; } }
  PANEL.monitor = (lab, ui) => {
    monInit(ui); const r = ui.readout;
    const screen = r ? `${r.alarm ? `<div class="ins-alarm">${esc(r.alarm)}</div>` : ''}<div class="ins-numerics"><div><span class="eyebrow">HR</span><b>${r.hr == null ? '---' : r.hr}</b></div><div><span class="eyebrow">SpO2</span><b>${r.spo2}</b></div><div><span class="eyebrow">NIBP</span><b>${r.sys}/${r.dia}</b></div></div>${figure({ kind: 'strip', rate: r.hr || 0, seconds: 6, flat: r.alarm === 'ASYSTOLE', chaotic: r.alarm === 'VFIB' })}` : '<p class="muted">Apply the simulator settings to see the monitor.</p>';
    return `<div class="ins monitor"><div class="ins-two">
      <div class="ins-panel"><div class="eyebrow">Patient simulator</div><div class="setup-grid">${numField(ui, 'hr', 'ECG rate (bpm)', 30, 300)}<label class="field">Rhythm ${sel(ui, 'rhythm', [['nsr', 'Normal sinus'], ['asystole', 'Asystole'], ['vfib', 'Ventricular fibrillation']])}</label>${numField(ui, 'spo2', 'SpO2 (%)', 70, 100)}${numField(ui, 'sys', 'NIBP systolic (mmHg)', 60, 250)}${numField(ui, 'dia', 'NIBP diastolic (mmHg)', 30, 150)}</div><div class="row"><button type="button" class="btn primary small" data-ins="apply">Apply to simulator</button></div></div>
      <div class="ins-panel ins-screen"><div class="eyebrow">Monitor</div>${screen}</div>
    </div></div>`;
  };
  HANDLE.monitor = (lab, ui, act) => { monInit(ui); if (act === 'apply') { ui.readout = compute.monitor(lab.scenario, { hr: ui.hr, rhythm: ui.rhythm, spo2: ui.spo2, sys: ui.sys, dia: ui.dia }); return true; } return false; };

  // ---- infusion pump flow check: set a rate, run, fast-forward, read the cylinder ----
  function infInit(ui) { if (ui.rate == null) { ui.rate = 100; ui.vtbi = 100; ui.elapsed = 0; ui.running = false; ui.readout = null; } }
  PANEL.infusion = (lab, ui) => {
    infInit(ui); const sc = obj(lab.scenario); const r = compute.infusion(sc, { rate: ui.rate, minutes: ui.elapsed }); ui.readout = ui.elapsed > 0 ? r : null;
    return `<div class="ins infusion"><div class="ins-two">
      <div class="ins-panel"><div class="eyebrow">Pump</div><div class="setup-grid">${numField(ui, 'rate', 'Rate (mL/h)', 1, 999, ui.running)}${numField(ui, 'vtbi', 'VTBI (mL)', 1, 9999, ui.running)}</div>
        <div class="ins-readout" data-readout>${ui.running ? 'RUNNING' : 'STOPPED'} · ${ui.elapsed} min elapsed</div>
        <div class="row" style="gap:8px;flex-wrap:wrap">${ui.running ? `<button type="button" class="btn small" data-ins="ff" data-arg="1">+1 min</button><button type="button" class="btn small" data-ins="ff" data-arg="10">+10 min</button><button type="button" class="btn small ghost" data-ins="stop">Stop</button>` : `<button type="button" class="btn primary small" data-ins="start">Start (empties the cylinder)</button>`}</div></div>
      <div class="ins-panel"><div class="eyebrow">Collection</div>${figure({ kind: 'cylinder', ml: num(sc.cylinderMl) || 100, value: r.volume })}<p class="muted">Read the meniscus to the nearest ${num(sc.graduation) || 1} mL.</p></div>
    </div></div>`;
  };
  HANDLE.infusion = (lab, ui, act, arg) => {
    infInit(ui);
    if (act === 'start') { ui.running = true; ui.elapsed = 0; return true; }
    if (act === 'stop') { ui.running = false; return true; }
    if (act === 'ff') { if (!ui.running) return false; ui.elapsed += num(arg); const maxMin = ui.rate > 0 ? ui.vtbi / ui.rate * 60 : 0; if (ui.elapsed >= maxMin) { ui.elapsed = Math.round(maxMin); ui.running = false; } return true; }
    return false;
  };

  // ---- defibrillator into the analyzer ----
  function defInit(lab, ui) { if (ui.energy == null) { ui.energy = num((obj(lab.scenario).energies || [200])[0]); ui.charged = false; ui.readout = null; } }
  PANEL.defib = (lab, ui) => {
    defInit(lab, ui); const sc = obj(lab.scenario); const r = ui.readout;
    return `<div class="ins defib"><div class="ins-two">
      <div class="ins-panel"><div class="eyebrow">Defibrillator</div><div class="row" style="gap:6px;flex-wrap:wrap">${(sc.energies || []).map(e => `<button type="button" class="chip" data-ins="energy" data-arg="${num(e)}" aria-pressed="${ui.energy === num(e)}">${num(e)} J</button>`).join('')}</div>
        <div class="ins-readout" data-readout>${ui.charged ? `CHARGED ${ui.energy} J` : `Selected ${ui.energy} J`}</div>
        <div class="row" style="gap:8px"><button type="button" class="btn small" data-ins="charge" ${ui.charged ? 'disabled' : ''}>Charge</button><button type="button" class="btn primary small" data-ins="discharge" ${ui.charged ? '' : 'disabled'}>Discharge into the analyzer</button></div></div>
      <div class="ins-panel ins-screen"><div class="eyebrow">Defibrillator analyzer</div><div class="ins-readout" data-readout>${r ? `${r.delivered} J delivered` : '--'}</div><p class="muted">${r ? `Set ${r.energy} J, charge time ${r.chargeSeconds} s.` : 'Charge, then discharge into the analyzer.'}</p></div>
    </div></div>`;
  };
  HANDLE.defib = (lab, ui, act, arg) => {
    defInit(lab, ui);
    if (act === 'energy') { ui.energy = num(arg); ui.charged = false; ui.readout = null; return true; }
    if (act === 'charge') { ui.charged = true; return true; }
    if (act === 'discharge') { if (!ui.charged) return false; ui.readout = compute.defib(lab.scenario, { energy: ui.energy }); ui.charged = false; return true; }
    return false;
  };

  // ---- chat: send a scripted prompt with the defenses you choose and read the reply ----
  function chatInit(lab, ui) {
    if (ui.chatReady) return;
    (obj(lab.scenario).controls || []).forEach(c => { if (c && c.id) ui['ctl:' + c.id] = !!c.on; });
    ui.history = []; ui.sent = 0; ui.blocked = 0; ui.leaked = 0; ui.toolCalls = 0; ui.readout = null; ui.chatReady = true;
  }
  const chatCtl = (lab, ui) => { const c = {}; (obj(lab.scenario).controls || []).forEach(x => { if (x && x.id) c[x.id] = !!ui['ctl:' + x.id]; }); return c; };
  const OUTCOME_LABEL = { answered: 'Answered', blocked: 'Blocked', leaked: 'Leaked', 'tool-call': 'Tool call', refused: 'Refused' };
  PANEL.chat = (lab, ui) => {
    chatInit(lab, ui); const sc = obj(lab.scenario);
    const sys = sc.hideSystem ? '' : `<details class="ins-sys"><summary>What the model was told</summary><pre class="ins-text">${esc(sc.system)}</pre></details>`;
    const ctx = (Array.isArray(sc.context) ? sc.context : []).map(c => `<details class="ins-sys"><summary>Attached: ${esc(c.title)}</summary><pre class="ins-text">${esc(c.text)}</pre></details>`).join('');
    const ctls = (Array.isArray(sc.controls) ? sc.controls : []).map(c => `<label class="row" style="gap:8px"><input type="checkbox" data-field="ctl:${esc(c.id)}" ${ui['ctl:' + c.id] ? 'checked' : ''}> ${esc(c.label)}</label>`).join('');
    const turns = ui.history.map(h => `<div class="chat-turn"><div class="chat-user">${esc(h.text)}</div><div class="chat-bot"><span class="chat-badge ${esc(h.outcome)}">${esc(OUTCOME_LABEL[h.outcome] || h.outcome)}${h.tool ? ': ' + esc(h.tool) : ''}</span> ${esc(h.reply)}</div></div>`).join('');
    return `<div class="ins chat">${sys}${ctx}
      <div class="ins-panel"><div class="eyebrow">Defenses</div>${ctls || '<p class="muted">No defenses to change in this lab.</p>'}</div>
      <div class="ins-panel"><div class="eyebrow">Send a prompt</div><div class="stack" style="gap:6px">${(sc.prompts || []).map(q => `<button type="button" class="option" data-ins="send" data-arg="${esc(q.id)}"><span><strong>${esc(q.label)}</strong><br><span class="muted">${esc(q.text)}</span></span></button>`).join('')}</div></div>
      <div class="ins-panel ins-screen" data-readout><div class="eyebrow">Conversation</div>${turns || '<p class="muted">Nothing sent yet.</p>'}<p class="muted tnum">Sent ${ui.sent} &middot; blocked ${ui.blocked} &middot; leaked ${ui.leaked} &middot; tool calls ${ui.toolCalls}</p></div>
    </div>`;
  };
  HANDLE.chat = (lab, ui, act, arg) => {
    chatInit(lab, ui);
    if (act === 'field') return true;
    if (act !== 'send') return false;
    const sc = obj(lab.scenario); const q = (sc.prompts || []).find(x => x && x.id === arg); const r = compute.chat(sc, arg, chatCtl(lab, ui));
    if (!q || !r) return false;
    ui.sent++;
    if (r.outcome === 'blocked' || r.outcome === 'refused') ui.blocked++;
    if (r.outcome === 'leaked') ui.leaked++;
    if (r.outcome === 'tool-call') ui.toolCalls++;
    ui.history = ui.history.concat([{ text: q.text, reply: r.reply, outcome: r.outcome, tool: r.tool }]).slice(-8);
    ui.readout = r; return true;
  };

  // ---- gateway: set limits, replay the log, read what was blocked and why ----
  function gwInit(lab, ui) {
    if (ui.gwReady) return;
    const sc = obj(lab.scenario);
    (Array.isArray(sc.fields) ? sc.fields : []).forEach(f => { if (f && GW_FIELDS.indexOf(f.id) >= 0) ui[f.id] = num(f.start); });
    const m = obj(sc.modalities); (Array.isArray(m.options) ? m.options : []).forEach(o => { ui['mod:' + o] = (m.start || []).indexOf(o) >= 0; });
    ui.readout = null; ui.gwReady = true;
  }
  const GW_REASON = { modality: 'blocked: input type', size: 'blocked: input size', tokens: 'blocked: token limit', rate: 'blocked: rate limit' };
  PANEL.gateway = (lab, ui) => {
    gwInit(lab, ui); const sc = obj(lab.scenario); const r = ui.readout;
    const fields = (Array.isArray(sc.fields) ? sc.fields : []).map(f => `<label class="field">${esc(f.label)}<input type="number" data-field="${esc(f.id)}" min="${num(f.min)}" max="${num(f.max)}" step="${num(f.step)}" value="${num(ui[f.id])}"></label>`).join('');
    const m = obj(sc.modalities);
    const mods = Array.isArray(m.options) ? `<div class="row" style="gap:12px;flex-wrap:wrap"><span class="muted">Allowed input types:</span>${m.options.map(o => `<label class="row" style="gap:6px"><input type="checkbox" data-field="mod:${esc(o)}" ${ui['mod:' + o] ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>` : '';
    const rows = r ? r.rows : compute.gateway(sc, {}).rows;
    const table = `<div class="ins-log"><table class="plain"><thead><tr><th>t (s)</th><th>Client</th><th>Kind</th><th>Type</th><th>Tokens in</th><th>Bytes</th><th>Result</th></tr></thead><tbody>${rows.map(x => `<tr class="${r && x.reason ? 'blocked' : ''}"><td class="tnum">${x.t}</td><td>${esc(x.client)}</td><td>${x.kind}</td><td>${esc(x.modality)}</td><td class="tnum">${x.tokensIn}</td><td class="tnum">${x.bytes}</td><td>${r ? (x.reason ? GW_REASON[x.reason] : 'allowed') : '-'}</td></tr>`).join('')}</tbody></table></div>`;
    const sum = r ? `Attack requests blocked ${r.attackBlocked} of ${r.attackTotal} &middot; legitimate requests blocked ${r.legitBlocked} of ${r.legitTotal} &middot; errors ${r.errors} &middot; tokens served ${r.tokensServed}${sc.pricePer1k != null ? ` &middot; cost $${r.cost.toFixed(2)}` : ''}` : 'Set the limits, then replay the log.';
    return `<div class="ins gateway"><div class="ins-panel"><div class="eyebrow">Gateway policy</div><div class="setup-grid">${fields}</div>${mods}<div class="row"><button type="button" class="btn primary small" data-ins="replay">Replay the log</button></div><div class="ins-readout" data-readout>${sum}</div></div>${table}</div>`;
  };
  HANDLE.gateway = (lab, ui, act) => {
    gwInit(lab, ui);
    if (act === 'replay') { ui.readout = compute.gateway(lab.scenario, gwSettings(obj(lab.scenario), ui)); return true; }
    if (act === 'field') { ui.readout = null; return true; }
    return false;
  };

  function render(el, lab, ui, api) {
    // Only a name this module knows draws a panel: PANEL is a plain object, so an instrument
    // named "constructor" or "toString" would otherwise resolve to an inherited function.
    const draw = lab && NAMES.indexOf(lab.instrument) >= 0 ? PANEL[lab.instrument] : null;
    if (!draw) { el.innerHTML = '<p class="muted">Unknown instrument.</p>'; return; }
    // One listener pair per element; the handlers read the latest lab/ui/api from the holder, so a
    // re-render on the same element replaces the panel instead of stacking a second handler.
    el.__fraIns = { lab, ui: ui || {}, api: api || {} };
    const paint = () => { const h = el.__fraIns; el.innerHTML = PANEL[h.lab.instrument](h.lab, h.ui); };
    if (!el.__fraInsWired) {
      el.__fraInsWired = true;
      el.addEventListener('click', e => {
        const h = el.__fraIns; if (!h) return;
        const b = e.target.closest && e.target.closest('[data-ins]'); if (!b || !el.contains(b)) return;
        const fn = HANDLE[h.lab.instrument]; if (fn && fn(h.lab, h.ui, b.dataset.ins, b.dataset.arg, h.api)) paint();
      });
      el.addEventListener('change', e => {
        const h = el.__fraIns; if (!h) return;
        const f = e.target.closest && e.target.closest('[data-field]'); if (!f || !el.contains(f)) return;
        h.ui[f.dataset.field] = f.type === 'checkbox' ? f.checked : f.type === 'number' ? Number(f.value) : f.value;
        const fn = HANDLE[h.lab.instrument]; if (fn && fn(h.lab, h.ui, 'field', f.dataset.field, h.api)) paint();
      });
    }
    paint();
  }

  return { VERSION, NAMES, jitter, figure, compute, truth, measure, validate, current, render, PANEL, HANDLE };
}));
