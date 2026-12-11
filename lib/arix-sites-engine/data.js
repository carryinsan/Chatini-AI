import { parseExpression, evaluateAst } from './math.js';

const asRows = v => {
  if (!Array.isArray(v)) throw new Error('data/rows must be an array.');
  if (v.length > 10000) throw new Error('A maximum of 10,000 rows is supported per request.');
  return v.map(r => Array.isArray(r) ? Object.fromEntries(r.map((x, j) => [String(j), x])) : (r && typeof r === 'object' ? { ...r } : { value: r }));
};
const isMissing = v => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));
const isNumericValue = v => !isMissing(v) && v !== '' && typeof v !== 'boolean' && typeof v !== 'object' && Number.isFinite(Number(v));

export function parseCSV(text) {
  const s = String(text ?? '');
  if (s.length > 5_000_000) throw new Error('CSV input exceeds 5 MB.');
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (quoted) throw new Error('CSV contains an unterminated quoted field.');
  if (cell !== '' || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows.shift().map((h, i) => h || `column_${i + 1}`);
  return rows.filter(r => r.some(x => x !== '')).map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
}

export function stringifyCSV(rows) {
  const data = asRows(rows);
  const headers = [...new Set(data.flatMap(r => Object.keys(r)))];
  const q = v => { const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [headers.map(q).join(','), ...data.map(r => headers.map(h => q(r[h])).join(','))].join('\r\n');
}

function xmlEscape(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); }
function sanitizeXmlTag(name) {
  const cleaned = String(name || 'item').replace(/[^A-Za-z0-9_.-]/g, '_');
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `_${cleaned}`;
}
function xmlParse(xml) {
  const s = String(xml ?? '').trim();
  if (s.length > 5_000_000) throw new Error('XML input exceeds 5 MB.');
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw new Error('XML DTDs and entities are not accepted.');
  const tokens = s.match(/<\/?[A-Za-z_][\w:.-]*(?:\s+[^<>]*?)?\/?\s*>|[^<]+/g) || [];
  const root = { name: 'root', children: [], text: '' }, stack = [root];
  for (const token of tokens) {
    if (token.startsWith('<?') || token.startsWith('<!--')) continue;
    if (token.startsWith('</')) {
      if (stack.length === 1) throw new Error('Unexpected XML closing tag.');
      const name = token.match(/^<\/([^\s>]+)/)?.[1];
      if (stack.at(-1).name !== name) throw new Error(`Mismatched XML closing tag: ${name}`);
      stack.pop();
    } else if (token.startsWith('<')) {
      const m = token.match(/^<([A-Za-z_][\w:.-]*)/);
      if (!m) continue;
      const node = { name: m[1], children: [], text: '' };
      stack.at(-1).children.push(node);
      if (!/\/\s*>$/.test(token)) stack.push(node);
    } else stack.at(-1).text += token;
  }
  if (stack.length !== 1) throw new Error('XML contains unclosed elements.');
  const decode = t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
  const nodeValue = n => {
    const children = n.children.map(c => [c.name, nodeValue(c)]);
    if (!children.length) return decode(n.text);
    const out = {};
    for (const [k, v] of children) {
      if (k in out) out[k] = Array.isArray(out[k]) ? [...out[k], v] : [out[k], v];
      else out[k] = v;
    }
    const t = decode(n.text);
    if (t) out._text = t;
    return out;
  };
  if (root.children.length !== 1) throw new Error('XML must have exactly one root element.');
  const c = root.children[0];
  return { [c.name]: nodeValue(c) };
}
function xmlStringify(value, root = 'root') {
  const build = (rawName, v) => {
    const name = sanitizeXmlTag(rawName);
    if (Array.isArray(v)) return `<${name}>${v.map(x => build('item', x)).join('')}</${name}>`;
    if (v && typeof v === 'object') return `<${name}>${Object.entries(v).filter(([k]) => k !== '_text').map(([k, x]) => build(k, x)).join('')}${v._text ? xmlEscape(v._text) : ''}</${name}>`;
    return `<${name}>${xmlEscape(v ?? '')}</${name}>`;
  };
  if (!/^[A-Za-z_][\w:.-]*$/.test(root)) throw new Error('Invalid XML root name.');
  return `<?xml version="1.0" encoding="UTF-8"?>${build(root, value)}`;
}

function compare(a, b) {
  if (isMissing(a) && isMissing(b)) return 0;
  if (isMissing(a)) return -1;
  if (isMissing(b)) return 1;
  if (isNumericValue(a) && isNumericValue(b)) return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

function stripOuterParens(s) {
  let str = s.trim();
  while (str.startsWith('(') && str.endsWith(')')) {
    let depth = 0, q = false, wrapsEntire = true;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === "'") q = !q;
      if (!q) {
        if (str[i] === '(') depth++;
        else if (str[i] === ')') depth--;
        if (depth === 0 && i < str.length - 1) { wrapsEntire = false; break; }
      }
    }
    if (!wrapsEntire || depth !== 0) break;
    str = str.slice(1, -1).trim();
  }
  return str;
}

