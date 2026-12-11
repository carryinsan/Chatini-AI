const FUNCTIONS = Object.assign(Object.create(null), {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sqrt: Math.sqrt, abs: Math.abs, log: Math.log, log10: Math.log10, exp: Math.exp,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
  min: Math.min, max: Math.max, pow: Math.pow
});

const UNARY_FUNCS = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'log', 'log10', 'exp', 'floor', 'ceil', 'round', 'sign']);

function tokenize(source) {
  const s = String(source ?? '').trim();
  if (!s || s.length > 2000) throw new Error('Expression must contain 1–2000 characters.');
  const out = [];
  let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    const rest = s.slice(i);
    const number = rest.match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
    if (number) { out.push({ type: 'number', value: Number(number[0]) }); i += number[0].length; continue; }
    const ident = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (ident) { out.push({ type: 'ident', value: ident[0] }); i += ident[0].length; continue; }
    if ('+-*/^(),'.includes(s[i])) { out.push({ type: s[i], value: s[i] }); i++; continue; }
    throw new Error(`Unsupported character in expression: ${s[i]}`);
  }
  out.push({ type: 'eof' });
  return out;
}

function parseExpression(source) {
  const tokens = tokenize(source);
  let p = 0;
  const peek = () => tokens[p];
  const take = () => tokens[p++];
  const primary = () => {
    const t = take();
    if (t.type === 'number') return { type: 'num', value: t.value };
    if (t.type === '+' || t.type === '-') return { type: 'unary', op: t.type, value: expression(3) };
    if (t.type === '(') { const n = expression(0); if (take().type !== ')') throw new Error('Missing closing parenthesis.'); return n; }
    if (t.type === 'ident') {
      const name = t.value.toLowerCase();
      if (peek().type === '(') {
        take(); const args = [];
        if (peek().type !== ')') {
          do { args.push(expression(0)); if (peek().type !== ',') break; take(); } while (true);
        }
        if (take().type !== ')') throw new Error(`Missing closing parenthesis after ${t.value}.`);
        if (!Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) throw new Error(`Unsupported function: ${t.value}`);
        if (UNARY_FUNCS.has(name) && args.length !== 1) throw new Error(`${name}() requires exactly 1 argument.`);
        if (name === 'pow' && args.length !== 2) throw new Error('pow() requires exactly 2 arguments.');
        if ((name === 'min' || name === 'max') && args.length < 1) throw new Error(`${name}() requires at least 1 argument.`);
        return { type: 'call', name, args };
      }
      if (name === 'pi') return { type: 'num', value: Math.PI };
      if (name === 'e') return { type: 'num', value: Math.E };
      return { type: 'var', name: t.value };
    }
    throw new Error(`Unexpected token: ${t.value ?? t.type}`);
  };
  const prec = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 };
  function expression(minPrec) {
    let left = primary();
    while (prec[peek().type] >= minPrec) {
      const op = take().type;
      const pr = prec[op];
      const right = expression(pr + (op === '^' ? 0 : 1));
      left = { type: 'bin', op, left, right };
    }
    return left;
  }
  const ast = expression(0);
  if (peek().type !== 'eof') throw new Error(`Unexpected token: ${peek().value ?? peek().type}`);
  return ast;
}

function evaluateAst(node, vars = {}) {
  switch (node.type) {
    case 'num': return node.value;
    case 'var': {
      const key = Object.keys(vars).find(k => k.toLowerCase() === node.name.toLowerCase());
      if (key === undefined || vars[key] === null || vars[key] === '' || typeof vars[key] === 'boolean' || !Number.isFinite(Number(vars[key]))) {
        throw new Error(`Missing numeric variable: ${node.name}`);
      }
      return Number(vars[key]);
    }
    case 'unary': return node.op === '-' ? -evaluateAst(node.value, vars) : evaluateAst(node.value, vars);
    case 'bin': {
      const a = evaluateAst(node.left, vars), b = evaluateAst(node.right, vars);
      if (node.op === '+') return a + b;
      if (node.op === '-') return a - b;
      if (node.op === '*') return a * b;
      if (node.op === '/') { if (b === 0) throw new Error('Division by zero.'); return a / b; }
      if (node.op === '^') return a ** b;
      break;
    }
    case 'call': {
      const fn = FUNCTIONS[node.name];
      if (typeof fn !== 'function') throw new Error(`Unsupported function: ${node.name}`);
      const args = node.args.map(a => evaluateAst(a, vars));
      if ((node.name === 'log' || node.name === 'log10') && args[0] <= 0) throw new Error(`${node.name} requires a positive argument.`);
      if (node.name === 'sqrt' && args[0] < 0) throw new Error('sqrt requires a non-negative argument.');
      if ((node.name === 'asin' || node.name === 'acos') && (args[0] < -1 || args[0] > 1)) throw new Error(`${node.name} requires an argument between -1 and 1.`);
      return fn(...args);
    }
  }
  throw new Error('Invalid expression node.');
}

