import { useEffect, useRef } from 'react';
import * as T from 'three';

/**
 * The 3D menu bar after a supplied prototype (political-kombat-hud.mjs,
 * 2026-12-27), rebuilt on the project's own three.js: extruded slanted
 * plates behind the real buttons, intro sweep, selection heat trail, and
 * the FIGHT shockwave with rings, flares and sparks. The buttons stay real
 * DOM buttons (mouse, touch, keyboard, gamepad, screen readers); this
 * canvas only paints behind/above them and never takes input. Without
 * WebGL2 there is none and the CSS bar underneath carries the menu.
 *
 * This file brings three.js with it: import it lazily, or the title has to
 * wait for the whole 3D library.
 */
export interface MenuHudFx { press(i: number): void; transfer(from: number, to: number): void; schedule(): void }

function texture(w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void): T.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d')!, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 2; return t;
}
function surface(hot: boolean): T.CanvasTexture {
  return texture(512, 160, (c, w, h) => {
    let seed = 5214;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const p = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = y / h, j = (y * w + x) * 4, grain = rnd() * 9 - 4.5, tw = Math.sin(x * .63 + y * .77) * Math.cos(y * .93 - x * .72) * 6;
      const cloud = (Math.sin(x * .03 + y * .046) + Math.cos(y * .053 - x * .021) + Math.sin(x * .013 + y * .084)) * 3;
      const edge = 6 * Math.exp(-v * 14) + 3 * Math.exp((v - 1) * 20);
      if (hot) { const r = 83 + 96 * (1 - v) ** 1.8 + cloud * 4 + tw + grain + edge * 4; p.data[j] = r; p.data[j + 1] = 7 + r * .09 + tw * .5; p.data[j + 2] = 4 + r * .048; }
      else { const grey = 11 + 12 * (1 - v) ** 2 + cloud * .38 + tw * .65 + grain + edge; p.data[j] = grey + 3; p.data[j + 1] = grey; p.data[j + 2] = grey + 2; }
      p.data[j + 3] = 255;
    }
    c.putImageData(p, 0, 0);
    if (hot) {
      c.globalCompositeOperation = 'screen';
      for (let n = 0; n < 53; n++) {
        let x = rnd() * w, y = rnd() * h; c.beginPath(); c.moveTo(x, y);
        const s = 2 + rnd() * 6; for (let i = 0; i < s; i++) { x += (rnd() - .16) * 27; y += (rnd() - .42) * 29; c.lineTo(x, y); }
        c.strokeStyle = `rgba(255,${Math.floor(18 + rnd() * 62)},11,${.05 + rnd() * .14})`; c.lineWidth = .7 + rnd() * 1.6; c.shadowBlur = 4; c.shadowColor = '#ed220e'; c.stroke();
      }
    }
  });
}
function halo(streak = false): T.CanvasTexture {
  return texture(streak ? 256 : 128, 64, (c, w, h) => {
    c.translate(w / 2, h / 2); c.scale(w / 2, h / 2);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, '#fff'); g.addColorStop(.30, streak ? '#fff9' : '#fff7'); g.addColorStop(1, '#fff0');
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
  });
}

interface Plate {
  g: T.Group; body: T.Mesh; overlay: T.Mesh; edge: T.Mesh; glow: T.Mesh; sweep: T.Mesh;
  activeMat: T.MeshBasicMaterial; bevel: T.MeshStandardMaterial; outline: T.MeshBasicMaterial;
  haloMat: T.MeshBasicMaterial; glintMat: T.MeshBasicMaterial;
  heat: number; lift: number; pressAt: number; x: number; y: number; w: number; h: number;
}