function parseWhere(cond, row) {
  const split = (s, op) => {
    let q = false, depth = 0;
    for (let i = 0; i <= s.length - op.length; i++) {
      if (s[i] === "'") q = !q;
      if (!q) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') depth--;
        if (depth === 0 && s.slice(i, i + op.length).toUpperCase() === op) return [s.slice(0, i).trim(), s.slice(i + op.length).trim()];
      }
    }
    return null;
  };
  cond = stripOuterParens(cond);
  for (const op of [' OR ', ' AND ']) {
    const p = split(cond, op);
    if (p) {
      const a = parseWhere(p[0], row), b = parseWhere(p[1], row);
      return op.trim() === 'OR' ? a || b : a && b;
    }
  }
  let m = cond.match(/^([\w.$]+)\s+IS\s+(NOT\s+)?NULL$/i);
  if (m) return m[2] ? !isMissing(row[m[1].split('.').pop()]) : isMissing(row[m[1].split('.').pop()]);
  m = cond.match(/^([\w.$]+)\s+(NOT\s+)?IN\s*\((.*)\)$/i);
  if (m) {
    const vals = m[3].split(',').map(parseSqlLiteral), has = vals.some(v => compare(row[m[1].split('.').pop()], v) === 0);
    return m[2] ? !has : has;
  }
  m = cond.match(/^([\w.$]+)\s+(NOT\s+)?LIKE\s+(.+)$/i);
  if (m) {
    const pattern = String(parseSqlLiteral(m[3])).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
    const ok = new RegExp(`^${pattern}$`, 'i').test(String(row[m[1].split('.').pop()] ?? ''));
    return m[2] ? !ok : ok;
  }
  m = cond.match(/^([\w.$]+)\s*(>=|<=|<>|!=|=|>|<)\s*(.+)$/);
  if (!m) throw new Error(`Unsupported WHERE condition: ${cond}`);
  const a = row[m[1].split('.').pop()], b = parseSqlLiteral(m[3]), c = compare(a, b);
  return ({ '=': c === 0, '!=': c !== 0, '<>': c !== 0, '>': c > 0, '<': c < 0, '>=': c >= 0, '<=': c <= 0 })[m[2]];
}

function parseSqlLiteral(v) {
  v = v.trim();
  if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
  if (/^".*"$/.test(v)) return v.slice(1, -1);
  if (/^NULL$/i.test(v)) return null;
  if (/^TRUE$/i.test(v)) return true;
  if (/^FALSE$/i.test(v)) return false;
  const n = Number(v);
  return Number.isFinite(n) ? n : v;
}

