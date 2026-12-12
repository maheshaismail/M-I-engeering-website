/*
 * M & I Dynamic Engineering — 3D construction scene
 * A multi-storey frame rising floor by floor beside a working tower crane.
 *
 * Source file. Bundle with:  npm run build:3d   ->  public/js/scene.js
 * (The site's Content-Security-Policy only allows scripts from 'self',
 *  so three.js is bundled locally instead of loaded from a CDN.)
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BoxGeometry, ConeGeometry,
  CircleGeometry, RingGeometry, MeshStandardMaterial, MeshBasicMaterial, LineSegments,
  EdgesGeometry, LineBasicMaterial, BufferGeometry, Float32BufferAttribute,
  BufferAttribute, AmbientLight, DirectionalLight, HemisphereLight, Points, PointsMaterial,
  CanvasTexture, InstancedMesh, Object3D, AdditiveBlending, DoubleSide, RepeatWrapping,
  SRGBColorSpace, Vector3
} from 'three';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

const COLORS = {
  navy: 0x001b44,
  royal: 0x244bb5,
  bright: 0x5b8cff,
  ice: 0xcfdcff,
  sand: 0xf3c9a4,
  orange: 0xff9a52
};

/* ---------- procedural textures (canvas -> no network, CSP safe) ---------- */

function groundTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.clearRect(0, 0, size, size);

  g.strokeStyle = 'rgba(120,160,255,0.38)';
  g.lineWidth = 1.5;
  const step = size / 24;
  for (let i = 0; i <= 24; i++) {
    g.beginPath(); g.moveTo(i * step, 0); g.lineTo(i * step, size); g.stroke();
    g.beginPath(); g.moveTo(0, i * step); g.lineTo(size, i * step); g.stroke();
  }
  g.strokeStyle = 'rgba(243,201,164,0.45)';
  g.lineWidth = 2;
  [0.24, 0.36, 0.48].forEach((r) => {
    g.beginPath(); g.arc(size / 2, size / 2, size * r, 0, Math.PI * 2); g.stroke();
  });

  // fade the grid out toward the rim
  g.globalCompositeOperation = 'destination-in';
  const grad = g.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.75)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);

  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function glassTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.38)';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,255,1)';
  g.fillRect(62, 0, 2, 64);
  g.fillRect(0, 62, 64, 2);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(7, 1);
  return t;
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/* ---------- geometry helpers ---------- */

function lineSet(points, color, opacity) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  return new LineSegments(g, new LineBasicMaterial({ color, transparent: true, opacity }));
}

function mastBraces(width, height, segments) {
  const pts = [];
  const h = height / segments;
  const a = width / 2;
  const corners = [[-a, -a], [a, -a], [a, a], [-a, a]];
  for (let i = 0; i < segments; i++) {
    const y0 = i * h;
    const y1 = y0 + h;
    for (let c = 0; c < 4; c++) {
      const [x0, z0] = corners[c];
      const [x1, z1] = corners[(c + 1) % 4];
      pts.push(x0, y1, z0, x1, y1, z1);
      if ((i + c) % 2 === 0) pts.push(x0, y0, z0, x1, y1, z1);
      else pts.push(x1, y0, z1, x0, y1, z0);
    }
  }
  return pts;
}

function jibBraces(x0, x1, step, top, half) {
  const pts = [];
  let flip = false;
  for (let x = x0; x < x1 - 0.001; x += step) {
    const nx = Math.min(x + step, x1);
    // cross frame
    pts.push(x, 0, -half, x, 0, half);
    pts.push(x, 0, -half, x, top, 0);
    pts.push(x, 0, half, x, top, 0);
    // diagonals along the length
    if (flip) {
      pts.push(x, top, 0, nx, 0, -half);
      pts.push(x, top, 0, nx, 0, half);
    } else {
      pts.push(x, 0, -half, nx, top, 0);
      pts.push(x, 0, half, nx, top, 0);
    }
    flip = !flip;
  }
  return pts;
}

/* ---------- the building ---------- */

const LEVELS = 8;
const LEVEL_H = 0.92;
const COLS = 4;
const SPACING = 1.6;
const SPAN = (COLS - 1) * SPACING; // 4.8
const HALF = SPAN / 2 + 0.1;

