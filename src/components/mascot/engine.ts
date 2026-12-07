/**
 * Three.js renderer for the Sambhaal mascot. Loaded lazily by <Mascot />, never on the server.
 * One small transparent canvas per mascot; the loop sleeps when off screen, hidden, or settled.
 */
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CHARACTERS, type MascotCharacter, type MascotState, type PathCmd } from "./shapes";

export type MascotController = {
  setState: (state: MascotState) => void;
  poke: () => void;
  hover: (on: boolean) => void;
  resize: () => void;
  destroy: () => void;
};

/** Critically-damped-ish spring for smooth, elastic motion. */
class Spring {
  v = 0;
  constructor(
    public x: number,
    public target = x,
    private k = 170,
    private d = 14,
  ) {}
  step(dt: number) {
    const a = -this.k * (this.x - this.target) - this.d * this.v;
    this.v += a * dt;
    this.x += this.v * dt;
    return this.x;
  }
  get settled() {
    return Math.abs(this.v) < 1e-3 && Math.abs(this.x - this.target) < 1e-3;
  }
}

function shapeFrom(cmds: PathCmd[]) {
  const s = new THREE.Shape();
  for (const c of cmds) {
    if (c.t === "M") s.moveTo(c.x, c.y);
    else if (c.t === "L") s.lineTo(c.x, c.y);
    else s.quadraticCurveTo(c.cx, c.cy, c.x, c.y);
  }
  return s;
}

/** Flattens the outline into a polar lookup: distance from the centre to the edge for each angle. */
function polarOutline(cmds: PathCmd[], steps = 720) {
  const pts = shapeFrom(cmds).getSpacedPoints(400);
  const table = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let best = 0;
    for (let j = 0; j < pts.length - 1; j++) {
      const p = pts[j];
      const q = pts[j + 1];
      const ex = q.x - p.x;
      const ey = q.y - p.y;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = (p.x * ey - p.y * ex) / den;
      const u = (p.x * dy - p.y * dx) / den;
      if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t);
    }
    table[i] = best;
  }
  return (angle: number) => {
    const f = (((angle / (Math.PI * 2)) % 1) + 1) % 1;
    const x = f * steps;
    const i = Math.floor(x) % steps;
    const k = x - Math.floor(x);
    return table[i] * (1 - k) + table[(i + 1) % steps] * k;
  };
}

/**
 * Puffy, clay-like body: a dense sphere reshaped so its silhouette is the outline and its
 * profile is a soft superellipse (full, pillowy front; rounded edges).
 */
function bodyGeometry(cmds: PathCmd[]) {
  const radius = polarOutline(cmds);
  const base = new THREE.IcosahedronGeometry(1, 24);
  base.deleteAttribute("normal");
  base.deleteAttribute("uv");
  const g = mergeVertices(base, 1e-5);
  base.dispose();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const n = 2.6; // profile exponent: 2 = ellipsoid, higher = fuller
  const depth = 0.62;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const rho = Math.hypot(v.x, v.y);
    const theta = Math.atan2(v.y, v.x);
    const rp = Math.pow(rho, 2 / n);
    const zp = Math.sign(v.z) * Math.pow(Math.abs(v.z), 2 / n);
    const R = radius(theta) * 1.12;
    pos.setXYZ(i, Math.cos(theta) * rp * R, Math.sin(theta) * rp * R, zp * depth);
  }
  g.computeVertexNormals();
  g.center();
  return g;
}