export function MenuHud({ navRef, sel, reduced, fxRef }: {
  navRef: React.RefObject<HTMLElement | null>;
  sel: number;
  reduced: boolean;
  fxRef: React.RefObject<MenuHudFx | null>;
}) {
  const state = useRef({ sel, reduced });
  state.current = { sel, reduced };

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const buttons = [...nav.querySelectorAll<HTMLButtonElement>('.menu-row')];
    if (!buttons.length) return;
    // a canvas of its own each time: one whose context has been given back can never be drawn on again
    const canvas = document.createElement('canvas');
    canvas.className = 'menu-hud-canvas'; canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    if (!gl) return; // CSS bar carries the menu
    nav.append(canvas);
    nav.classList.add('menu-hud-on');
    const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
    renderer.outputColorSpace = T.SRGBColorSpace; renderer.setClearColor(0, 0);
    const scene = new T.Scene(), camera = new T.OrthographicCamera(0, 1, 0, -1, 0.1, 400);
    camera.position.z = 160;
    scene.add(new T.HemisphereLight(0xfaf0e5, 0x4c2034, 1.55));
    const key = new T.DirectionalLight(0xffcc9e, 2.5); key.position.set(-1, 2, 3); scene.add(key);
    const shapes = new T.Group(); scene.add(shapes);
    const hot = new T.Color('#ff3e19'), gold = new T.Color('#554438'), pale = new T.Color('#ffd092');
    const darkMap = surface(false), hotMap = surface(true), rimMap = halo(), glintMap = halo(true);
    const plates: Plate[] = buttons.map(() => {
      const g = new T.Group();
      const faceMat = new T.MeshBasicMaterial({ map: darkMap });
      const activeMat = new T.MeshBasicMaterial({ map: hotMap, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const bevel = new T.MeshStandardMaterial({ color: '#3b2826', roughness: .48, metalness: .33 });
      const outline = new T.MeshBasicMaterial({ color: gold.clone() });
      const haloMat = new T.MeshBasicMaterial({ map: rimMap, color: '#ff421a', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
      const glintMat = new T.MeshBasicMaterial({ map: glintMap, color: '#ffaf60', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
      const body = new T.Mesh(undefined, [faceMat, bevel]), overlay = new T.Mesh(undefined, activeMat),
        edge = new T.Mesh(undefined, outline), glow = new T.Mesh(new T.PlaneGeometry(1, 1), haloMat),
        sweep = new T.Mesh(new T.PlaneGeometry(1, 1), glintMat);
      overlay.position.z = .045; edge.position.z = .14; sweep.position.z = .8; glow.position.z = -9;
      g.add(glow, body, overlay, edge, sweep); shapes.add(g);
      return { g, body, overlay, edge, glow, sweep, activeMat, bevel, outline, haloMat, glintMat, heat: 0, lift: 0, pressAt: -Infinity, x: 0, y: 0, w: 0, h: 0 };
    });
    const sparkGeo = new T.PlaneGeometry(1, 1);
    type Spark = { m: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; vx: number; vy: number; dx: number; dy: number; len: number; life: number };
    const sparks: Spark[] = Array.from({ length: 44 }, () => {
      const m = new T.Mesh(sparkGeo, new T.MeshBasicMaterial({ map: glintMap, color: '#ff8a3a', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
      m.visible = false; scene.add(m);
      return { m, vx: 0, vy: 0, dx: 0, dy: 0, len: 0, life: 0 };
    });
    const additive = (color: string, map: T.Texture | null) => new T.MeshBasicMaterial({ color, map, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
    const rings = Array.from({ length: 2 }, (_, n) => {
      const m = new T.Mesh(new T.RingGeometry(.93, 1, 64), additive(n ? '#ff431e' : '#ff9b54', null));
      m.position.z = 14; m.visible = false; scene.add(m); return m;
    });
    const flares = Array.from({ length: 5 }, (_, n) => {
      const m = new T.Mesh(sparkGeo, additive(n > 1 ? '#ff762e' : '#ffe4a6', n === 0 ? rimMap : glintMap));
      m.position.z = 15; m.visible = false; scene.add(m); return m;
    });
    const trail = Array.from({ length: 9 }, (_, n) => {
      const m = new T.Mesh(sparkGeo, additive(n === 0 ? '#ffd797' : '#ff3c18', n === 0 ? rimMap : glintMap));
      m.position.z = 11; m.visible = false; scene.add(m); return m;
    });
    const introSweep = new T.Mesh(sparkGeo, additive('#ff9d4e', glintMap));
    introSweep.position.z = 16; introSweep.visible = false; scene.add(introSweep);

    let W = 0, H = 0, queued = false, lost = false, disposed = false;
    const launch = performance.now(); let last = launch;
    let burst: { at: number; cx: number; cy: number } | null = null;
    let shift: { from: number; to: number; at: number } | null = null;

    const corners = (w: number, h: number, inset = 0): [number, number][] => {
      const x = w / 2 - inset, y = h / 2 - inset, s = y * .335;
      return [[-x - s, -y], [x - s, -y], [x + s, y], [-x + s, y]];
    };
    const path = <C extends T.Shape | T.Path>(pts: [number, number][], C: new () => C): C => {
      const s = new C(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s;
    };
    function layout() {
      const r = canvas.getBoundingClientRect(); W = r.width; H = r.height;
      if (W < 1 || H < 1) return;
      renderer.setPixelRatio(Math.min(1.6, devicePixelRatio || 1));
      renderer.setSize(W, H, false); camera.right = W; camera.bottom = -H; camera.updateProjectionMatrix();
      buttons.forEach((b, i) => {
        // offset* (layout box), not getBoundingClientRect: the buttons slide
        // in with a -26px transform, and a rect measured mid-animation would
        // park every plate 26px left of its label for good (0.7.5 phone menu)
        const p = plates[i];
        p.x = b.offsetLeft - canvas.offsetLeft + b.offsetWidth / 2;
        p.y = -(b.offsetTop - canvas.offsetTop + b.offsetHeight / 2);
        p.w = b.offsetWidth; p.h = b.offsetHeight;
        const s = path(corners(p.w - 2.4, p.h - 2.4), T.Shape);
        const e = path(corners(p.w - 2, p.h - 2), T.Shape); e.holes.push(path(corners(p.w - 2, p.h - 2, 1.4).reverse(), T.Path));
        const body = new T.ExtrudeGeometry(s, { depth: 4, bevelThickness: 1, bevelSize: 1, bevelSegments: 1, steps: 1 });
        body.translate(0, 0, -5);
        const overlay = new T.ShapeGeometry(s), edge = new T.ShapeGeometry(e);
        for (const geometry of [body, overlay]) {
          const v = geometry.attributes.position, uv = geometry.attributes.uv;
          for (let n = 0; n < v.count; n++) uv.setXY(n, v.getX(n) / p.w + .5, v.getY(n) / p.h + .5);
        }
        for (const [m, g] of [[p.body, body], [p.overlay, overlay], [p.edge, edge]] as const) { m.geometry.dispose(); m.geometry = g; }
        p.glow.scale.set(p.w + 40, p.h + 36, 1); p.sweep.scale.set(Math.min(p.w * .56, 98), 6.5, 1);
      });
      schedule();
    }
    function schedule() { if (!queued && !lost && !disposed) { queued = true; requestAnimationFrame(draw); } }
    function draw(now: number) {
      queued = false; if (lost || disposed || !W || !H) return;
      const minimal = state.current.reduced, active = state.current.sel;
      const dt = Math.max(0, Math.min(.06, (now - last) / 1000)); last = now;
      let running = false;
      plates.forEach((p, i) => {
        const target = i === active ? 1 : 0;
        const focused = buttons[i].matches(':hover') || buttons[i].matches(':focus-visible');
        const aim = focused ? 1 : 0;
        p.heat = minimal ? target : T.MathUtils.damp(p.heat, target, 14, dt);
        p.lift = minimal ? 0 : T.MathUtils.damp(p.lift, aim, 17, dt);
        const age = (now - p.pressAt) / 1000, t = T.MathUtils.clamp(age / .34, 0, 1);
        const hit = minimal ? 0 : Math.sin(t * Math.PI) * Math.exp(-1.4 * t) * (i === 0 ? 11 : 6);
        const enter = minimal ? 1 : T.MathUtils.clamp((now - launch - i * 62) / 560, 0, 1), off = (1 - enter) ** 3;
        const snap = minimal ? 0 : Math.sin(enter * Math.PI * 2) * (1 - enter) * 4;
        const kick = !minimal && burst ? Math.max(0, 1 - (now - burst.at) / 210) ** 2 * Math.sin((now - burst.at) * .11) * 4 : 0;
        running ||= Math.abs(p.heat - target) > .001 || (!minimal && (Math.abs(p.lift - aim) > .001 || enter < 1 || age < .47));
        const dx = -off * 24 + kick, dy = p.lift * 2.9 - hit * .58 - off * 19 + snap;
        p.g.position.set(p.x + dx, p.y + dy, -2 - hit);
        p.g.rotation.set(-p.lift * .19 - off * .53, 0, -off * .065);
        const name = buttons[i].querySelector<HTMLElement>('.name');
        if (name) {
          name.style.setProperty('--label-x', `${dx}px`);
          name.style.setProperty('--label-y', `${-dy}px`);
          name.style.setProperty('--label-scale', `${1 - hit * .013 - off * .12}`);
          name.style.setProperty('--label-alpha', `${Math.max(.2, 1 - off * .8)}`);
        }
        p.activeMat.opacity = p.heat * .98; p.overlay.visible = p.heat > .004;
        p.outline.color.copy(gold).lerp(hot, p.heat).lerp(pale, Math.min(.94, hit * .12 + p.lift * .31 + off * .3));
        p.bevel.color.set('#3b2826').lerp(hot, p.heat * .28);
        p.haloMat.opacity = .32 * p.heat; p.glow.visible = p.heat > .01;
        const ray = age / .46;
        p.sweep.visible = !minimal && ray >= 0 && ray < 1;
        if (p.sweep.visible) {
          p.sweep.position.set((ray - .5) * Math.max(0, p.w - p.sweep.scale.x + 10) + p.h * .15, p.h * .485, .8);
          p.glintMat.opacity = Math.sin(ray * Math.PI) * (i === 0 ? .96 : .7);
        }
      });
      const entrance = (now - launch - 130) / 1010;
      introSweep.visible = !minimal && entrance > 0 && entrance < 1;
      if (introSweep.visible) {
        const u = entrance * entrance * (3 - 2 * entrance);
        const p = plates[Math.min(plates.length - 1, Math.floor(u * plates.length))];
        introSweep.position.set(u * W, p.y + p.h * .5, 16);
        introSweep.scale.set(Math.min(200, W * .40), 8, 1);
        introSweep.material.opacity = Math.sin(entrance * Math.PI) * .9;
        running = true;
      }
      if (shift && !minimal) {
        const t = (now - shift.at) / 390, a = plates[shift.from], b = plates[shift.to];
        trail.forEach((m, n) => {
          const q = T.MathUtils.clamp(t * 1.50 - n * .055, 0, 1);
          const fade = Math.sin(Math.PI * T.MathUtils.clamp(t, 0, 1)) * (1 - n / 10);
          m.visible = t < 1 && fade > .004;
          if (m.visible) {
            const hgt = Math.sin(q * Math.PI) * 9;
            m.position.set(T.MathUtils.lerp(a.x, b.x, q), T.MathUtils.lerp(a.y + a.h * .47, b.y + b.h * .47, q) + hgt, 11);
            m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
            m.scale.set(n === 0 ? 33 : 21 - n, n === 0 ? 12 : 3.5, 1);
            m.material.opacity = fade * .92;
          }
        });
        if (t < 1) running = true; else shift = null;
      } else trail.forEach((m) => { m.visible = false; });
      if (burst && !minimal) {
        const age = (now - burst.at) * .001;
        rings.forEach((m, n) => {
          const t = (age - n * .10) / (n ? .53 : .64);
          m.visible = t >= 0 && t < 1;
          if (m.visible) {
            const s = 8 + Math.min(W * .23, 165) * (1 - Math.pow(1 - t, 2.5));
            m.scale.set(s, s * .26, 1); m.position.set(burst!.cx, burst!.cy, 14);
            m.material.opacity = (1 - t) ** 2 * (n ? .46 : .88);
          }
        });
        flares.forEach((m, n) => {
          const t = age / (n > 1 ? .36 : .29);
          m.visible = t < 1;
          if (m.visible) {
            const d = n > 1 ? (n - 3) * 23 : 0;
            m.position.set(burst!.cx + d, burst!.cy + (n > 1 ? 6 : 0), 15);
            m.rotation.z = n > 1 ? (n - 3) * .63 : (n === 1 ? Math.PI / 2 : 0);
            m.scale.set((n === 0 ? 110 : n === 1 ? 70 : 44) * (1 + t), n === 0 ? 42 : 5, 1);
            m.material.opacity = (1 - t) ** 3 * (n === 0 ? .88 : .71);
          }
        });
        sparks.forEach((s) => {
          s.m.visible = age >= 0 && age < s.life; if (!s.m.visible) return;
          const k = 1 - age / s.life, vy = s.vy - 255 * age;
          s.m.position.set(burst!.cx + s.dx + s.vx * age, burst!.cy + s.dy + s.vy * age - 127.5 * age * age, 12);
          s.m.rotation.z = Math.atan2(vy, s.vx);
          s.m.scale.set((5 + s.len) * (.35 + k), 1.8 + 4 * k, 1);
          s.m.material.opacity = k ** 1.55;
        });
        if (age < .88) running = true; else burst = null;
      } else { sparks.forEach((s) => { s.m.visible = false; }); [...rings, ...flares].forEach((m) => { m.visible = false; }); }
      renderer.render(scene, camera);
      if (running) schedule();
    }
    const fx: MenuHudFx = {
      press(i) {
        if (state.current.reduced) return;
        const p = plates[i]; if (!p) return;
        p.pressAt = performance.now();
        if (i === 0) {
          burst = { at: p.pressAt, cx: p.x, cy: p.y + p.h * .30 };
          sparks.forEach((s, n) => {
            const a = -.55 + n / 43 * 4.25 + (Math.random() - .5) * .25, speed = 44 + Math.random() * 234;
            Object.assign(s, { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dx: (Math.random() - .5) * p.w * .65, dy: Math.random() * 15, len: Math.random() * 22, life: .27 + Math.random() * .58 });
            s.m.material.color.set(n % 4 === 0 ? '#ffe6a4' : n % 3 === 0 ? '#ff5128' : '#ffa65e');
          });
        }
        schedule();
      },
      transfer(from, to) { if (!state.current.reduced && from !== to) { shift = { from, to, at: performance.now() }; schedule(); } },
      schedule,
    };
    fxRef.current = fx;
    const observer = new ResizeObserver(layout);
    // the columns are as wide as their labels, and those change when a font arrives late
    for (const e of [nav, canvas, ...buttons]) observer.observe(e);
    const onLost = (e: Event) => { e.preventDefault(); lost = true; nav.classList.remove('menu-hud-on'); };
    const onRestored = () => { lost = false; nav.classList.add('menu-hud-on'); layout(); };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    layout();
    const settle = setTimeout(layout, 900); // once the slide-in has finished
    return () => {
      disposed = true; fxRef.current = null;
      clearTimeout(settle);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      nav.classList.remove('menu-hud-on');
      scene.traverse((o) => {
        const mesh = o as T.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        mats.forEach((m) => m.dispose());
      });
      [darkMap, hotMap, rimMap, glintMap].forEach((t) => t.dispose());
      renderer.dispose();
      // browsers allow only a few contexts at a time, and every visit to the menu takes one
      renderer.forceContextLoss(); canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { fxRef.current?.schedule(); }, [sel, reduced, fxRef]);

  return null;
}