function cleanZero(n) { return Object.is(n, -0) ? 0 : n; }

function fmt(n) {
  if (!Number.isFinite(n)) return String(n);
  n = cleanZero(n);
  return Number(n.toPrecision(12)).toString();
}
function printAst(n, parent = 0) {
  if (n.type === 'num') return fmt(n.value);
  if (n.type === 'var') return n.name;
  if (n.type === 'call') return `${n.name}(${n.args.map(x => printAst(x)).join(', ')})`;
  if (n.type === 'unary') return `${n.op}${printAst(n.value, 4)}`;
  const pr = ({ '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 })[n.op];
  let s = `${printAst(n.left, pr)} ${n.op} ${printAst(n.right, pr + (n.op === '^' ? -1 : 1))}`;
  return pr < parent ? `(${s})` : s;
}
function simplifyAst(n) {
  if (n.type === 'num' || n.type === 'var') return n;
  if (n.type === 'unary') {
    const v = simplifyAst(n.value);
    if (v.type === 'num') return { type: 'num', value: cleanZero(n.op === '-' ? -v.value : v.value) };
    if (n.op === '+') return v;
    if (v.type === 'unary' && v.op === '-') return v.value;
    return { ...n, value: v };
  }
  if (n.type === 'call') {
    const args = n.args.map(simplifyAst);
    if (args.every(a => a.type === 'num')) {
      try { const v = evaluateAst({ ...n, args }); if (Number.isFinite(v)) return { type: 'num', value: cleanZero(v) }; } catch { /* retain symbolic call */ }
    }
    return { ...n, args };
  }
  const l = simplifyAst(n.left), r = simplifyAst(n.right);
  if (l.type === 'num' && r.type === 'num') {
    try { const v = evaluateAst({ ...n, left: l, right: r }); if (Number.isFinite(v)) return { type: 'num', value: cleanZero(v) }; } catch { /* preserve undefined form */ }
  }
  if (n.op === '+' && r.type === 'num' && r.value === 0) return l;
  if (n.op === '+' && l.type === 'num' && l.value === 0) return r;
  if (n.op === '-' && r.type === 'num' && r.value === 0) return l;
  if (n.op === '*' && ((l.type === 'num' && l.value === 0) || (r.type === 'num' && r.value === 0))) return { type: 'num', value: 0 };
  if (n.op === '*' && l.type === 'num' && l.value === 1) return r;
  if (n.op === '*' && r.type === 'num' && r.value === 1) return l;
  if (n.op === '/' && r.type === 'num' && r.value === 1) return l;
  if (n.op === '^' && r.type === 'num' && r.value === 1) return l;
  if (n.op === '^' && r.type === 'num' && r.value === 0) return { type: 'num', value: 1 };
  if (n.op === '+' && printAst(l) === printAst(r)) return simplifyAst({ type: 'bin', op: '*', left: { type: 'num', value: 2 }, right: l });
  return { ...n, left: l, right: r };
}
function derivativeAst(n, variable) {
  if (n.type === 'num') return { type: 'num', value: 0 };
  if (n.type === 'var') return { type: 'num', value: n.name.toLowerCase() === variable.toLowerCase() ? 1 : 0 };
  if (n.type === 'unary') return { ...n, value: derivativeAst(n.value, variable) };
  if (n.type === 'bin') {
    const u = n.left, v = n.right, du = derivativeAst(u, variable), dv = derivativeAst(v, variable);
    if (n.op === '+') return { type: 'bin', op: '+', left: du, right: dv };
    if (n.op === '-') return { type: 'bin', op: '-', left: du, right: dv };
    if (n.op === '*') return { type: 'bin', op: '+', left: { type: 'bin', op: '*', left: du, right: v }, right: { type: 'bin', op: '*', left: u, right: dv } };
    if (n.op === '/') return { type: 'bin', op: '/', left: { type: 'bin', op: '-', left: { type: 'bin', op: '*', left: du, right: v }, right: { type: 'bin', op: '*', left: u, right: dv } }, right: { type: 'bin', op: '^', left: v, right: { type: 'num', value: 2 } } };
    if (n.op === '^' && v.type === 'num') return { type: 'bin', op: '*', left: { type: 'bin', op: '*', left: v, right: { type: 'bin', op: '^', left: u, right: { type: 'num', value: v.value - 1 } } }, right: du };
    throw new Error('Symbolic differentiation supports powers with constant exponents only.');
  }
  if (n.type === 'call' && n.args.length === 1) {
    const u = n.args[0], du = derivativeAst(u, variable);
    const one = { type: 'num', value: 1 };
    const mul = (a, b) => ({ type: 'bin', op: '*', left: a, right: b });
    if (n.name === 'sin') return mul({ type: 'call', name: 'cos', args: [u] }, du);
    if (n.name === 'cos') return mul({ type: 'unary', op: '-', value: mul({ type: 'call', name: 'sin', args: [u] }, du) }, one);
    if (n.name === 'tan') return { type: 'bin', op: '/', left: du, right: { type: 'bin', op: '^', left: { type: 'call', name: 'cos', args: [u] }, right: { type: 'num', value: 2 } } };
    if (n.name === 'exp') return mul({ type: 'call', name: 'exp', args: [u] }, du);
    if (n.name === 'log') return { type: 'bin', op: '/', left: du, right: u };
    if (n.name === 'sqrt') return { type: 'bin', op: '/', left: du, right: mul({ type: 'num', value: 2 }, { type: 'call', name: 'sqrt', args: [u] }) };
    if (n.name === 'abs') return { type: 'bin', op: '*', left: { type: 'bin', op: '/', left: u, right: { type: 'call', name: 'abs', args: [u] } }, right: du };
  }
  throw new Error('This expression contains a function whose symbolic derivative is not implemented.');
}
function polynomial(n, variable) {
  const trim = a => { while (a.length > 1 && Math.abs(a[a.length - 1]) < 1e-14) a.pop(); return a; };
  const add = (a, b, sign = 1) => trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] || 0) + sign * (b[i] || 0)));
  const mul = (a, b) => { const r = Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => r[i + j] += x * y)); return trim(r); };
  if (n.type === 'num') return [n.value];
  if (n.type === 'var') { if (n.name.toLowerCase() !== variable.toLowerCase()) throw new Error(`Equation has another variable: ${n.name}`); return [0, 1]; }
  if (n.type === 'unary') return polynomial(n.value, variable).map(x => n.op === '-' ? -x : x);
  if (n.type === 'bin') {
    const a = polynomial(n.left, variable), b = polynomial(n.right, variable);
    if (n.op === '+') return add(a, b);
    if (n.op === '-') return add(a, b, -1);
    if (n.op === '*') { const v = mul(a, b); if (v.length > 3) throw new Error('Only equations up to degree 2 are supported.'); return v; }
    if (n.op === '/' && b.length === 1) { if (b[0] === 0) throw new Error('Division by zero in equation.'); return a.map(x => x / b[0]); }
    if (n.op === '^' && n.right.type === 'num' && Number.isInteger(n.right.value) && n.right.value >= 0 && n.right.value <= 2) {
      let r = [1]; for (let i = 0; i < n.right.value; i++) r = mul(r, a); if (r.length > 3) throw new Error('Only equations up to degree 2 are supported.'); return r;
    }
  }
  throw new Error('Equation must be a polynomial of degree 0, 1 or 2.');
}