/** Radial soft shadow, drawn once into a canvas texture. */
function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(20,24,60,0.55)");
  grd.addColorStop(0.55, "rgba(20,24,60,0.18)");
  grd.addColorStop(1, "rgba(20,24,60,0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createMascot(
  canvas: HTMLCanvasElement,
  opts: { character: MascotCharacter; state: MascotState; reducedMotion: boolean; follow: boolean },
): MascotController {
  const spec = CHARACTERS[opts.character];
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.3;

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  camera.position.set(0, 0.25, 7.8);
  camera.lookAt(0, -0.05, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7090, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-2.5, 3.5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(spec.sheen), 0.9);
  rim.position.set(3, 1, -3);
  scene.add(rim);

  // Rig: root (float/bounce) > lean (tilt toward pointer) > squash (scale) > body + face
  const root = new THREE.Group();
  const lean = new THREE.Group();
  const squash = new THREE.Group();
  scene.add(root);
  root.add(lean);
  lean.add(squash);
  squash.position.y = -1.05; // scale from the base so squash feels grounded
  const content = new THREE.Group();
  content.position.y = 1.05;
  squash.add(content);

  const bodyGeo = bodyGeometry(spec.outline());
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.color),
    roughness: 0.72,
    metalness: 0,
    sheen: 0.5,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(spec.sheen),
    clearcoat: 0.08,
    clearcoatRoughness: 0.6,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  content.add(body);

  // Front surface depth, so the face sits on the dome wherever the eyes are.
  bodyGeo.computeBoundingBox();
  const frontZ = (x: number, y: number) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(body, false)[0];
    return hit ? hit.point.z : bodyGeo.boundingBox!.max.z;
  };

  // Face: soft capsule eyes with a catch-light, a happy-arc variant, and a small mouth.
  const ink = new THREE.MeshStandardMaterial({ color: 0x151830, roughness: 0.35, metalness: 0 });
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const face = new THREE.Group();
  content.add(face);
  const ex = spec.eyes.gap;
  const ey = spec.eyes.y;
  face.position.z = frontZ(0, ey) - 0.02;
  const eyeGeo = new THREE.CapsuleGeometry(0.11 * spec.eyes.size, 0.14 * spec.eyes.size, 6, 12);
  const glintGeo = new THREE.SphereGeometry(0.036 * spec.eyes.size, 10, 8);
  const arcGeo = new THREE.TorusGeometry(0.12 * spec.eyes.size, 0.036, 8, 20, Math.PI);
  const eyes: { open: THREE.Group; happy: THREE.Mesh; holder: THREE.Group }[] = [];
  for (const side of [-1, 1]) {
    const holder = new THREE.Group();
    holder.position.set(side * ex, ey, frontZ(side * ex, ey) - face.position.z + 0.01);
    holder.rotation.y = side * -0.12;
    const open = new THREE.Group();
    const eye = new THREE.Mesh(eyeGeo, ink);
    eye.scale.z = 0.55;
    open.add(eye);
    const g = new THREE.Mesh(glintGeo, glint);
    g.position.set(-0.04, 0.08, 0.06);
    open.add(g);
    const happy = new THREE.Mesh(arcGeo, ink);
    happy.scale.set(1, 0.9, 0.6);
    happy.position.y = -0.02;
    happy.visible = false;
    holder.add(open, happy);
    face.add(holder);
    eyes.push({ open, happy, holder });
  }
  const mouthGeo = new THREE.TorusGeometry(0.09, 0.026, 8, 20, Math.PI);
  const mouth = new THREE.Mesh(mouthGeo, ink);
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, ey - 0.3, frontZ(0, ey - 0.3) - face.position.z + 0.005);
  face.add(mouth);

  // Thinking: three tiny orbiting dots.
  const dotMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.sheen), roughness: 0.5 });
  const dotGeo = new THREE.SphereGeometry(0.09, 12, 10);
  const dots = new THREE.Group();
  for (let i = 0; i < 3; i++) dots.add(new THREE.Mesh(dotGeo, dotMat));
  dots.visible = false;
  content.add(dots);

  // Click: soft ring glow + a small burst of particles.
  const burstMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.sheen), transparent: true, opacity: 0 });
  const burstGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const particles = Array.from({ length: 8 }, (_, i) => {
    const m = new THREE.Mesh(burstGeo, burstMat);
    const a = (i / 8) * Math.PI * 2 + 0.3;
    m.userData.dir = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.9 + 0.2, 0.3);
    m.visible = false;
    scene.add(m);
    return m;
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(spec.sheen),
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.35, 48), ringMat);
  ring.position.z = -0.8;
  scene.add(ring);

  const shadowTex = shadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.9 });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4), shadowMat);
  shadow.rotation.x = -Math.PI / 2.4;
  shadow.position.set(0, -1.12, -0.1);
  scene.add(shadow);

  // Motion state
  const s = {
    bounce: new Spring(0, 0, 220, 11),
    sx: new Spring(1, 1, 260, 10),
    sy: new Spring(1, 1, 260, 10),
    leanX: new Spring(0, 0, 90, 12),
    leanY: new Spring(0, 0, 90, 12),
    lookX: new Spring(0, 0, 140, 16),
    lookY: new Spring(0, 0, 140, 16),
    open: new Spring(1, 1, 400, 26),
    happy: new Spring(0, 0, 160, 18),
    grow: new Spring(1, 1, 200, 16),
  };
  let state: MascotState = opts.state;
  let t = 0;
  let nextBlink = 1.5 + Math.random() * 2.5;
  let blinkUntil = 0;
  let nextGlance = 0;
  let burstT = -1;
  let hovering = false;
  let pointer: { x: number; y: number } | null = null;
  let running = false;
  let visible = true;
  let raf = 0;
  let last = 0;
  let quietFrames = 0;
  const motion = !opts.reducedMotion;

  function applyState(next: MascotState) {
    state = next;
    s.happy.target = state === "success" ? 1 : 0;
    dots.visible = state === "thinking";
    if (state === "success" && motion) {
      s.bounce.v += 4.2;
      s.sy.v += 2.4;
      s.sx.v -= 1.6;
    }
  }

  function update(dt: number) {
    t += dt;
    // Idle float, breathing and slow sway
    const breathe = motion ? Math.sin(t * 1.9) * 0.018 : 0;
    root.position.y = (motion ? Math.sin(t * 1.3) * 0.06 : 0) + s.bounce.step(dt) * 0.35;
    root.rotation.y = motion ? Math.sin(t * 0.7) * 0.12 : 0;
    root.rotation.z = motion ? Math.sin(t * 0.9 + 1) * 0.025 : 0;

    // Pointer: eyes follow, body leans a little toward it
    let lx = 0;
    let ly = 0;
    if (state === "thinking" && motion) {
      if (t > nextGlance) {
        nextGlance = t + 0.9 + Math.random() * 0.6;
        s.lookX.target = (Math.random() > 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.4);
        s.lookY.target = 0.35 + Math.random() * 0.4;
      }
    } else if (pointer && opts.follow && motion) {
      const r = canvas.getBoundingClientRect();
      const dx = (pointer.x - (r.left + r.width / 2)) / (hovering ? r.width / 2 : 420);
      const dy = (pointer.y - (r.top + r.height / 2)) / (hovering ? r.height / 2 : 320);
      lx = Math.max(-1, Math.min(1, dx));
      ly = Math.max(-1, Math.min(1, -dy));
      s.lookX.target = lx;
      s.lookY.target = ly;
    } else {
      s.lookX.target = 0;
      s.lookY.target = 0;
    }
    s.leanX.target = -ly * (hovering ? 0.22 : 0.08);
    s.leanY.target = lx * (hovering ? 0.3 : 0.12);
    lean.rotation.x = s.leanX.step(dt);
    lean.rotation.y = s.leanY.step(dt);

    const lookX = s.lookX.step(dt);
    const lookY = s.lookY.step(dt);
    face.position.x = lookX * 0.07;
    face.position.y = lookY * 0.05;
    for (const e of eyes) {
      e.open.position.set(lookX * 0.035, lookY * 0.03, 0);
    }

    // Blink (and focused squint while thinking)
    if (motion && t > nextBlink) {
      blinkUntil = t + 0.12;
      nextBlink = t + 2.2 + Math.random() * 3.2;
    }
    s.open.target = t < blinkUntil ? 0.08 : state === "thinking" ? 0.62 : 1;
    const open = s.open.step(dt);
    const happy = s.happy.step(dt);
    for (const e of eyes) {
      e.open.scale.set(1, Math.max(0.05, open * (1 - happy)), 1);
      e.open.visible = happy < 0.95;
      e.happy.visible = happy > 0.05;
      e.happy.scale.set(1, 0.9 * happy, 0.6);
    }
    mouth.scale.set(0.9 + happy * 0.45, 0.75 + happy * 0.5, 1);
    mouth.visible = state !== "thinking";

    // Squash and stretch + hover grow
    s.grow.target = hovering ? 1.07 : 1;
    const g = s.grow.step(dt);
    squash.scale.set(s.sx.step(dt) * g * (1 + breathe), s.sy.step(dt) * g * (1 - breathe), g);

    // Thinking dots orbit above the head
    if (dots.visible) {
      dots.children.forEach((d, i) => {
        const a = t * 2.4 + (i * Math.PI * 2) / 3;
        d.position.set(Math.cos(a) * 0.55, 1.28 + Math.sin(a * 2) * 0.05, Math.sin(a) * 0.35);
        const sc = motion ? 0.75 + 0.25 * Math.sin(t * 4 + i) : 1;
        d.scale.setScalar(sc);
      });
      content.rotation.z = motion ? Math.sin(t * 1.6) * 0.04 : 0;
    } else {
      content.rotation.z *= 0.9;
    }

    // Burst
    if (burstT >= 0) {
      burstT += dt;
      const p = Math.min(1, burstT / 0.7);
      const ease = 1 - Math.pow(1 - p, 3);
      burstMat.opacity = 0.9 * (1 - p);
      for (const m of particles) {
        m.visible = p < 1;
        m.position.copy((m.userData.dir as THREE.Vector3).clone().multiplyScalar(0.9 + ease * 1.0));
        m.position.y += root.position.y;
        m.scale.setScalar(1 - p * 0.6);
      }
      ring.scale.setScalar(0.85 + ease * 0.4);
      ringMat.opacity = 0.35 * (1 - p);
      if (p >= 1) burstT = -1;
    }

    // Shadow reacts to height
    const h = root.position.y;
    shadow.scale.setScalar(1 - Math.max(-0.2, Math.min(0.4, h)) * 0.6);
    shadowMat.opacity = 0.85 - Math.max(0, h) * 0.6;
  }

  function isSettled() {
    return Object.values(s).every((sp) => sp.settled) && burstT < 0;
  }

  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    update(dt);
    renderer.render(scene, camera);
    // Reduced motion: stop as soon as springs settle. Otherwise idle loops while visible.
    if (!motion && isSettled()) quietFrames++;
    else quietFrames = 0;
    if (running && visible && quietFrames < 3) raf = requestAnimationFrame(frame);
  }

  function wake() {
    if (!raf && running && visible) {
      last = 0;
      quietFrames = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  }

  const onPointer = (e: PointerEvent) => {
    pointer = { x: e.clientX, y: e.clientY };
    wake();
  };
  const onVisibility = () => {
    visible = document.visibilityState === "visible" && inView;
    wake();
  };
  let inView = true;
  const io = new IntersectionObserver(([entry]) => {
    inView = entry?.isIntersecting ?? true;
    onVisibility();
  });
  io.observe(canvas);
  if (opts.follow && motion) window.addEventListener("pointermove", onPointer, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);

  applyState(opts.state);
  running = true;
  resize();

  return {
    setState(next) {
      if (next !== state) applyState(next);
      wake();
    },
    poke() {
      if (motion) {
        s.sy.v -= 5.5;
        s.sx.v += 4;
        s.bounce.v += 5;
        burstT = 0;
      }
      wake();
    },
    hover(on) {
      hovering = on;
      if (on && motion) {
        s.bounce.v += 2.2;
        s.sy.v += 1.6;
        s.sx.v -= 1.1;
      }
      wake();
    },
    resize,
    destroy() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
      for (const mat of [bodyMat, ink, glint, dotMat, burstMat, ringMat, shadowMat]) mat.dispose();
      shadowTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