function buildTower(timeScale) {
  const root = new Group();
  const levels = [];
  const colGeo = new BoxGeometry(0.11, LEVEL_H, 0.11).translate(0, LEVEL_H / 2, 0);
  const slabGeo = new BoxGeometry(HALF * 2, 0.09, HALF * 2);
  const slabEdges = new EdgesGeometry(slabGeo);
  const coreGeo = new BoxGeometry(1.3, LEVEL_H, 1.3).translate(0, LEVEL_H / 2, 0);
  const cladFront = new BoxGeometry(HALF * 2 - 0.1, LEVEL_H - 0.1, 0.02);
  const cladSide = new BoxGeometry(0.02, LEVEL_H - 0.1, HALF * 2 - 0.1);
  const glass = glassTexture();

  const tmp = new Object3D();

  for (let i = 0; i < LEVELS; i++) {
    const level = new Group();
    level.position.y = i * LEVEL_H;

    // columns (one instanced mesh per storey, scaled up from the floor below)
    const cols = new InstancedMesh(
      colGeo,
      new MeshStandardMaterial({ color: COLORS.ice, metalness: 0.35, roughness: 0.45 }),
      COLS * COLS
    );
    let n = 0;
    for (let x = 0; x < COLS; x++) {
      for (let z = 0; z < COLS; z++) {
        tmp.position.set(-SPAN / 2 + x * SPACING, 0, -SPAN / 2 + z * SPACING);
        tmp.updateMatrix();
        cols.setMatrixAt(n++, tmp.matrix);
      }
    }
    cols.instanceMatrix.needsUpdate = true;
    level.add(cols);

    // lift core
    const core = new Mesh(
      coreGeo,
      new MeshStandardMaterial({ color: 0x1a3a8f, metalness: 0.2, roughness: 0.6, transparent: true, opacity: 0.85 })
    );
    level.add(core);

    // slab + outline
    const slabMat = new MeshStandardMaterial({
      color: COLORS.royal, metalness: 0.1, roughness: 0.55, transparent: true, opacity: 0.0
    });
    const slab = new Mesh(slabGeo, slabMat);
    slab.position.y = LEVEL_H;
    level.add(slab);

    const edgeMat = new LineBasicMaterial({ color: 0xb4c8ff, transparent: true, opacity: 0 });
    const edges = new LineSegments(slabEdges, edgeMat);
    edges.position.y = LEVEL_H;
    level.add(edges);

    // glazing that follows the frame up the building
    const cladMat = new MeshBasicMaterial({
      map: glass, color: COLORS.bright, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide
    });
    const clad = new Group();
    const f1 = new Mesh(cladFront, cladMat); f1.position.set(0, LEVEL_H / 2, HALF - 0.05);
    const f2 = new Mesh(cladFront, cladMat); f2.position.set(0, LEVEL_H / 2, -HALF + 0.05);
    const s1 = new Mesh(cladSide, cladMat); s1.position.set(HALF - 0.05, LEVEL_H / 2, 0);
    const s2 = new Mesh(cladSide, cladMat); s2.position.set(-HALF + 0.05, LEVEL_H / 2, 0);
    clad.add(f1, f2, s1, s2);
    level.add(clad);

    root.add(level);
    levels.push({
      group: level, cols, core, slab, edges, slabMat, edgeMat, cladMat,
      start: (0.7 + i * 0.52) * timeScale,
      dur: 0.95 * timeScale
    });
  }

  // reinforcement bars waiting on the top slab
  const rebar = new Group();
  const rebarGeo = new BoxGeometry(0.025, 0.7, 0.025).translate(0, 0.35, 0);
  const rebarMat = new MeshStandardMaterial({ color: COLORS.sand, metalness: 0.5, roughness: 0.4 });
  const rebarMesh = new InstancedMesh(rebarGeo, rebarMat, COLS * COLS * 2);
  let k = 0;
  for (let x = 0; x < COLS; x++) {
    for (let z = 0; z < COLS; z++) {
      for (let s = -1; s <= 1; s += 2) {
        tmp.position.set(-SPAN / 2 + x * SPACING + s * 0.025, 0, -SPAN / 2 + z * SPACING + s * 0.025);
        tmp.updateMatrix();
        rebarMesh.setMatrixAt(k++, tmp.matrix);
      }
    }
  }
  rebarMesh.instanceMatrix.needsUpdate = true;
  rebar.add(rebarMesh);
  rebar.position.y = LEVELS * LEVEL_H + 0.04;
  root.add(rebar);

  return { root, levels, rebar, rebarMat };
}

