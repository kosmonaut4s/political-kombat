/**
 * Turns one recorded cycle of walking or running into one that a figure can repeat.
 *
 * The skeletons that come with the recordings have legs that are a little too long for the height of their hips: whoever walks in them
 * has the knee of the leg that carries bent by 25 to 37 degrees, where a person has 10 to 20, and one foot stands up to four centimetres
 * higher than the other. Played as they are such walks look like somebody who creeps along on bent knees. What a recording says about the
 * trunk, the arms and the beat of a step is kept, and half of how a foot swings. How high the hips are follows from the knees of a healthy
 * gait, a foot that stands goes back exactly as fast as the body goes on, and one in the air hangs on its shin.
 */
const D = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t, near = (p) => p - Math.floor(p);
const wrap = (d) => near((d + 180) / 360) * 360 - 180, median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

/**
 * A healthy gait over one cycle that begins when the heel touches the ground, as laboratories measure it: [phase, degrees]. The foot is given
 * for the time it stands, from 0 to 1, toes up below 0, heel up above; the last toes leave the ground a little later than its ball.
 */
const WALK = { knee: [[0, 5], [0.06, 11], [0.14, 18], [0.25, 13], [0.38, 6.5], [0.47, 9], [0.55, 24], [0.62, 41], [0.73, 62], [0.86, 30], [0.95, 5], [1, 5]], foot: [[0, -21], [0.06, -12], [0.13, -2], [0.2, 0], [0.5, 0.5], [0.62, 3.5], [0.75, 10], [0.88, 21], [1, 37]] };
const RUN = { knee: [[0, 20], [0.07, 34], [0.14, 42], [0.22, 33], [0.3, 21], [0.36, 26], [0.6, 105], [0.8, 60], [0.95, 20], [1, 20]], foot: [[0, -9], [0.12, -2], [0.2, 0], [0.42, 2], [0.6, 14], [0.8, 31], [1, 47]] };

/** Smooth curve through a list of points; it repeats after 1 unless it is `open`. */
function curve(list, x, open = false) {
  const n = list.length - 1, u = open ? clamp(x, 0, 1) : near(x); let i = 0; while (i < n - 1 && list[i + 1][0] <= u) i++;
  const at = (k) => (open ? list[clamp(k, 0, n)] : k < 0 ? [list[n + k][0] - 1, list[n + k][1]] : k > n ? [list[k - n][0] + 1, list[k - n][1]] : list[k]), [x0, y0] = at(i - 1), [x1, y1] = at(i), [x2, y2] = at(i + 1), [x3, y3] = at(i + 2);
  const m1 = (y2 - y0) / (x2 - x0), m2 = (y3 - y1) / (x3 - x1), h = x2 - x1, t = (u - x1) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * h * m1 + (3 * t2 - 2 * t3) * y2 + (t3 - t2) * h * m2;
}
/** Smooths a row that repeats; `s` in shares of the cycle. */
function soft(row, s) {
  const N = row.length, sig = s * N, n = Math.ceil(sig * 3); if (sig < 0.2) return row;
  return row.map((_, i) => { let a = 0, w = 0; for (let k = -n; k <= n; k++) { const g = Math.exp(-((k / sig) ** 2) / 2); a += g * row[(i + k + N * 8) % N]; w += g; } return a / w; });
}

/**
 * The same legs in other shoes. A heel lifts the ankle and brings it closer to the ball of the foot: whoever stands on one is on tiptoe already and
 * gains next to nothing from rolling over the ball, so that the leg behind reaches less far.
 */
function shod(rt, [ankle, toe]) {
  const up = (v) => { const w = v.clone(); w.y += ankle - rt.ankle; return w; };
  return Object.assign(Object.create(rt), { ankle, toe, rest: Object.fromEntries(Object.entries(rt.rest).map(([k, v]) => [k, up(v)])) });
}