function colToNum(col) {
  let n = 0;
  for (const ch of col.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}
function numToCol(n) {
  let s = '';
  while (n > 0) { const rem = (n - 1) % 26; s = String.fromCharCode(65 + rem) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

export function runData(tool, input = {}) {
  const action = input.action || (tool === 'dataframe-engine' ? 'head' : 'run');
  if (tool === 'data-format-converter') {
    const from = (input.from || 'json').toLowerCase(), to = (input.to || 'csv').toLowerCase();
    let value = input.data;
    if (from === 'json') {
      if (typeof value === 'string') {
        try { value = JSON.parse(value); } catch { throw new Error('Input JSON string is not valid JSON.'); }
      }
    }
    else if (from === 'csv') { value = parseCSV(value); }
    else if (from === 'xml') { value = xmlParse(value); }
    else throw new Error('Supported source formats: json, csv, xml.');
    if (to === 'json') {
      const indent = Number(input.indent ?? 2);
      const safeIndent = Number.isInteger(indent) && indent >= 0 && indent <= 8 ? indent : 2;
      return { format: 'json', data: JSON.stringify(value, null, safeIndent) };
    }
    if (to === 'csv') return { format: 'csv', data: stringifyCSV(Array.isArray(value) ? value : [value]) };
    if (to === 'xml') return { format: 'xml', data: xmlStringify(value, input.rootName || 'root') };
    throw new Error('Supported target formats: json, csv, xml.');
  }
  if (tool === 'spreadsheet-calculation') {
    if (!input.cells || typeof input.cells !== 'object' || Array.isArray(input.cells)) throw new Error('cells must be an object mapping cell addresses to values or formulas.');
    const cells = {};
    for (const [k, v] of Object.entries(input.cells)) cells[String(k).trim().toUpperCase()] = v;
    const memo = {}, visiting = new Set();
    const get = ref => {
      ref = String(ref).trim().toUpperCase();
      if (ref in memo) return memo[ref];
      if (visiting.has(ref)) throw new Error(`Circular spreadsheet reference: ${ref}`);
      if (!(ref in cells)) return 0;
      visiting.add(ref);
      let v = cells[ref];
      if (typeof v === 'string' && v.startsWith('=')) {
        let f = v.slice(1).trim();
        f = f.replace(/\b(SUM|AVERAGE|AVG|COUNT|MIN|MAX)\(([A-Z]+\d+):([A-Z]+\d+)\)/gi, (_, fn, a, b) => {
          const colA = colToNum(a.match(/[A-Z]+/i)[0]), rowA = Number(a.match(/\d+/)[0]);
          const colB = colToNum(b.match(/[A-Z]+/i)[0]), rowB = Number(b.match(/\d+/)[0]);
          const cMin = Math.min(colA, colB), cMax = Math.max(colA, colB);
          const rMin = Math.min(rowA, rowB), rMax = Math.max(rowA, rowB);
          if ((cMax - cMin + 1) * (rMax - rMin + 1) > 1001) throw new Error('Range must contain at most 1,001 cells.');
          const vals = [];
          for (let c = cMin; c <= cMax; c++) {
            const colStr = numToCol(c);
            for (let r = rMin; r <= rMax; r++) vals.push(Number(get(`${colStr}${r}`)));
          }
          const nums = vals.filter(Number.isFinite);
          const n = fn.toUpperCase();
          return n === 'SUM' ? nums.reduce((x, y) => x + y, 0) : n === 'COUNT' ? nums.length : n === 'MIN' ? (nums.length ? Math.min(...nums) : 0) : n === 'MAX' ? (nums.length ? Math.max(...nums) : 0) : (nums.length ? nums.reduce((x, y) => x + y, 0) / nums.length : 0);
        });
        f = f.replace(/\b([A-Z]+\d+)\b/gi, (_, r) => String(Number(get(r)) || 0));
        v = evaluateAst(parseExpression(f));
      } else if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) v = Number(v);
      visiting.delete(ref);
      memo[ref] = v;
      return v;
    };
    const target = input.cell || input.formulaCell;
    if (target) return { cell: String(target).trim().toUpperCase(), value: get(target), computed: memo };
    const results = {};
    for (const k of Object.keys(cells)) results[k] = get(k);
    return { values: results };
  }
  if (tool === 'sql-query-engine') {
    const sql = String(input.query || '').trim().replace(/;$/, '');
    const m = sql.match(/^SELECT\s+([\s\S]+?)\s+FROM\s+([\w.]+)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+GROUP\s+BY\s+([\w.,\s]+?))?(?:\s+ORDER\s+BY\s+([\w.]+)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i);
    if (!m) throw new Error('Supported SQL: SELECT columns FROM table [WHERE ...] [GROUP BY ...] [ORDER BY column ASC|DESC] [LIMIT n].');
    let rows = asRows(input.data ?? input.tables?.[m[2]] ?? []);
    if (m[3]) rows = rows.filter(r => parseWhere(m[3], r));
    const cols = m[1].trim(), group = m[4]?.split(',').map(x => x.trim());
    const aggregate = /\b(COUNT|SUM|AVG|MIN|MAX)\s*\(/i;
    let result;
    if (group) {
      const groups = new Map();
      for (const r of rows) {
        const key = JSON.stringify(group.map(k => r[k]));
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
      }
      result = [...groups.values()].map(g => aggregateProjection(cols, g, group));
    } else if (aggregate.test(cols)) result = [aggregateProjection(cols, rows, [])];
    else if (cols === '*') result = rows;
    else {
      const fields = cols.split(',').map(x => x.trim());
      result = rows.map(r => Object.fromEntries(fields.map(f => {
        const alias = f.match(/^([\w.]+)\s+AS\s+(\w+)$/i);
        return alias ? [alias[2], r[alias[1].split('.').pop()]] : [f.split('.').pop(), r[f.split('.').pop()]];
      })));
    }
    if (m[5]) {
      const k = m[5].split('.').pop(), dir = (m[6] || 'ASC').toUpperCase();
      result.sort((a, b) => compare(a[k], b[k]) * (dir === 'DESC' ? -1 : 1));
    }
    if (m[7]) result = result.slice(0, Math.min(10000, Number(m[7])));
    return { rowCount: result.length, rows: result };
  }
  if (tool === 'dataframe-engine') {
    let rows = asRows(input.data ?? input.rows ?? []);
    if (action === 'head') return { rows: rows.slice(0, Math.min(100, Math.max(0, Number(input.n ?? 5) || 5))), rowCount: rows.length };
    if (action === 'select') { const cols = input.columns; if (!Array.isArray(cols)) throw new Error('columns must be an array.'); return { rows: rows.map(r => Object.fromEntries(cols.filter(c => c in r).map(c => [c, r[c]]))), rowCount: rows.length }; }
    if (action === 'filter') { rows = rows.filter(r => parseWhere(String(input.where || ''), r)); return { rows, rowCount: rows.length }; }
    if (action === 'sort') {
      const keys = input.by || input.keys;
      if (!Array.isArray(keys) || !keys.length) throw new Error('by must be a non-empty array.');
      rows.sort((a, b) => { for (const key of keys) { const k = typeof key === 'string' ? key : key.column; const dir = typeof key === 'string' ? 1 : (key.direction === 'desc' ? -1 : 1); const c = compare(a[k], b[k]) * dir; if (c) return c; } return 0; });
      return { rows, rowCount: rows.length };
    }
    if (action === 'groupBy') { return aggregateRows(rows, input.groupBy || input.by, input.aggregations || {}); }
    if (action === 'join') {
      const right = asRows(input.right || []), leftKey = input.leftKey, rightKey = input.rightKey;
      if (!leftKey || !rightKey) throw new Error('leftKey and rightKey are required.');
      const idx = new Map();
      for (const r of right) { const k = String(r[rightKey]); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(r); }
      const out = [];
      for (const l of rows) for (const r of (idx.get(String(l[leftKey])) || [])) out.push({ ...l, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k in l ? `${input.rightPrefix || 'right_'}${k}` : k, v])) });
      return { rows: out, rowCount: out.length };
    }
    throw new Error('DataFrame actions: head, select, filter, sort, groupBy, join.');
  }
  if (tool === 'data-cleaning-engine') {
    const rows = asRows(input.data ?? input.rows ?? []), opts = input.options || input; let removedDuplicates = 0, filled = 0, coerced = 0;
    const seen = new Set(), out = [];
    for (let r of rows) {
      for (const [k, v] of Object.entries(r)) {
        if (typeof v === 'string' && opts.trimStrings !== false) r[k] = v.trim();
        if (opts.emptyToNull !== false && r[k] === '') r[k] = null;
        if (isMissing(r[k]) && opts.fillMissing && k in opts.fillMissing) { r[k] = opts.fillMissing[k]; filled++; }
        if (Array.isArray(opts.coerceNumber) && opts.coerceNumber.includes(k) && isNumericValue(r[k])) { r[k] = Number(r[k]); coerced++; }
        if (Array.isArray(opts.lowercaseFields) && opts.lowercaseFields.includes(k) && typeof r[k] === 'string') r[k] = r[k].toLowerCase();
      }
      if (Array.isArray(opts.dedupeBy) && opts.dedupeBy.length) {
        const key = JSON.stringify(opts.dedupeBy.map(k => r[k]));
        if (seen.has(key)) { removedDuplicates++; continue; }
        seen.add(key);
      }
      out.push(r);
    }
    return { rows: out, rowCount: out.length, report: { inputRows: rows.length, outputRows: out.length, removedDuplicates, filledMissingValues: filled, coercedNumericValues: coerced } };
  }
  if (tool === 'data-validation-engine') {
    const rows = asRows(input.data ?? input.rows ?? []), schema = input.schema || {}, errors = [];
    rows.forEach((r, i) => {
      for (const [field, rule] of Object.entries(schema)) {
        if (!rule || typeof rule !== 'object') continue;
        const v = r[field], missing = isMissing(v) || v === '';
        if (rule.required && missing) errors.push({ row: i, field, rule: 'required', message: 'Required value is missing.' });
        if (missing) continue;
        const type = rule.type;
        if (type === 'number' && !isNumericValue(v)) errors.push({ row: i, field, rule: 'type', message: 'Expected a number.' });
        if (type === 'integer' && (!isNumericValue(v) || !Number.isInteger(Number(v)))) errors.push({ row: i, field, rule: 'type', message: 'Expected an integer.' });
        if (type === 'string' && typeof v !== 'string') errors.push({ row: i, field, rule: 'type', message: 'Expected a string.' });
        if (type === 'boolean' && typeof v !== 'boolean') errors.push({ row: i, field, rule: 'type', message: 'Expected a boolean.' });
        if (type === 'date' && (typeof v !== 'string' && typeof v !== 'number' || Number.isNaN(Date.parse(v)))) errors.push({ row: i, field, rule: 'type', message: 'Expected a parseable date.' });
        if (isNumericValue(v)) {
          if (rule.min !== undefined && Number(v) < rule.min) errors.push({ row: i, field, rule: 'min', message: `Must be at least ${rule.min}.` });
          if (rule.max !== undefined && Number(v) > rule.max) errors.push({ row: i, field, rule: 'max', message: `Must be at most ${rule.max}.` });
        }
        if (rule.enum && !rule.enum.includes(v)) errors.push({ row: i, field, rule: 'enum', message: 'Value is not in the allowed set.' });
        if (rule.pattern && typeof v === 'string') {
          const pattern = String(rule.pattern);
          if (pattern.length > 120 || /[()|\\]/.test(pattern) || (pattern.match(/[+*?]|\{[^}]*\}/g) || []).length > 1 || v.length > 10000) {
            throw new Error(`Unsafe or unsupported validation pattern for ${field}. Use a simple character-class pattern with at most one quantifier.`);
          }
          if (!(new RegExp(pattern).test(v))) errors.push({ row: i, field, rule: 'pattern', message: 'Value does not match the required pattern.' });
        }
      }
    });
    return { valid: errors.length === 0, rowCount: rows.length, errorCount: errors.length, errors: errors.slice(0, 1000) };
  }
  if (tool === 'data-sorting-engine') {
    const rows = asRows(input.data ?? input.rows ?? []);
    if (!rows.length) return { rows: [], rowCount: 0 };
    const keys = input.by || input.keys || [input.column || Object.keys(rows[0] || {})[0]];
    if (!Array.isArray(keys) || !keys.length || !keys[0]) throw new Error('At least one sort key is required.');
    rows.sort((a, b) => {
      for (const k0 of keys) {
        const k = typeof k0 === 'string' ? k0 : k0.column, dir = typeof k0 === 'string' ? 1 : (k0.direction === 'desc' ? -1 : 1);
        const d = compare(a[k], b[k]) * dir;
        if (d) return d;
      }
      return 0;
    });
    return { rows, rowCount: rows.length };
  }
  if (tool === 'data-profiling-engine') {
    const rows = asRows(input.data ?? input.rows ?? []), columns = [...new Set(rows.flatMap(r => Object.keys(r)))], totalCells = rows.length * columns.length;
    let presentCells = 0;
    const profiles = columns.map(field => {
      const values = rows.map(r => r[field]), present = values.filter(v => !isMissing(v) && v !== ''), missing = values.length - present.length;
      presentCells += present.length;
      const unique = new Set(present.map(v => typeof v === 'object' ? JSON.stringify(v) : `${typeof v}:${String(v)}`));
      const bools = present.length > 0 && present.every(v => typeof v === 'boolean' || v === 'true' || v === 'false');
      const isNumeric = present.length > 0 && present.every(isNumericValue);
      const numeric = isNumeric ? present.map(Number) : [];
      const isDate = present.length > 0 && present.every(v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) && Number.isFinite(Date.parse(v)));
      const inferredType = present.length === 0 ? 'empty' : bools ? 'boolean' : isNumeric ? 'number' : isDate ? 'date' : present.every(v => typeof v === 'string') ? 'string' : 'mixed';
      const p = {
        field, inferredType, rowCount: rows.length, presentCount: present.length, missingCount: missing,
        completenessPercent: rows.length ? Number((present.length / rows.length * 100).toFixed(2)) : 0,
        uniqueCount: unique.size, uniquenessPercent: present.length ? Number((unique.size / present.length * 100).toFixed(2)) : 0
      };
      if (isNumeric) {
        const sorted = numeric.slice().sort((a, b) => a - b), avg = numeric.reduce((a, b) => a + b, 0) / numeric.length;
        const q = x => { const k = (sorted.length - 1) * x, l = Math.floor(k), h = Math.ceil(k); return sorted[l] + (sorted[h] - sorted[l]) * (k - l); };
        const q1 = q(.25), q3 = q(.75), iqr = q3 - q1, lo = q1 - 1.5 * iqr, hi = q3 + 1.5 * iqr;
        p.numeric = { min: sorted[0], max: sorted.at(-1), mean: avg, median: q(.5), standardDeviation: Math.sqrt(numeric.reduce((s, v) => s + (v - avg) ** 2, 0) / numeric.length) };
        p.outliers = { method: '1.5×IQR', lowerFence: lo, upperFence: hi, count: numeric.filter(v => v < lo || v > hi).length };
      } else if (present.length > 0 && present.every(v => typeof v === 'string')) {
        const lens = present.map(v => v.length);
        p.stringLength = { min: Math.min(...lens), max: Math.max(...lens), average: Number((lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(2)) };
      }
      if (input.includeTopValues) {
        const counts = new Map();
        for (const v of present) { const k = String(v); counts.set(k, (counts.get(k) || 0) + 1); }
        p.topValues = [...counts].sort((a, b) => b[1] - a[1]).slice(0, Math.min(20, Math.max(1, Number(input.topValueLimit || 5) || 5))).map(([value, count]) => ({ value, count }));
      }
      return p;
    });
    const rowKeys = new Set(), duplicateRows = rows.filter(r => { const k = JSON.stringify(Object.keys(r).sort().map(key => [key, r[key]])); if (rowKeys.has(k)) return true; rowKeys.add(k); return false; }).length;
    return { rowCount: rows.length, columnCount: columns.length, duplicateRowCount: duplicateRows, overallCompletenessPercent: totalCells ? Number((presentCells / totalCells * 100).toFixed(2)) : 100, columns: profiles, privacy: { rawSamplesIncluded: !!input.includeTopValues } };
  }
  if (tool === 'data-aggregation-engine') return aggregateRows(asRows(input.data ?? input.rows ?? []), input.groupBy || [], input.aggregations || {});
  if (tool === 'etl-engine') {
    let data = input.data; const steps = input.steps;
    if (!Array.isArray(steps) || steps.length > 20) throw new Error('steps must be an array of at most 20 transforms.');
    const log = [];
    for (const [i, step] of steps.entries()) {
      if (!step || typeof step.tool !== 'string' || step.tool === 'etl-engine') throw new Error(`Invalid or nested ETL step at index ${i}.`);
      const result = runData(step.tool, { ...(step.input || {}), data: step.input?.data ?? data });
      const reportOnly = ['data-validation-engine', 'data-profiling-engine'].includes(step.tool);
      if (!reportOnly) data = result.rows ?? result.groups ?? result.data ?? result.values ?? result;
      log.push({ step: i + 1, tool: step.tool, outputRows: Array.isArray(data) ? data.length : undefined, ...(reportOnly ? { report: result } : {}) });
    }
    return { data, steps: log };
  }
  throw new Error(`Unsupported data tool: ${tool}`);
}

