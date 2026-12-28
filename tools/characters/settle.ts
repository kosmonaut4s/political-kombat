/**
 * Fulfils many wishes at a time as well as possible: finds numbers near `x0` for which the squares of what `f` returns add up to the least (Levenberg and
 * Marquardt). `f` returns always the same list, anew or in place. Every number is best measured so that a change by 1 is a big one.
 */
export function settle(f: (x: number[]) => ArrayLike<number>, x0: readonly number[], turns: number): { x: number[]; f: number } {
  const n = x0.length, H = 0.03, A = Array.from({ length: n }, () => new Float64Array(n)), b = new Float64Array(n), sum = (r: ArrayLike<number>) => { let s = 0; for (let i = 0; i < r.length; i++) s += r[i] * r[i]; return s; };
  let x = [...x0], r = Float64Array.from(f(x)), best = sum(r), damp = 0.03, idle = 0;
  for (let turn = 0; turn < turns && idle < 2; turn++) {
    const J = x.map((_, i) => { const y = [...x]; y[i] += H; const q = f(y), d = new Float64Array(r.length); for (let k = 0; k < d.length; k++) d[k] = (q[k] - r[k]) / H; return d; });
    for (let i = 0; i < n; i++) { for (let j = 0; j <= i; j++) { let s = 0; for (let k = 0; k < r.length; k++) s += J[i][k] * J[j][k]; A[i][j] = A[j][i] = s; } let s = 0; for (let k = 0; k < r.length; k++) s += J[i][k] * r[k]; b[i] = -s; }
    const before = best;
    for (let tries = 0; tries < 6; tries++) {
      const step = solve(A, b, damp), l = Math.max(1, ...step.map((v) => Math.abs(v) / 0.7)), y = x.map((v, i) => v + step[i] / l), q = Float64Array.from(f(y)), s = sum(q);
      if (s < best) { x = y; r = q; best = s; damp = Math.max(1e-4, damp * 0.35); break; }
      damp *= 5;
    }
    idle = before - best < before * 0.002 ? idle + 1 : 0;
  }
  return { x, f: best };
}

/** Solves (A + damp * diagonal) x = b (Cholesky). */
function solve(A: readonly Float64Array[], b: Float64Array, damp: number): number[] {
  const n = b.length, L = A.map((r) => r.slice()), x = [...b]; let most = 0;
  for (let i = 0; i < n; i++) most = Math.max(most, A[i][i]);
  for (let i = 0; i < n; i++) L[i][i] += damp * (A[i][i] + most * 1e-4) + 1e-9;
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = L[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(1e-12, s)) : s / L[j][j]; }
  for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) x[i] -= L[i][k] * x[k]; x[i] /= L[i][i]; }
  for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) x[i] -= L[k][i] * x[k]; x[i] /= L[i][i]; }
  return x;
}