function updateTower(tower, t) {
  let built = 0;
  tower.levels.forEach((lv, i) => {
    const p = clamp((t - lv.start) / lv.dur);
    const e = easeOutCubic(p);
    built += e;
    lv.group.visible = p > 0;
    lv.cols.scale.y = Math.max(0.0001, e);
    lv.core.scale.y = Math.max(0.0001, e);
    lv.slabMat.opacity = 0.62 * e;
    lv.edgeMat.opacity = 0.95 * e;
    lv.slab.position.y = LEVEL_H + (1 - e) * 1.6;
    lv.edges.position.y = lv.slab.position.y; // outline follows the slab
    const cp = clamp((t - (lv.start + 1.5)) / 1.0);
    lv.cladMat.opacity = 0.17 * easeInOut(cp);
  });
  tower.rebar.visible = built > LEVELS - 0.4;
  return built * LEVEL_H;
}

/* ---------- tower crane ---------- */

function buildCrane() {
  const crane = new Group();
  const mastH = LEVELS * LEVEL_H + 3.5;
  const sandMat = new MeshStandardMaterial({ color: COLORS.sand, metalness: 0.45, roughness: 0.45 });
  const darkMat = new MeshStandardMaterial({ color: 0x182a5c, metalness: 0.3, roughness: 0.6 });
  const whiteMat = new MeshStandardMaterial({ color: 0xe9efff, metalness: 0.2, roughness: 0.5 });

  const base = new Mesh(new BoxGeometry(1.3, 0.3, 1.3), darkMat);
  base.position.y = 0.15;
  crane.add(base);

  const mast = new Group();
  const legGeo = new BoxGeometry(0.07, mastH, 0.07).translate(0, mastH / 2, 0);
  [[-0.28, -0.28], [0.28, -0.28], [0.28, 0.28], [-0.28, 0.28]].forEach(([x, z]) => {
    const leg = new Mesh(legGeo, sandMat);
    leg.position.set(x, 0, z);
    mast.add(leg);
  });
  mast.add(lineSet(mastBraces(0.56, mastH, 16), COLORS.sand, 0.9));
  mast.position.y = 0.3;
  crane.add(mast);

  // slewing jib assembly
  const jib = new Group();
  jib.position.y = mastH + 0.3;

  const slew = new Mesh(new BoxGeometry(0.8, 0.18, 0.8), darkMat);
  slew.position.y = -0.09;
  jib.add(slew);

  const chord = (len, x, y, z) => {
    const m = new Mesh(new BoxGeometry(len, 0.045, 0.045), sandMat);
    m.position.set(x, y, z);
    return m;
  };
  const x0 = -2.5, x1 = 6.6;
  const len = x1 - x0;
  const cx = (x0 + x1) / 2;
  jib.add(chord(len, cx, 0, -0.2), chord(len, cx, 0, 0.2), chord(len, cx, 0.42, 0));
  jib.add(lineSet(jibBraces(x0, x1, 0.55, 0.42, 0.2), COLORS.sand, 0.85));

  const apex = new Mesh(new BoxGeometry(0.07, 1.3, 0.07), sandMat);
  apex.position.set(0, 1.07, 0);
  jib.add(apex);
  jib.add(lineSet([0, 1.72, 0, 5.8, 0.42, 0, 0, 1.72, 0, -2.2, 0.42, 0], COLORS.sand, 0.9));

  const counter = new Mesh(new BoxGeometry(0.8, 0.5, 0.5), darkMat);
  counter.position.set(-2.1, -0.2, 0);
  jib.add(counter);

  const cab = new Mesh(new BoxGeometry(0.55, 0.45, 0.42), whiteMat);
  cab.position.set(0.55, -0.34, 0.32);
  jib.add(cab);

  // trolley, hoist rope and load
  const trolley = new Group();
  trolley.add(new Mesh(new BoxGeometry(0.26, 0.1, 0.36), darkMat));
  const rope = new Mesh(new BoxGeometry(0.014, 1, 0.014), whiteMat);
  trolley.add(rope);
  const hook = new Group();
  hook.add(new Mesh(new BoxGeometry(0.16, 0.12, 0.16), sandMat));
  const beam = new Mesh(new BoxGeometry(1.1, 0.1, 0.22), new MeshStandardMaterial({ color: COLORS.orange, metalness: 0.5, roughness: 0.4 }));
  beam.position.y = -0.38;
  hook.add(beam);
  hook.add(lineSet([0, -0.06, 0, -0.5, -0.38, 0, 0, -0.06, 0, 0.5, -0.38, 0], 0xffffff, 0.75));
  trolley.add(hook);
  jib.add(trolley);

  crane.add(jib);
  return { crane, jib, trolley, rope, hook, mastH: mastH + 0.3 };
}