/**
 * @param poses one cycle in even steps, @param dist metres it covers, @param worn the Retarget they were made with
 * @param o { run, far: metres the cycle is to cover, speed: metres a second, the faster the more the knee gives way under the weight, duty: share
 *   of the cycle a foot stands, low: degrees a knee is bent beyond what is usual, even: 0..1 how much alike left and right become, toe: degrees the
 *   feet point outwards, wide: metres between a foot and the middle, lean: degrees the trunk leans forwards, arms: gain of their swing, n: samples,
 *   ahead: metres by which the feet land further in front, air: metres a runner rises between two steps, bob: share of the rise and fall,
 *   heels: height of the ankle and way from there to the ball of the foot in shoes with heels,
 *   for a run, and none of them does anything unless it is given: roll: how much further the foot rolls over its ball before it leaves, push: the
 *   knee of the leg that stands goes through all of its give and its push however short the stance is, reach: how fast a foot comes back as it lands
 *   (0.8 is usual, less throws it less far ahead), list: share of the tip of the pelvis to the side that stays there, sway: share of the way the
 *   neck goes to the side of the hips that is left, hands: metres every hand is held further in, lower and further ahead }
 */
export function tidy(poses, dist, worn, o) {
  const rt = o.heels ? shod(worn, o.heels) : worn, { P, V, Q } = rt, S = poses.length, N = o.n ?? 48, { isAngle } = rt, norm = o.run ? RUN : WALK;
  const roll = (pitch) => { const a = pitch * D, s = Math.sin(Math.abs(a)), c = 1 - Math.cos(a); return pitch >= 0 ? rt.toe * c + rt.ankle * s : -rt.ankle * s - 0.05 * c; }, TOES = 0.07;
  /** height of the ankle above the lowest point of a shoe that is tilted; toes that are close to the ground stay on it while the heel comes up */
  const tip = (pitch, y = 0) => { const a = pitch * D; return rt.ankle * Math.cos(a) + (pitch < 0 ? -0.05 * Math.sin(a) : rt.toe * Math.sin(a) + TOES * Math.sin(a * clamp((y - 0.02) / 0.03, 0, 1))); };
  const src = poses.map((p) => Float64Array.from(p)); for (let i = 1; i < S; i++) for (const c of isAngle) src[i][c] = src[i - 1][c] + wrap(src[i][c] - src[i - 1][c]);
  const value = (c, ph) => { // cubic through the samples, across the seam as well
    const x = near(ph) * S, i = Math.floor(x), u = x - i, a = isAngle.has(c), at = (k) => { const v = src[(k + S) % S][c]; return a ? src[i][c] + wrap(v - src[i][c]) : v; }, p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    return p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)));
  };
  const print = (z, ph) => value(z, ph) - roll(value(z + 1, ph));

  // --- when a foot comes to the ground and when it leaves it: while it stands it goes back as fast as the body goes on
  const M = 240, events = (z) => {
    const back = Array.from({ length: M }, (_, i) => (print(z, (i + 2) / M) - print(z, (i - 2) / M)) * (M / 4) < -0.55 * dist); let best = [0, 0];
    for (let a = 0; a < M; a++) { if (!back[a] || back[(a - 1 + M) % M]) continue; let l = 0; while (back[(a + l) % M] && l < M) l++; if (l > best[1]) best = [a, l]; }
    return { on: best[0] / M, duty: best[1] / M };
  };
  const L = events(P.lfZ), R = events(P.rfZ), later = near(R.on - L.on) - 0.5, stood = (L.duty + R.duty) / 2, duty = o.duty ?? (o.run ? 0.28 : clamp(stood, 0.56, 0.62) - 0.035);
  // both steps take the same time from now on, and every cycle begins with the left heel
  const time = (ph) => L.on + ph + later * Math.sin(Math.PI * ph) ** 2;
  // a foot that is to stand for a shorter or longer time than it did goes through the same movement faster or slower
  const pace = (v) => (v < duty ? (v / duty) * stood : stood + ((v - duty) / (1 - duty)) * (1 - stood));

  // --- the feet as they were recorded, each in its own time: ankles in the air, seen from the footprints between which they fly
  const FOOT = { l: [P.lfX, 1, 0], r: [P.rfX, -1, 0.5] }, own = [];
  for (const s of ['l', 'r']) {
    const [x, side, off] = FOOT[s], at = (c, u) => value(c, time(near(pace(u) + off))), flat = Array.from({ length: 24 }, (_, i) => duty * (0.2 + (0.4 * i) / 24)), mid = (f) => median(flat.map(f));
    const on = mid((v) => at(x + 2, v) - roll(at(x + 3, v)) + dist * pace(v)), foot = { x: side * mid((v) => at(x, v)), yaw: side * mid((v) => at(x + 4, v)), kn: mid((v) => at(x + 5, v)), on, end: on - dist * stood, z: [], side: [] };
    for (let i = 0; i < N; i++) { const v = i / N, t = clamp((v - duty) / (1 - duty), 0, 1); foot.z.push(at(x + 2, v)); foot.side.push((side * at(x, v) - foot.x) * Math.sin(Math.PI * t) ** 2); }
    own.push(foot);
  }
  const most = Math.max(...poses.map((p) => Math.max(...knees(rt, p))));
  const both = (k) => (own[0][k] + own[1][k]) / 2, pair = (k, i) => (own[0][k][i] + own[1][k][i]) / 2;
  // a longer or a shorter step than the recorded one: the feet land and leave further out, everything else stays
  const far = o.far ?? dist, front = (both('on') + both('end') + far * duty) / 2;
  const toe = o.toe ?? clamp(both('yaw'), 4, 9), wide = o.wide ?? clamp(both('x'), 0.055, 0.085), knee = clamp(both('kn'), -0.1, 0.25), up = clamp(far / 1.45, 0.75, 1.1);
  // on heels a foot comes down flatter
  const stance = (v) => { const a = curve(norm.foot, v / duty, true); return a * (o.run ? (a > 0 ? o.roll ?? 1 : 1) : a < 0 ? up * (o.heels ? 0.65 : 1) : mix(1, up, 0.6)); };
  const step = Array.from({ length: N }, (_, i) => { const v = i / N, stands = v < duty; return { v, t: (v - duty) / (1 - duty), stands, z: front - far * v, pitch: stands ? stance(v) : 0, x: wide + clamp(pair('side', i), -0.02, 0.05) }; });
  // the ankle in the air: it goes on from what it did on the ground and arrives as fast as the ground passes; in between half of it is as recorded
  { const ankle = (v) => front - far * (v > 0.9 ? v - 1 : v) + roll(stance(v > 0.9 ? 0 : v)), h = 0.01, a = ankle(duty), b = front + roll(stance(0)), va = ((a - ankle(duty - h)) / h) * (1 - duty), vb = -far * (1 - duty) * (o.reach ?? 0.8);
    const rec = (v) => { const x = v * N, i = Math.floor(x); return mix(pair('z', i % N), pair('z', (i + 1) % N), x - i); }, from = rec(duty), to = rec(0.9999);
    for (const [i, q] of step.entries()) { if (q.stands) continue; const { t } = q, t2 = t * t, t3 = t2 * t, own = (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * va + (3 * t2 - 2 * t3) * b + (t3 - t2) * vb; q.z = mix(own, a + ((pair('z', i) - from) * (b - a)) / (to - from), 0.5 * smooth(t / 0.2) * smooth((1 - t) / 0.25)); } }

  // --- everything above the hips: left and right become alike, half a cycle apart
  const even = o.even ?? 0.85, out = Array.from({ length: N }, () => new Float32Array(rt.size)), a = new Float32Array(rt.size), b = new Float32Array(rt.size), m = new Float32Array(rt.size);
  for (let i = 0; i < N; i++) {
    for (let c = 0; c < rt.size; c++) { a[c] = value(c, time(i / N)); b[c] = value(c, time(near(i / N + 0.5))); }
    rt.mirror(m, b); for (let c = 0; c < rt.size; c++) out[i][c] = a[c] + (isAngle.has(c) ? wrap(m[c] - a[c]) : m[c] - a[c]) * 0.5 * even;
  }
  for (let c = 0; c < P.lfX; c++) { const r = soft(out.map((p) => p[c]), 0.016); out.forEach((p, i) => { p[c] = r[i]; }); }
  // nobody walks askew: what is left of a turn to one side goes
  for (const c of [P.hipYaw, P.spYaw, P.hdYaw, P.hipR, P.spR, P.hdR, P.hipX]) { const v = mean(out.map((p) => p[c])); for (const p of out) p[c] -= v; }
  // the pelvis tips less to the side and the spine takes the rest, so that the shoulders stay as they were
  if (o.list !== undefined) for (const p of out) { const r = p[P.hipR]; p[P.hipR] = r * o.list; p[P.spR] += r * (1 - o.list); }
  // the neck stays over the hips: its sway to the side is `sway` times what the poses have, the roll of the spine pays for it
  if (o.sway !== undefined) for (const p of out) {
    const off = () => { rt.rig.apply(p); const l = rt.rig.joint('thigh_l'), r = rt.rig.joint('thigh_r'), n = rt.rig.joint('neck_01'); return n.x - (l.x + r.x) / 2; }, want = off() * o.sway;
    for (let n = 0; n < 8; n++) { const e = off() - want; p[P.spR] += 0.5; const d = (off() - want - e) / 0.5; p[P.spR] -= 0.5; if (Math.abs(d) < 1e-7) break; p[P.spR] -= e / d; }
  }
  const lean = mean(out.map((p) => p[P.hipP] + p[P.spP])), want = o.lean ?? (o.run ? lean : clamp(lean, 0.5, 4)); for (const p of out) { p[P.hipP] += (want - lean) * 0.35; p[P.spP] += (want - lean) * 0.65; }
  if (!o.run) { const tilt = mean(out.map((p) => p[P.hipP])), to = clamp(tilt, 0, 4); for (const p of out) { p[P.hipP] += to - tilt; p[P.spP] -= to - tilt; } }
  if (o.arms !== undefined) for (const h of [P.lhX, P.rhX]) for (const c of [0, 1, 2]) { const v = mean(out.map((p) => p[h + c])); for (const p of out) p[h + c] = v + (p[h + c] - v) * o.arms; }
  if (o.hands) for (const [h, side] of [[P.lhX, 1], [P.rhX, -1]]) for (const p of out) { p[h] -= side * o.hands[0]; p[h + 1] -= o.hands[1]; p[h + 2] += o.hands[2]; }

  // --- the hips are as high as the leg that carries them holds them
  const { thigh, calf } = rt.len, reach = (deg) => Math.sqrt(thigh * thigh + calf * calf + 2 * thigh * calf * Math.cos(deg * D)), bendOf = (d) => Math.acos(clamp((d * d - thigh * thigh - calf * calf) / (2 * thigh * calf), -1, 1)) / D;
  const load = o.run ? 1 : (clamp(3.5 + 8.5 * (o.speed ?? 1.4), 9, 23) - 5) / 13, usual = (v) => { const k = curve(norm.knee, o.push && v < duty ? (v * 0.3) / duty : v); return (v < 0.38 ? 5 + (k - 5) * load : k) + (o.low ?? 0) * (v < duty ? 1 : 1 - Math.sin((Math.PI * (v - duty)) / (1 - duty))); };
  const e = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)], t = new Q(), hips = out.map((p) => { const q = new Q().setFromAxisAngle(e[1], p[P.hipYaw] * D).multiply(t.setFromAxisAngle(e[0], p[P.hipP] * D)).multiply(t.setFromAxisAngle(e[2], p[P.hipR] * D)); return ['l', 'r'].map((s) => rt.rest[`thigh_${s}`].clone().sub(rt.rest.pelvis).applyQuaternion(q)); });
  let ahead = o.ahead ?? 0, height;
  /** place of a hip in sample `i` of the cycle, as long as the pelvis is at rest height, and what its foot does in that moment */
  const legAt = (i, k) => { const p = out[i], q = step[(i + (k ? N / 2 : 0)) % N], hip = hips[i][k]; return { q, x: (k ? -1 : 1) * q.x - p[P.hipX] - hip.x - rt.rest.pelvis.x, y: hip.y + rt.rest.pelvis.y, z: q.z + ahead + (q.stands ? roll(q.pitch) : 0) - p[P.hipZ] - hip.z - rt.rest.pelvis.z }; };
  const last0 = Math.ceil(duty * N) - 1;
  const hold = () => {
    const high = (i, k, deg) => { const { q, x, y, z } = legAt(i, k), r = reach(deg ?? usual(q.v)); return tip(q.pitch) - y + Math.sqrt(Math.max(0.04, r * r - x * x - z * z)); };
    const tall = out.map((_, i) => [0, 1].map((k) => { const v = (i / N + (k ? 0.5 : 0)) % 1; return { v, y: high(i, k) }; }));
    if (o.run) {
      // in the air a body follows a parabola from one foot to the other
      const lift = o.air ?? 0.02, end = last0 / N, from = tall[last0][0].y, to = tall[0][0].y; height = tall.map(([l, r]) => { const c = l.v < 0.5 ? l : r, u = (c.v - end) / (0.5 - end); return u < 0 ? c.y : mix(from, to, u) + lift * 4 * u * (1 - u); });
    } else {
      // with both feet on the ground the weight goes over from the one behind to the one in front; the one behind can bend more, the one in front cannot get longer
      height = tall.map(([l, r]) => { const [lead, trail] = l.v < 0.5 ? [l, r] : [r, l]; return trail.v > last0 / N ? lead.y : Math.min(lead.y, mix(trail.y, lead.y, smooth((lead.v + 0.02) / (duty - 0.5 + 0.02)))); });
    }
    height = soft(height, o.run ? 0.03 : 0.035);
    const level = mean(height); height = height.map((y) => level + (y - level) * (o.bob ?? 1));
    // no leg that stands gets longer than it is: where the smooth way of the hips is too high they come down
    const most = out.map((_, i) => Math.min(...[0, 1].map((k) => (legAt(i, k).q.stands ? high(i, k, 4.5) : 9)))), w = Math.ceil(0.03 * N);
    for (let n = 0; n < 6; n++) { const over = height.map((y, i) => Math.max(0, y - most[i])); if (Math.max(...over) < 3e-4) break; const wide = soft(over.map((_, i) => Math.max(...Array.from({ length: 2 * w + 1 }, (_, j) => over[(i + j - w + N) % N]))), 0.02); height = height.map((y, i) => y - wide[i]); }
    return tall[0][0].y - tall[0][1].y;
  };
  // when a heel lands both legs hold the hips equally high: that says how far in front it lands
  for (let n = 0; n < 12; n++) {
    const more = hold(); if (o.ahead !== undefined) break;
    if (!o.run) { ahead = clamp(ahead + more * 0.8, -0.06, 0.08); continue; }
    const s = legAt(last0, 0), r = reach(usual(last0 / N)), up = s.y + height[last0] - tip(s.q.pitch), back = Math.sqrt(Math.max(0.01, r * r - s.x * s.x - up * up)); ahead = clamp(ahead + (-back - s.z) * 0.6, -0.05, 0.08);
  }
  hold();

  // --- a foot in the air is as high as a healthy knee lifts it, and hangs on its shin
  const flex = o.run ? clamp(most, 96, 112) - 105 : clamp(most, 56, 70) - 62, feet = [0, 1].map((k) => {
    const knee0 = (i) => { const s = legAt(i, k); return bendOf(Math.hypot(s.x, s.y + height[i] - tip(s.q.pitch), s.z)); }, own = (i) => (i + (k ? N / 2 : 0)) % N, i0 = own(last0), i1 = own(0), off = knee0(i0) - curve(norm.knee, last0 / N), on = knee0(i1) - curve(norm.knee, 0);
    /** tilt of the shin, above 0 when the foot is behind the knee */
    const tilt = (x, y, z) => { const l = Math.hypot(x, y, z), d = Math.min(l, (thigh + calf) * 0.9985), n = new V(x / l, y / l, z / l), along = (thigh * thigh - calf * calf + d * d) / (2 * d), f = new V(0, 0, 1).addScaledVector(n, -n.z).normalize(); const shin = n.clone().multiplyScalar(d - along).addScaledVector(f, -Math.sqrt(Math.max(0, thigh * thigh - along * along))); return Math.atan2(-shin.z, -shin.y) / D; };
    const stood0 = (i) => { const s = legAt(i, k); return s.q.pitch - tilt(s.x, tip(s.q.pitch) - s.y - height[i], s.z); }, push = stood0(i0), land = stood0(i1);
    return out.map((_, i) => {
      const s = legAt(i, k), { q } = s, { t } = q; if (q.stands) return { x: q.x, y: 0, z: s.q.z + ahead + roll(q.pitch), pitch: q.pitch };
      const bend = curve(norm.knee, q.v) + flex * Math.sin(Math.PI * clamp(t / 0.85, 0, 1)) ** 2 + off * (1 - smooth(t / 0.3)) + on * smooth((t - 0.7) / 0.3), r = reach(Math.max(3, bend)), hip = s.y + height[i];
      let up = hip - Math.sqrt(Math.max(0.01, r * r - s.x * s.x - s.z * s.z)), pitch = 0, y = 0, shin = 0; const clear = 0.012 * smooth(t / 0.15) * smooth((1 - t) / 0.12) + 0.004;
      for (let n = 0; n < 6; n++) { shin = tilt(s.x, up - hip, s.z); pitch = shin + push * (1 - smooth(t / 0.4)) + land * smooth((t - 0.62) / 0.38) + (o.run ? 10 * Math.sin(Math.PI * t) ** 2 : 14 * Math.exp(-(((t - 0.17) / 0.12) ** 2)) * smooth(t / 0.12)); y = up - tip(pitch, clear); if (y < clear) { up += clear - y; y = clear; } }
      // the rig lets a foot that is up follow its shin by itself and measures its height as in a kick: this is what it has to be told
      let lo = 0, hi = 0.4, p = pitch; for (let n = 0; n < 20; n++) { y = (lo + hi) / 2; const free = clamp((y - 0.04) / 0.2, 0, 1); p = pitch - free * shin; const stand = tip(p, y), hang = rt.ankle + Math.max(0, Math.sin(p * D)) * rt.toe; if (y + stand + (hang - stand) * free > up) hi = y; else lo = y; }
      return { x: q.x, y, z: q.z + ahead, pitch: p };
    });
  });
  out.forEach((p, i) => { p[P.hipY] = height[i]; for (const [k, s] of ['l', 'r'].entries()) { const [x, side] = FOOT[s], f = feet[k][i]; p[x] = side * f.x; p[x + 1] = f.y; p[x + 2] = f.z; p[x + 3] = f.pitch; p[x + 4] = side * toe; p[x + 5] = knee; } });
  return { poses: out.map((p) => Array.from(p)), dist: far, duty, ahead, bob: Math.max(...height) - Math.min(...height), was: { left: L, right: R, lean } };
}

/** Bend of both knees, in degrees, when the rig of the converter shows a pose. */
export function knees(rt, p) {
  rt.rig.apply(p);
  return ['l', 'r'].map((s) => { const j = (n) => rt.rig.joint(`${n}_${s}`).clone(), k = j('calf'), a = j('thigh').sub(k), c = j('foot').sub(k); return 180 - a.angleTo(c) / D; });
}