function aggregateProjection(spec, rows, groupFields) {
  const out = {};
  for (const g of groupFields) out[g] = rows[0]?.[g];
  const parts = spec.split(',').map(s => s.trim());
  for (const p of parts) {
    const m = p.match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\(\s*(\*|[\w.]+)\s*\)(?:\s+AS\s+(\w+))?$/i);
    if (!m) { if (p === '*') return rows[0] || {}; continue; }
    const fn = m[1].toUpperCase(), field = m[2].split('.').pop(), alias = m[3] || `${fn.toLowerCase()}_${field === '*' ? 'all' : field}`;
    const vals = field === '*' ? rows.map(() => 1) : rows.map(r => r[field]).filter(isNumericValue).map(Number);
    let v = 0;
    if (fn === 'COUNT') v = field === '*' ? rows.length : rows.filter(r => !isMissing(r[field])).length;
    else if (fn === 'SUM') v = vals.reduce((a, b) => a + b, 0);
    else if (fn === 'AVG') v = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    else if (fn === 'MIN') v = vals.length ? Math.min(...vals) : null;
    else if (fn === 'MAX') v = vals.length ? Math.max(...vals) : null;
    out[alias] = v;
  }
  return out;
}

function aggregateRows(rows, groupBy, aggregations) {
  const groups = Array.isArray(groupBy) ? groupBy : (groupBy ? [groupBy] : []);
  const map = new Map();
  for (const r of rows) {
    const key = JSON.stringify(groups.map(k => r[k]));
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }
  const result = [...map.values()].map(g => {
    const out = {};
    for (const k of groups) out[k] = g[0]?.[k];
    for (const [field, fn0] of Object.entries(aggregations)) {
      const fn = typeof fn0 === 'string' ? fn0 : fn0.fn, src = typeof fn0 === 'string' ? field : (fn0.field || field);
      const vals = g.map(r => r[src]).filter(v => !isMissing(v)), nums = vals.filter(isNumericValue).map(Number);
      switch (fn) {
        case 'count': out[field] = vals.length; break;
        case 'sum': out[field] = nums.reduce((a, b) => a + b, 0); break;
        case 'avg': case 'mean': out[field] = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null; break;
        case 'min': out[field] = nums.length ? Math.min(...nums) : null; break;
        case 'max': out[field] = nums.length ? Math.max(...nums) : null; break;
        case 'first': out[field] = vals[0] ?? null; break;
        case 'last': out[field] = vals.at(-1) ?? null; break;
        default: throw new Error(`Unsupported aggregate: ${fn}`);
      }
    }
    return out;
  });
  return { groups: result, rowCount: result.length };
}