/* ---------- site details ---------- */

function buildSite() {
  const site = new Group();
  const pallet = new MeshStandardMaterial({ color: COLORS.sand, metalness: 0.1, roughness: 0.8 });
  const blue = new MeshStandardMaterial({ color: COLORS.royal, metalness: 0.2, roughness: 0.6 });
  const cone = new MeshStandardMaterial({ color: COLORS.orange, roughness: 0.6 });

  const stacks = [
    [-3.9, 3.4, 0.9, 0.35, 0.6, 0.3], [-3.3, 3.9, 0.7, 0.3, 0.5, -0.2],
    [3.4, 3.7, 0.8, 0.3, 0.6, 0.15], [-4.4, -1.6, 0.6, 0.4, 0.6, 0.5]
  ];
  stacks.forEach(([x, z, w, h, d, r], i) => {
    const m = new Mesh(new BoxGeometry(w, h, d), i % 2 ? blue : pallet);
    m.position.set(x, h / 2 + 0.01, z);
    m.rotation.y = r;
    site.add(m);
  });
  [[-2.6, 3.9], [-2.1, 4.1], [2.4, 4.1], [2.9, 3.8], [4.1, 0.6]].forEach(([x, z]) => {
    const c = new Mesh(new ConeGeometry(0.1, 0.3, 14), cone);
    c.position.set(x, 0.16, z);
    site.add(c);
  });
  return site;
}

/* ---------- main factory ---------- */

