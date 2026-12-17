import { parseExpression, evaluateAst } from './math.js';

const nums = a => {
  if (!Array.isArray(a) || a.length > 100000) throw new Error('values must be an array of at most 100,000 items.');
  if (a.some(v => v === null || v === undefined || v === '' || typeof v === 'boolean' || typeof v === 'object')) {
    throw new Error('Values must not contain null, boolean, object, or empty entries.');
  }
  const x = a.map(Number);
  if (!x.every(Number.isFinite)) throw new Error('All values must be finite numbers.');
  return x;
};
const boundedInt = (value, fallback, min, max, label) => {
  const raw = value ?? fallback;
  if (raw === '' || typeof raw === 'boolean') throw new Error(`${label} must be an integer from ${min} to ${max}.`);
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${label} must be an integer from ${min} to ${max}.`);
  return n;
};
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;
const variance = (a, sample = false) => {
  if (a.length < (sample ? 2 : 1)) throw new Error('Not enough observations for requested variance.');
  const m = mean(a);
  return a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - (sample ? 1 : 0));
};
const quantile = (sorted, p) => {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};
function rand(seed) {
  let s = (seed !== undefined && seed !== null && Number.isFinite(Number(seed)) ? Number(seed) : Date.now()) >>> 0;
  return () => {
    s += 0x6D2B79F5; let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runAnalytics(tool, input = {}) {
  const action = input.action || (tool === 'statistical-sampling' ? 'simple' : tool === 'simulation-engine' ? 'monteCarlo' : 'describe');
  if (tool === 'statistics-engine') {
    if (action === 'frequency') {
      const values = input.values ?? input.data;
      if (!Array.isArray(values) || values.length > 100000) throw new Error('values must be an array of at most 100,000 items.');
      const counts = new Map();
      for (const v of values) { const k = String(v); counts.set(k, (counts.get(k) || 0) + 1); }
      return { count: values.length, frequencies: Object.fromEntries(counts) };
    }
    if (action === 'covariance' || action === 'correlation' || action === 'regression') {
      const x = nums(input.x), y = nums(input.y);
      if (x.length !== y.length || x.length < 2) throw new Error('x and y must have the same length and at least two values.');
      const mx = mean(x), my = mean(y), cov = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / (x.length - 1);
      if (action === 'covariance') return { covariance: cov, sample: true };
      const vx = variance(x, true), vy = variance(y, true);
      if (vx === 0 || vy === 0) throw new Error('Correlation and regression require non-constant x and y values.');
      const corr = cov / Math.sqrt(vx * vy);
      if (action === 'correlation') return { correlation: corr };
      const slope = cov / vx, intercept = my - slope * mx;
      return { slope, intercept, correlation: corr, rSquared: corr * corr };
    }
    const a = nums(input.values ?? input.data ?? []);
    if (!a.length) throw new Error('At least one numeric value is required.');
    const s = a.slice().sort((x, y) => x - y), m = mean(a);
    if (action === 'describe') {
      return {
        count: a.length, mean: m, median: quantile(s, .5), min: s[0], max: s.at(-1), range: s.at(-1) - s[0],
        variancePopulation: variance(a), varianceSample: a.length > 1 ? variance(a, true) : null,
        standardDeviationPopulation: Math.sqrt(variance(a)), standardDeviationSample: a.length > 1 ? Math.sqrt(variance(a, true)) : null,
        q1: quantile(s, .25), q3: quantile(s, .75), iqr: quantile(s, .75) - quantile(s, .25)
      };
    }
    if (action === 'percentile') {
      const p = Number(input.p);
      if (input.p === '' || input.p === null || input.p === undefined || typeof input.p === 'boolean' || !Number.isFinite(p) || p < 0 || p > 100) {
        throw new Error('p must be between 0 and 100.');
      }
      return { percentile: p, value: quantile(s, p / 100) };
    }
    throw new Error('Statistics actions: describe, percentile, frequency, covariance, correlation, regression.');
  }
  if (tool === 'statistical-sampling') {
    const population = input.population;
    if (!Array.isArray(population) || population.length < 1 || population.length > 100000) throw new Error('population must be an array of 1–100,000 items.');
    const n = boundedInt(input.size, 1, 1, population.length, 'size'), random = rand(input.seed);
    let sample = [];
    if (action === 'systematic') {
      const step = population.length / n, offset = random() * step;
      for (let i = 0; i < n; i++) sample.push(population[Math.min(population.length - 1, Math.floor(offset + i * step))]);
    } else if (action === 'stratified') {
      const strata = input.strata;
      if (!strata || typeof strata !== 'string') throw new Error('strata field name is required for stratified sampling.');
      const groups = new Map();
      for (const v of population) {
        const k = String(v?.[strata]);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(v);
      }
      const entries = [...groups.values()].map(group => ({
        group: group.slice(),
        take: Math.floor(n * group.length / population.length),
        fraction: (n * group.length / population.length) % 1
      }));
      let remaining = n - entries.reduce((s, x) => s + x.take, 0);
      entries.sort((a, b) => b.fraction - a.fraction);
      for (let i = 0; i < entries.length && remaining > 0; i++) {
        if (entries[i].take < entries[i].group.length) {
          entries[i].take++;
          remaining--;
        }
      }
      for (const entry of entries) {
        const group = entry.group;
        for (let i = 0; i < entry.take; i++) {
          const j = i + Math.floor(random() * (group.length - i));
          [group[i], group[j]] = [group[j], group[i]];
          sample.push(group[i]);
        }
      }
    } else if (action === 'simple' || action === 'sample') {
      const a = population.slice();
      for (let i = 0; i < n; i++) {
        const j = i + Math.floor(random() * (a.length - i));
        [a[i], a[j]] = [a[j], a[i]];
        sample.push(a[i]);
      }
    } else throw new Error('Sampling actions: simple, systematic, stratified.');
    return { method: action, sample, size: sample.length, populationSize: population.length, seed: input.seed ?? null };
  }
  if (tool === 'simulation-engine') {
    if (action === 'monteCarlo') {
      const ast = parseExpression(input.expression || 'x'), min = Number(input.min ?? 0), max = Number(input.max ?? 1), n = boundedInt(input.samples, 10000, 100, 500000, 'samples');
      if (!Number.isFinite(min) || !Number.isFinite(max) || !(max > min)) throw new Error('min and max must be finite and max must be greater than min.');
      const random = rand(input.seed), vals = new Array(n);
      for (let i = 0; i < n; i++) {
        vals[i] = evaluateAst(ast, { ...(input.variables || {}), [input.variable || 'x']: min + random() * (max - min) });
        if (!Number.isFinite(vals[i])) throw new Error('Monte Carlo expression produced a non-finite value.');
      }
      const m = mean(vals), sd = Math.sqrt(variance(vals));
      return { samples: n, estimatedMean: m, standardError: sd / Math.sqrt(n), sampleStandardDeviation: sd, domain: [min, max], seed: input.seed ?? null };
    }
    if (action === 'estimatePi') {
      const n = boundedInt(input.samples, 100000, 100, 1000000, 'samples'), r = rand(input.seed);
      let hit = 0;
      for (let i = 0; i < n; i++) { const x = r() * 2 - 1, y = r() * 2 - 1; if (x * x + y * y <= 1) hit++; }
      return { estimate: 4 * hit / n, samples: n, inside: hit, standardError: 4 * Math.sqrt((hit / n) * (1 - hit / n) / n) };
    }
    if (action === 'euler') {
      const expr = parseExpression(input.derivative || input.expression || 'y'), t0 = Number(input.t0 ?? 0), y0 = Number(input.y0 ?? 0), tEnd = Number(input.tEnd), steps = boundedInt(input.steps, 1000, 1, 100000, 'steps');
      if (!Number.isFinite(t0) || !Number.isFinite(y0) || !Number.isFinite(tEnd) || tEnd === t0) throw new Error('tEnd must be finite and different from t0.');
      const h = (tEnd - t0) / steps, points = [{ t: t0, y: y0 }];
      let t = t0, y = y0;
      for (let i = 0; i < steps; i++) {
        const dy = evaluateAst(expr, { t, y });
        y += h * dy; t += h;
        if (!Number.isFinite(y)) throw new Error('Simulation diverged to a non-finite value.');
        if (i === steps - 1 || i % Math.max(1, Math.floor(steps / 100)) === 0) points.push({ t, y });
      }
      return { method: 'forward-euler', steps, final: { t, y }, points };
    }
    if (action === 'dice') {
      const dice = boundedInt(input.dice, 1, 1, 100, 'dice'), sides = boundedInt(input.sides, 6, 2, 1000, 'sides'), trials = boundedInt(input.trials, 1, 1, 100000, 'trials'), r = rand(input.seed);
      const results = [];
      for (let i = 0; i < trials; i++) {
        let total = 0, rolls = [];
        for (let j = 0; j < dice; j++) { const v = 1 + Math.floor(r() * sides); total += v; rolls.push(v); }
        results.push({ rolls, total });
      }
      return { results, trialCount: trials, seed: input.seed ?? null };
    }
    throw new Error('Simulation actions: monteCarlo, estimatePi, euler, dice.');
  }
  throw new Error(`Unsupported analytics tool: ${tool}`);
}

export function runDateTime(input = {}) {
  const action = input.action || 'parse';
  if (action === 'diff') {
    const a = Date.parse(input.start), b = Date.parse(input.end);
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('start and end must be parseable dates.');
    const ms = b - a;
    return { milliseconds: ms, seconds: ms / 1000, minutes: ms / 60000, hours: ms / 3600000, days: ms / 86400000 };
  }
  if (action === 'add') {
    const d = new Date(input.date);
    if (Number.isNaN(d.getTime())) throw new Error('date must be parseable.');
    const amount = Number(input.amount), unit = input.unit || 'days';
    const fields = { milliseconds: 1, seconds: 1000, minutes: 60000, hours: 3600000, days: 86400000, weeks: 604800000 };
    if (!(unit in fields) || input.amount === '' || input.amount === null || input.amount === undefined || typeof input.amount === 'boolean' || !Number.isFinite(amount)) {
      throw new Error('Supported units: milliseconds, seconds, minutes, hours, days, weeks; amount must be finite.');
    }
    return { input: input.date, result: new Date(d.getTime() + amount * fields[unit]).toISOString() };
  }
  if (action === 'timezone') {
    const d = new Date(input.date ?? Date.now());
    if (Number.isNaN(d.getTime())) throw new Error('date must be parseable.');
    const timeZone = input.timeZone || 'UTC';
    const parts = new Intl.DateTimeFormat(input.locale || 'en-GB', { timeZone, dateStyle: 'full', timeStyle: 'long' }).format(d);
    return { utc: d.toISOString(), timeZone, formatted: parts };
  }
  if (action === 'format') {
    const d = new Date(input.date);
    if (Number.isNaN(d.getTime())) throw new Error('date must be parseable.');
    const timeZone = input.timeZone || 'UTC';
    return { iso: d.toISOString(), formatted: new Intl.DateTimeFormat(input.locale || 'en-GB', { timeZone, dateStyle: input.dateStyle || 'medium', timeStyle: input.timeStyle || 'medium' }).format(d), timeZone };
  }
  if (action === 'parse') {
    const d = new Date(input.date ?? Date.now());
    if (Number.isNaN(d.getTime())) throw new Error('date must be parseable.');
    return { valid: true, iso: d.toISOString(), unixMilliseconds: d.getTime(), unixSeconds: Math.floor(d.getTime() / 1000), utcDate: d.toUTCString(), year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), dayOfWeek: d.getUTCDay() };
  }
  throw new Error('Date-time actions: parse, format, timezone, add, diff.');
}

const UNIT_GROUPS = {
  length: { m: 1, km: 1000, cm: .01, mm: .001, mi: 1609.344, ft: .3048, in: .0254, yd: .9144, nmi: 1852 },
  mass: { kg: 1, g: .001, mg: 1e-6, tonne: 1000, lb: .45359237, oz: .028349523125 },
  volume: { l: 1, ml: .001, m3: 1000, gal_us: 3.785411784, qt_us: .946352946, pt_us: .473176473, cup_us: .2365882365, fl_oz_us: .0295735295625 },
  area: { m2: 1, km2: 1e6, cm2: 1e-4, ha: 10000, acre: 4046.8564224, ft2: .09290304 },
  speed: { m_s: 1, km_h: 1 / 3.6, mph: .44704, kn: 0.5144444444 },
  time: { s: 1, ms: .001, min: 60, h: 3600, day: 86400, week: 604800 },
  pressure: { pa: 1, kpa: 1000, bar: 100000, atm: 101325, psi: 6894.757293 },
  energy: { j: 1, kj: 1000, cal: 4.184, kcal: 4184, wh: 3600, kwh: 3600000 },
  data: { byte: 1, kb: 1000, mb: 1e6, gb: 1e9, kib: 1024, mib: 1048576, gib: 1073741824 }
};
export function runUnitConversion(input = {}) {
  const from = String(input.from || '').trim().toLowerCase(), to = String(input.to || '').trim().toLowerCase();
  if (input.value === null || input.value === undefined || input.value === '' || typeof input.value === 'boolean') throw new Error('value must be provided.');
  const value = Number(input.value);
  if (!Number.isFinite(value)) throw new Error('value must be finite.');
  if (['c', 'f', 'k'].includes(from) && ['c', 'f', 'k'].includes(to)) {
    const c = from === 'c' ? value : from === 'f' ? (value - 32) * 5 / 9 : value - 273.15;
    const result = to === 'c' ? c : to === 'f' ? c * 9 / 5 + 32 : c + 273.15;
    return { value, from, to, result, category: 'temperature' };
  }
  const group = Object.entries(UNIT_GROUPS).find(([, units]) => Object.prototype.hasOwnProperty.call(units, from) && Object.prototype.hasOwnProperty.call(units, to));
  if (!group) throw new Error(`Unsupported or incompatible unit pair: ${from} → ${to}.`);
  const result = value * group[1][from] / group[1][to];
  return { value, from, to, result, category: group[0] };
}

export function runFinance(input = {}) {
  const action = input.action || 'compoundInterest';
  const num = (k, d) => {
    const raw = input[k] ?? d;
    if (raw === undefined || raw === null || raw === '' || typeof raw === 'boolean') throw new Error(`${k} must be finite.`);
    const v = Number(raw);
    if (!Number.isFinite(v)) throw new Error(`${k} must be finite.`);
    return v;
  };
  if (action === 'simpleInterest') { const p = num('principal'), r = num('annualRate') / 100, t = num('years'); const interest = p * r * t; return { principal: p, interest, total: p + interest }; }
  if (action === 'compoundInterest') {
    const p = num('principal'), r = num('annualRate') / 100, t = num('years'), n = boundedInt(input.compoundsPerYear, 1, 1, 365, 'compoundsPerYear');
    if (p < 0 || 1 + r / n <= 0) throw new Error('principal must be non-negative, compoundsPerYear must be 1–365, and each compounding period must remain positive.');
    const total = p * (1 + r / n) ** (n * t);
    if (!Number.isFinite(total)) throw new Error('Compound-interest result is outside the numeric range.');
    return { principal: p, interest: total - p, total, annualRate: r * 100, years: t, compoundsPerYear: n };
  }
  if (action === 'loanPayment' || action === 'amortization') {
    const p = num('principal'), annual = num('annualRate') / 100, months = boundedInt(input.months, 0, 1, 1200, 'months');
    if (p < 0 || 1 + annual / 12 <= 0) throw new Error('principal must be non-negative, months must be 1–1,200, and monthly rate must be greater than −100%.');
    const r = annual / 12, payment = r === 0 ? p / months : p * r / (1 - (1 + r) ** (-months));
    if (action === 'loanPayment') return { monthlyPayment: payment, totalPayment: payment * months, totalInterest: payment * months - p };
    let bal = p, schedule = [];
    for (let i = 1; i <= months; i++) {
      const interest = bal * r, principalPaid = Math.min(bal, payment - interest);
      bal = Math.max(0, bal - principalPaid);
      if (i <= 1200) schedule.push({ month: i, payment, principal: principalPaid, interest, balance: bal });
    }
    return { monthlyPayment: payment, totalPayment: schedule.reduce((s, x) => s + x.payment, 0), totalInterest: schedule.reduce((s, x) => s + x.interest, 0), schedule };
  }
  if (action === 'cagr') {
    const start = num('startValue'), end = num('endValue'), years = num('years');
    if (start <= 0 || end < 0 || years <= 0) throw new Error('startValue must be positive, endValue non-negative and years positive.');
    return { cagr: (end / start) ** (1 / years) - 1, percentage: ((end / start) ** (1 / years) - 1) * 100 };
  }
  if (action === 'npv') {
    const rate = num('discountRate') / 100, cash = input.cashFlows;
    if (rate <= -1) throw new Error('discountRate must be greater than -100%.');
    if (!Array.isArray(cash) || !cash.length || cash.length > 10000) throw new Error('cashFlows must be a non-empty array up to 10,000 values.');
    const flows = nums(cash);
    const value = flows.reduce((s, n, i) => s + n / (1 + rate) ** i, 0);
    return { npv: value, discountRate: rate * 100 };
  }
  if (action === 'irr') {
    const cash = input.cashFlows;
    if (!Array.isArray(cash) || cash.length < 2 || cash.length > 1000) throw new Error('cashFlows must contain 2–1,000 values.');
    const flows = nums(cash);
    const f = r => flows.reduce((s, n, i) => s + n / (1 + r) ** i, 0);
    let lo = -.9999, hi = 10, fl = f(lo), fh = f(hi);
    if (!Number.isFinite(fl) || !Number.isFinite(fh) || fl * fh > 0) throw new Error('Could not bracket an IRR root for these cash flows.');
    for (let i = 0; i < 200; i++) {
      const mid = (lo + hi) / 2, fm = f(mid);
      if (Math.abs(fm) < 1e-10) return { irr: mid, percentage: mid * 100, iterations: i + 1 };
      if (fl * fm <= 0) { hi = mid; fh = fm; } else { lo = mid; fl = fm; }
    }
    return { irr: (lo + hi) / 2, percentage: (lo + hi) * 50, converged: false };
  }
  if (action === 'ratio') {
    const assets = num('assets'), liabilities = num('liabilities'), revenue = num('revenue'), expenses = num('expenses'), equity = num('equity');
    return { currentRatio: liabilities === 0 ? null : assets / liabilities, profitMargin: revenue === 0 ? null : (revenue - expenses) / revenue, returnOnEquity: equity === 0 ? null : (revenue - expenses) / equity };
  }
  throw new Error('Finance actions: simpleInterest, compoundInterest, loanPayment, amortization, cagr, npv, irr, ratio.');
}

const rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;
export function runGeo(input = {}) {
  const action = input.action || 'distance';
  const R = 6371.0088;
  const point = p => {
    const rawLat = p?.lat, rawLon = p?.lon ?? p?.lng;
    if (rawLat === null || rawLat === undefined || rawLat === '' || typeof rawLat === 'boolean' || rawLon === null || rawLon === undefined || rawLon === '' || typeof rawLon === 'boolean') {
      throw new Error('Coordinates require latitude −90..90 and longitude −180..180.');
    }
    const lat = Number(rawLat), lon = Number(rawLon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('Coordinates require latitude −90..90 and longitude −180..180.');
    return { lat, lon };
  };
  if (action === 'polygonArea') {
    if (!Array.isArray(input.points) || input.points.length > 10000) throw new Error('points must be an array of 3–10,000 coordinates.');
    const pts = input.points.map(point);
    if (pts.length < 3) throw new Error('A polygon needs at least 3 points.');
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      area += rad(b.lon - a.lon) * (2 + Math.sin(rad(a.lat)) + Math.sin(rad(b.lat)));
    }
    area = area * R * R / 2;
    return { areaKm2: Math.abs(area), areaM2: Math.abs(area) * 1e6 };
  }
  if (action === 'destination') {
    const a = point(input.from);
    const bearing = rad(Number(input.bearingDegrees)), distance = Number(input.distanceKm);
    if (!Number.isFinite(bearing) || !Number.isFinite(distance) || distance < 0) throw new Error('bearingDegrees must be finite and distanceKm must be non-negative.');
    const ang = distance / R, lat1 = rad(a.lat), lon1 = rad(a.lon);
    const sinLat2 = Math.min(1, Math.max(-1, Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(bearing)));
    const lat2 = Math.asin(sinLat2);
    const lon2 = lon1 + Math.atan2(Math.sin(bearing) * Math.sin(ang) * Math.cos(lat1), Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2));
    return { destination: { lat: deg(lat2), lon: ((deg(lon2) + 540) % 360) - 180 } };
  }
  if (action === 'bearing' || action === 'distance') {
    const a = point(input.from), b = point(input.to);
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const hRaw = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    const h = Math.min(1, Math.max(0, hRaw));
    const d = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * R;
    if (action === 'bearing') {
      const y = Math.sin(dLon) * Math.cos(rad(b.lat)), x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLon);
      return { initialBearingDegrees: (deg(Math.atan2(y, x)) + 360) % 360, distanceKm: d };
    }
    return { distanceKm: d, distanceMeters: d * 1000, distanceMiles: d * 0.6213711922, method: 'haversine' };
  }
  throw new Error('Geospatial actions: distance, bearing, destination, polygonArea.');
}

export function runGraph(input = {}) {
  const action = input.action || (input.target !== undefined ? 'shortestPath' : 'bfs');
  const nodes = input.nodes || [], edges = input.edges || [];
  if (!Array.isArray(nodes) || !Array.isArray(edges) || nodes.length > 2000 || edges.length > 20000) throw new Error('Graph supports at most 2,000 nodes and 20,000 edges.');
  const adj = new Map();
  for (const n of nodes) adj.set(String(typeof n === 'object' && n !== null ? n.id : n), []);
  for (const e of edges) {
    const [a, b, w0] = Array.isArray(e) ? e : [e?.from, e?.to, e?.weight ?? 1], weight = Number(w0 ?? 1);
    if (a === undefined || b === undefined || !Number.isFinite(weight)) throw new Error('Every edge requires endpoints and a finite numeric weight.');
    const sa = String(a), sb = String(b);
    if (!adj.has(sa)) adj.set(sa, []);
    if (!adj.has(sb)) adj.set(sb, []);
    adj.get(sa).push({ to: sb, weight });
    if (input.directed !== true) adj.get(sb).push({ to: sa, weight });
  }
  const firstNode = nodes.length ? (typeof nodes[0] === 'object' && nodes[0] !== null ? nodes[0].id : nodes[0]) : [...adj.keys()][0];
  const start = input.start !== undefined && input.start !== null ? String(input.start) : (firstNode !== undefined ? String(firstNode) : '');

  if (action === 'bfs') {
    if (!adj.has(start)) throw new Error(`Unknown start node: ${start}`);
    const visited = new Set([start]), order = [], queue = [start];
    while (queue.length) {
      const u = queue.shift();
      order.push(u);
      for (const e of adj.get(u)) {
        if (!visited.has(e.to)) {
          visited.add(e.to);
          queue.push(e.to);
        }
      }
    }
    return { order, visitedCount: order.length };
  }
  if (action === 'dfs') {
    if (!adj.has(start)) throw new Error(`Unknown start node: ${start}`);
    const visited = new Set(), order = [], stack = [start];
    while (stack.length) {
      const u = stack.pop();
      if (visited.has(u)) continue;
      visited.add(u);
      order.push(u);
      const neighbors = adj.get(u).map(x => x.to).reverse();
      for (const v of neighbors) if (!visited.has(v)) stack.push(v);
    }
    return { order, visitedCount: order.length };
  }
  if (action === 'shortestPath') {
    const target = String(input.target);
    if (!adj.has(start) || !adj.has(target)) throw new Error('start and target must exist in graph.');
    const dist = new Map([...adj.keys()].map(k => [k, Infinity])), prev = new Map(), unvisited = new Set(adj.keys());
    dist.set(start, 0);
    while (unvisited.size) {
      let u = null, best = Infinity;
      for (const v of unvisited) if (dist.get(v) < best) { best = dist.get(v); u = v; }
      if (u === null) break;
      unvisited.delete(u);
      if (u === target) break;
      for (const e of adj.get(u)) {
        if (e.weight < 0) throw new Error('Dijkstra requires non-negative edge weights.');
        const nd = best + e.weight;
        if (nd < dist.get(e.to)) { dist.set(e.to, nd); prev.set(e.to, u); }
      }
    }
    if (!Number.isFinite(dist.get(target))) return { reachable: false, path: [], distance: null };
    const path = [];
    for (let v = target; v !== undefined; v = prev.get(v)) path.unshift(v);
    return { reachable: true, path, distance: dist.get(target) };
  }
  if (action === 'connectedComponents') {
    const undir = new Map([...adj.keys()].map(k => [k, new Set()]));
    for (const [u, es] of adj.entries()) for (const e of es) { undir.get(u).add(e.to); undir.get(e.to).add(u); }
    const visited = new Set(), components = [];
    for (const n of undir.keys()) if (!visited.has(n)) {
      const comp = [], q = [n];
      visited.add(n);
      while (q.length) {
        const u = q.shift();
        comp.push(u);
        for (const v of undir.get(u)) if (!visited.has(v)) { visited.add(v); q.push(v); }
      }
      components.push(comp);
    }
    return { components, count: components.length };
  }
  if (action === 'topologicalSort') {
    if (input.directed !== true) throw new Error('topologicalSort requires directed:true.');
    const indeg = new Map([...adj.keys()].map(k => [k, 0]));
    for (const es of adj.values()) for (const e of es) indeg.set(e.to, indeg.get(e.to) + 1);
    const q = [...indeg].filter(([, d]) => d === 0).map(([k]) => k), order = [];
    while (q.length) {
      const u = q.shift();
      order.push(u);
      for (const e of adj.get(u)) {
        indeg.set(e.to, indeg.get(e.to) - 1);
        if (indeg.get(e.to) === 0) q.push(e.to);
      }
    }
    if (order.length !== adj.size) throw new Error('Graph contains a directed cycle.');
    return { order };
  }
  throw new Error('Graph actions: bfs, dfs, shortestPath, connectedComponents, topologicalSort.');
}