export function runMath(tool, input = {}) {
  if (tool === 'precision-calculator') {
    const ast = parseExpression(input.expression ?? input.expressionText);
    const raw = evaluateAst(ast, input.variables || {});
    if (!Number.isFinite(raw)) throw new Error('Calculation did not produce a finite number.');
    const digits = Number(input.significantDigits ?? 15);
    if (!Number.isInteger(digits) || digits < 1 || digits > 15) throw new Error('significantDigits must be an integer from 1 to 15 for IEEE-754 number output.');
    const result = cleanZero(Number(raw.toPrecision(digits)));
    return { expression: printAst(ast), result, precision: { model: 'IEEE-754 binary64', significantDigits: digits } };
  }
  if (tool === 'symbolic-mathematics') {
    const action = input.action || 'simplify';
    const ast = parseExpression(input.expression);
    if (action === 'differentiate' || action === 'derivative') {
      const variable = input.variable || 'x';
      const result = simplifyAst(derivativeAst(ast, variable));
      return { expression: printAst(ast), variable, derivative: printAst(result) };
    }
    if (action === 'evaluate') {
      const result = evaluateAst(ast, input.variables || {});
      if (!Number.isFinite(result)) throw new Error('Evaluation did not produce a finite number.');
      return { expression: printAst(ast), result: cleanZero(result) };
    }
    if (action === 'simplify') {
      const result = simplifyAst(ast);
      return { expression: printAst(ast), simplified: printAst(result) };
    }
    throw new Error('Symbolic actions: simplify, differentiate, evaluate.');
  }
  if (tool === 'equation-solver') {
    let equation = String(input.equation || input.expression || '').split('=');
    if (equation.length > 2) throw new Error('Provide one equation with a single equals sign.');
    const variable = input.variable || 'x';
    const left = parseExpression(equation[0]);
    const right = equation.length === 2 ? parseExpression(equation[1]) : { type: 'num', value: 0 };
    const coeff = polynomial(left, variable);
    const rhs = polynomial(right, variable);
    const c = [0, 1, 2].map(i => (coeff[i] || 0) - (rhs[i] || 0));
    const [c0, c1, c2] = c;
    if (Math.abs(c2) < 1e-12) {
      if (Math.abs(c1) < 1e-12) return { equation: input.equation || input.expression, status: Math.abs(c0) < 1e-12 ? 'identity' : 'no-solution', solutions: [] };
      return { equation: input.equation || input.expression, degree: 1, solutions: [cleanZero(-c0 / c1)] };
    }
    const d = c1 * c1 - 4 * c2 * c0;
    if (d < -1e-12) {
      const real = cleanZero(-c1 / (2 * c2));
      const imag = Math.abs(Math.sqrt(-d) / (2 * c2));
      return { equation: input.equation || input.expression, degree: 2, discriminant: d, solutions: [], complexSolutions: [{ real, imaginary: imag }, { real, imaginary: -imag }] };
    }
    const root = Math.sqrt(Math.max(0, d));
    const solutions = Math.abs(root) < 1e-12
      ? [cleanZero(-c1 / (2 * c2))]
      : [cleanZero((-c1 - root) / (2 * c2)), cleanZero((-c1 + root) / (2 * c2))].sort((a, b) => a - b);
    return { equation: input.equation || input.expression, degree: 2, discriminant: d, solutions };
  }
  if (tool === 'numerical-computation') {
    const action = input.action || 'evaluate';
    const expr = String(input.expression || 'x*x');
    const ast = parseExpression(expr), variable = input.variable || 'x';
    const f = x => evaluateAst(ast, { ...(input.variables || {}), [variable]: x });
    if (action === 'derivative') {
      const x = Number(input.x); const h = Number(input.step || 1e-5);
      if (!Number.isFinite(x) || !(h > 0)) throw new Error('x must be numeric and step must be positive.');
      const derivative = (f(x + h) - f(x - h)) / (2 * h);
      if (!Number.isFinite(derivative)) throw new Error('Derivative evaluation produced a non-finite result.');
      return { x, derivative, method: 'central-difference', step: h };
    }
    if (action === 'integrate') {
      const a = Number(input.a), b = Number(input.b), rawSteps = Number(input.steps ?? 1000);
      if (!Number.isInteger(rawSteps) || rawSteps < 2 || rawSteps > 100000) throw new Error('steps must be an integer from 2 to 100,000.');
      const n = rawSteps;
      if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) throw new Error('Provide distinct finite integration bounds a and b.');
      const even = n % 2 === 0 ? n : n + 1, h = (b - a) / even; let sum = f(a) + f(b);
      for (let i = 1; i < even; i++) sum += (i % 2 ? 4 : 2) * f(a + i * h);
      const result = sum * h / 3;
      if (!Number.isFinite(result)) throw new Error('Integration produced a non-finite result.');
      return { a, b, result, method: 'composite-simpson', steps: even };
    }
    if (action === 'root') {
      let lo = Number(input.a), hi = Number(input.b), tol = Number(input.tolerance ?? 1e-9), max = Number(input.maxIterations ?? 200);
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) throw new Error('a and b must be finite numbers.');
      if (!Number.isFinite(tol) || tol <= 0 || tol > 1 || !Number.isInteger(max) || max < 1 || max > 1000) throw new Error('tolerance must be in (0,1] and maxIterations must be an integer from 1 to 1,000.');
      let flo = f(lo), fhi = f(hi);
      if (Math.abs(flo) < tol) return { root: lo, residual: flo, iterations: 0, method: 'bisection' };
      if (Math.abs(fhi) < tol) return { root: hi, residual: fhi, iterations: 0, method: 'bisection' };
      if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) throw new Error('Root interval must have finite endpoint values with opposite signs.');
      let mid = lo;
      for (let i = 0; i < max; i++) {
        mid = (lo + hi) / 2; const fm = f(mid);
        if (Math.abs(fm) < tol || Math.abs(hi - lo) < tol) return { root: mid, residual: fm, iterations: i + 1, method: 'bisection' };
        if (flo * fm <= 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; }
      }
      return { root: mid, residual: f(mid), iterations: max, converged: false, method: 'bisection' };
    }
    if (action === 'evaluate') {
      const x = Number(input.x);
      if (!Number.isFinite(x)) throw new Error('x must be finite.');
      const result = f(x);
      if (!Number.isFinite(result)) throw new Error('Function evaluation did not produce a finite number.');
      return { x, result: cleanZero(result) };
    }
    throw new Error('Numerical actions: evaluate, derivative, integrate, root.');
  }
  if (tool === 'matrix-engine') {
    const action = input.action || 'transpose';
    const A = input.matrix || input.A, B = input.other || input.B;
    const shape = m => Array.isArray(m) && m.length > 0 && m.length <= 100 && Array.isArray(m[0]) && m[0].length > 0 && m[0].length <= 100 && m.every(r => Array.isArray(r) && r.length === m[0].length && r.every(Number.isFinite));
    if (!shape(A)) throw new Error('matrix/A must be a non-empty rectangular numeric matrix.');
    const rows = A.length, cols = A[0].length;
    const transpose = m => m[0].map((_, j) => m.map(r => r[j]));
    const determinant = m => { if (m.length !== m[0].length) throw new Error('Determinant requires a square matrix.'); const x = m.map(r => r.slice()); let det = 1; for (let i = 0; i < x.length; i++) { let p = i; for (let j = i + 1; j < x.length; j++) if (Math.abs(x[j][i]) > Math.abs(x[p][i])) p = j; if (Math.abs(x[p][i]) < 1e-12) return 0; if (p !== i) { [x[p], x[i]] = [x[i], x[p]]; det *= -1; } const v = x[i][i]; det *= v; for (let j = i + 1; j < x.length; j++) { const f = x[j][i] / v; for (let k = i + 1; k < x.length; k++) x[j][k] -= f * x[i][k]; } } return cleanZero(det); };
    if (action === 'transpose') return { result: transpose(A) };
    if (action === 'determinant') return { result: determinant(A) };
    if (action === 'inverse') { if (rows !== cols) throw new Error('Inverse requires a square matrix.'); const n = rows, x = A.map((r, i) => [...r, ...r.map((_, j) => i === j ? 1 : 0)]); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(x[j][i]) > Math.abs(x[p][i])) p = j; if (Math.abs(x[p][i]) < 1e-12) throw new Error('Matrix is singular.'); [x[p], x[i]] = [x[i], x[p]]; const d = x[i][i]; x[i] = x[i].map(v => v / d); for (let j = 0; j < n; j++) if (j !== i) { const f = x[j][i]; x[j] = x[j].map((v, k) => v - f * x[i][k]); } } return { result: x.map(r => r.slice(n).map(cleanZero)) }; }
    if (action === 'multiply') { if (!shape(B) || cols !== B.length) throw new Error('B dimensions must be compatible for multiplication.'); return { result: A.map(r => B[0].map((_, j) => cleanZero(r.reduce((s, v, k) => s + v * B[k][j], 0)))) }; }
    if (action === 'add' || action === 'subtract') { if (!shape(B) || rows !== B.length || cols !== B[0].length) throw new Error('A and B must have identical dimensions.'); return { result: A.map((r, i) => r.map((v, j) => cleanZero(action === 'add' ? v + B[i][j] : v - B[i][j]))) }; }
    if (action === 'solve') { const b = input.vector; if (rows !== cols || !Array.isArray(b) || b.length !== rows || !b.every(Number.isFinite)) throw new Error('Solve requires a square matrix and a matching numeric vector.'); const x = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < rows; i++) { let p = i; for (let j = i + 1; j < rows; j++) if (Math.abs(x[j][i]) > Math.abs(x[p][i])) p = j; if (Math.abs(x[p][i]) < 1e-12) throw new Error('Matrix is singular or underdetermined.'); [x[p], x[i]] = [x[i], x[p]]; for (let j = i + 1; j < rows; j++) { const f = x[j][i] / x[i][i]; for (let k = i; k <= rows; k++) x[j][k] -= f * x[i][k]; } } const out = Array(rows).fill(0); for (let i = rows - 1; i >= 0; i--) { out[i] = cleanZero((x[i][rows] - x[i].slice(i + 1, rows).reduce((s, v, k) => s + v * out[i + 1 + k], 0)) / x[i][i]); } return { result: out }; }
    throw new Error('Matrix actions: transpose, determinant, inverse, multiply, add, subtract, solve.');
  }
  throw new Error(`Unsupported mathematics tool: ${tool}`);
}

export { parseExpression, evaluateAst, printAst };