function createScene(container) {
  const mini = container.dataset.scene === 'mini';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    container.classList.add('is-fallback');
    return;
  }
  renderer.setClearColor(0x000000, 0);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(mini ? 32 : 34, 1, 0.1, 120);

  // lights
  scene.add(new AmbientLight(0x9db4ff, 0.9));
  scene.add(new HemisphereLight(0xcfdcff, 0x0a1a40, 0.8));
  const key = new DirectionalLight(COLORS.sand, 3.2);
  key.position.set(7, 11, 7);
  scene.add(key);
  const rim = new DirectionalLight(COLORS.bright, 2.4);
  rim.position.set(-9, 5, -6);
  scene.add(rim);

  // world
  const world = new Group();
  scene.add(world);

  const ground = new Mesh(
    new CircleGeometry(9.5, 64),
    new MeshBasicMaterial({ map: groundTexture(), transparent: true, depthWrite: false })
  );
  ground.rotation.x = -Math.PI / 2;
  world.add(ground);

  const ring = new Mesh(
    new RingGeometry(6.35, 6.4, 96),
    new MeshBasicMaterial({ color: COLORS.sand, transparent: true, opacity: 0.35, side: DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  world.add(ring);

  const timeScale = mini ? 0.55 : 1;
  const tower = buildTower(timeScale);
  world.add(tower.root);

  const cr = buildCrane();
  const craneAnchor = new Vector3(3.9, 0, -3.1);
  cr.crane.position.copy(craneAnchor);
  world.add(cr.crane);
  const aim = Math.atan2(-(0 - craneAnchor.z), 0 - craneAnchor.x); // jib points at building centre

  world.add(buildSite());

  // drifting dust / sparks
  const COUNT = mini ? 110 : 260;
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const speed = new Float32Array(COUNT);
  const sandC = [0.95, 0.79, 0.64];
  const blueC = [0.36, 0.55, 1.0];
  for (let i = 0; i < COUNT; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 2 + Math.random() * 8;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = Math.random() * 14;
    pos[i * 3 + 2] = Math.sin(a) * r;
    speed[i] = 0.12 + Math.random() * 0.35;
    const c = Math.random() > 0.55 ? sandC : blueC;
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  const pGeo = new BufferGeometry();
  pGeo.setAttribute('position', new BufferAttribute(pos, 3));
  pGeo.setAttribute('color', new BufferAttribute(col, 3));
  const particles = new Points(pGeo, new PointsMaterial({
    size: 0.16, map: dotTexture(), vertexColors: true, transparent: true, opacity: 0.8,
    depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true
  }));
  world.add(particles);

  /* ---- state ---- */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let t = reduced ? 60 : 0;
  let last = performance.now();
  let visible = true;
  let raf = 0;
  let slow = 0;
  let frames = 0;
  let revealed = false;

  function layout() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    placeCamera(0);
  }

  const camBase = mini ? new Vector3(9.5, 7.2, 12.5) : new Vector3(10.5, 7.4, 13.5);
  const camTarget = new Vector3(0.2, mini ? 3.9 : 3.8, 0);
  function placeCamera(scroll) {
    const aspect = camera.aspect;
    const fit = aspect < 1 ? 1 + (1 - aspect) * 1.15 : aspect < 1.25 ? 1 + (1.25 - aspect) * 0.5 : 1;
    camera.position.set(
      camBase.x * fit + scroll * 2.5,
      camBase.y * fit - pointer.y * 1.1 + scroll * 3.2,
      camBase.z * fit + scroll * 3
    );
    camera.lookAt(camTarget.x, camTarget.y - scroll * 0.6, camTarget.z);
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduced) t += dt;

    // adaptive pixel ratio: drop to 1x if the device struggles
    if (!reduced && dpr > 1 && t > 3) {
      frames++;
      if (dt > 0.034) slow++;
      if (frames === 90) {
        if (slow > 40) { dpr = 1; renderer.setPixelRatio(1); layout(); }
        frames = 0; slow = 0;
      }
    }

    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3.2);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3.2);

    const scroll = mini ? 0 : clamp(window.scrollY / Math.max(1, container.offsetHeight));
    const builtH = updateTower(tower, t);

    world.rotation.y = -0.55 + (reduced ? 0 : t * 0.09) + pointer.x * 0.55 + scroll * 1.1;

    // crane: swings over the site, hoist hovers at the current top floor
    const swing = Math.sin(t * 0.32) * 0.55;
    cr.jib.rotation.y = aim + swing;
    const reach = 4.75 + Math.sin(t * 0.5) * 0.9;
    cr.trolley.position.set(reach, -0.1, 0);
    const targetY = Math.max(builtH, 1.2) + 1.0 + Math.sin(t * 0.9) * 0.18;
    const ropeLen = Math.max(0.6, cr.mastH - targetY - 0.55);
    cr.rope.scale.y = ropeLen;
    cr.rope.position.y = -ropeLen / 2 - 0.05;
    cr.hook.position.y = -ropeLen - 0.1;

    // dust
    const a = pGeo.attributes.position.array;
    for (let i = 0; i < COUNT; i++) {
      a[i * 3 + 1] += speed[i] * dt;
      if (a[i * 3 + 1] > 14) a[i * 3 + 1] = 0;
    }
    pGeo.attributes.position.needsUpdate = true;

    placeCamera(scroll);
    renderer.render(scene, camera);

    if (!revealed) {
      revealed = true;
      container.classList.add('is-ready');
    }
    if (!reduced && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function start() {
    if (reduced) return;
    if (!raf && visible && !document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  layout();
  frame(performance.now()); // first frame immediately (also the only frame when motion is reduced)
  start();

  new ResizeObserver(() => {
    layout();
    if (reduced) frame(performance.now());
  }).observe(container);

  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) start();
  }, { threshold: 0 }).observe(container);

  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });

  if (!reduced) {
    window.addEventListener('pointermove', (e) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    container.classList.add('is-fallback');
  });
}

function init() {
  document.querySelectorAll('[data-scene]').forEach(createScene);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
