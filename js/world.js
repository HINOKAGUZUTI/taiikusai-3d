import * as THREE from 'three';
import { TEAM, TRACK } from './constants.js';

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });

function flat(mesh, y = 0.015) {
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

// 校庭(グラウンド・校舎・テント・万国旗・観客)を作る
export function buildWorld(scene) {
  const world = { cheer: 0.2, time: 0 };
  const updaters = [];

  scene.background = canvasTex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2f86e0');
    gr.addColorStop(0.55, '#8fc8ff');
    gr.addColorStop(1, '#e3f1ff');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  scene.fog = new THREE.Fog(0xd6eaff, 110, 330);

  // 光
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x9a8058, 1.25));
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 160 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  world.setFocus = (x, z) => {
    sun.position.set(x + 28, 60, z + 30);
    sun.target.position.set(x, 0, z);
  };
  world.setFocus(0, 0);

  // 地面
  const grass = flat(new THREE.Mesh(new THREE.PlaneGeometry(900, 900), lambert(0x76b04f)), -0.03);
  grass.receiveShadow = true;
  scene.add(grass);
  const sandTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#dcbb8c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14000; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(140,105,60,0.13)' : 'rgba(255,245,215,0.16)';
      const s = Math.random() * 2.5 + 0.5;
      g.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
  });
  sandTex.wrapS = sandTex.wrapT = THREE.RepeatWrapping;
  sandTex.repeat.set(18, 11);
  const sand = flat(new THREE.Mesh(new THREE.PlaneGeometry(190, 120), lambert(0xffffff, { map: sandTex })), 0);
  sand.receiveShadow = true;
  scene.add(sand);

  // トラックの白線(石灰)
  const lineMat = lambert(0xffffff, { polygonOffset: true, polygonOffsetFactor: -2 });
  const { R, laneW, lanes } = TRACK;
  for (let i = 0; i <= lanes; i++) {
    const r = R + i * laneW;
    for (const s of [-1, 1]) {
      const m = flat(new THREE.Mesh(new THREE.PlaneGeometry(100, 0.09), lineMat));
      m.position.z = s * r;
      m.receiveShadow = true;
      scene.add(m);
      const ring = flat(new THREE.Mesh(new THREE.RingGeometry(r - 0.045, r + 0.045, 96, 1, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), lineMat));
      ring.position.x = s * 50;
      ring.receiveShadow = true;
      scene.add(ring);
    }
  }
  for (const x of [TRACK.startX, TRACK.finishX]) {
    const m = flat(new THREE.Mesh(new THREE.PlaneGeometry(0.12, lanes * laneW), lineMat));
    m.position.set(x, 0.016, R + (lanes * laneW) / 2);
    m.receiveShadow = true;
    scene.add(m);
  }
  // 中央のサークル
  const circle = flat(new THREE.Mesh(new THREE.RingGeometry(7.95, 8.05, 96), lineMat));
  scene.add(circle);

  buildSchool(scene);
  buildTrees(scene);
  const spectators = buildTents(scene);
  updaters.push(spectators.update);
  updaters.push(buildFlags(scene));
  updaters.push(buildClouds(scene));
  world.setScoreboard = buildScoreboard(scene);

  world.update = (dt) => {
    world.time += dt;
    for (const u of updaters) u(dt, world.time, world);
  };
  return world;
}

function buildSchool(scene) {
  const wall = '#efe9dc';
  const front = canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = wall;
    g.fillRect(0, 0, w, h);
    const floors = 4;
    const cols = 26;
    const fh = h / floors;
    const cw = w / cols;
    for (let f = 0; f < floors; f++) {
      g.fillStyle = '#d9d1c0';
      g.fillRect(0, f * fh + fh - 4, w, 4);
      for (let c = 0; c < cols; c++) {
        const x = c * cw + 5;
        const y = f * fh + 9;
        g.fillStyle = '#7d8b96';
        g.fillRect(x - 1, y - 1, cw - 8, fh - 18);
        const gr = g.createLinearGradient(0, y, 0, y + fh - 20);
        gr.addColorStop(0, '#bfe0f5');
        gr.addColorStop(1, '#6f9fc4');
        g.fillStyle = gr;
        g.fillRect(x, y, cw - 10, fh - 20);
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(x + (cw - 10) / 2 - 1, y, 2, fh - 20);
      }
    }
  });
  const plain = lambert(0xe9e2d3);
  const bld = new THREE.Mesh(new THREE.BoxGeometry(120, 15, 12), [plain, plain, lambert(0xb9b3a6), plain, lambert(0xffffff, { map: front }), plain]);
  bld.position.set(0, 7.5, -76);
  bld.castShadow = true;
  bld.receiveShadow = true;
  scene.add(bld);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(121, 0.8, 13), lambert(0x8f8a80));
  roof.position.set(0, 15.2, -76);
  scene.add(roof);

  // 時計台
  const tower = new THREE.Mesh(new THREE.BoxGeometry(9, 22, 9), plain);
  tower.position.set(0, 11, -72);
  tower.castShadow = true;
  scene.add(tower);
  const clockTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 10;
    g.strokeStyle = '#2b3a4a';
    g.stroke();
    g.fillStyle = '#2b3a4a';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillRect(128 + Math.sin(a) * 95 - 5, 128 - Math.cos(a) * 95 - 5, 10, 10);
    }
    g.lineCap = 'round';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 + 55, 128 - 20);
    g.stroke();
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 - 10, 128 - 90);
    g.stroke();
  });
  const clock = new THREE.Mesh(new THREE.CircleGeometry(3, 40), new THREE.MeshBasicMaterial({ map: clockTex, transparent: true }));
  clock.position.set(0, 18, -67.45);
  scene.add(clock);

  // 体育館
  const gym = new THREE.Mesh(new THREE.BoxGeometry(34, 12, 26), lambert(0xd8d2c4));
  gym.position.set(-82, 6, -40);
  gym.castShadow = true;
  scene.add(gym);
  const gymRoof = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 34, 24, 1, false, -Math.PI / 2, Math.PI), lambert(0x3f6f8f));
  gymRoof.rotation.z = Math.PI / 2;
  gymRoof.scale.set(1, 1, 0.3);
  gymRoof.position.set(-82, 12, -40);
  scene.add(gymRoof);

  // フェンス
  const fenceMat = lambert(0x7a8a7a);
  for (const z of [62]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(200, 2.4, 0.1), new THREE.MeshLambertMaterial({ color: 0x5f6f60, transparent: true, opacity: 0.55 }));
    f.position.set(0, 1.2, z);
    scene.add(f);
    for (let x = -100; x <= 100; x += 10) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), fenceMat);
      p.position.set(x, 1.3, z);
      scene.add(p);
    }
  }
}

function buildTrees(scene) {
  const pts = [];
  for (let x = -100; x <= 100; x += 9) {
    pts.push([x + Math.random() * 3, 66 + Math.random() * 4]);
  }
  for (let z = -60; z <= 60; z += 9) {
    pts.push([-102 - Math.random() * 3, z + Math.random() * 3]);
    pts.push([102 + Math.random() * 3, z + Math.random() * 3]);
  }
  for (let x = -100; x <= 100; x += 12) {
    if (Math.abs(x) < 64) continue;
    pts.push([x, -66 + Math.random() * 3]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 4, 7);
  const leafGeo = new THREE.IcosahedronGeometry(3.2, 1);
  const trunks = new THREE.InstancedMesh(trunkGeo, lambert(0x7a5534), pts.length);
  const leaves = new THREE.InstancedMesh(leafGeo, lambert(0xffffff, { flatShading: true }), pts.length * 2);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  pts.forEach(([x, z], i) => {
    const h = 0.8 + Math.random() * 0.5;
    m.compose(p.set(x, 2 * h, z), q.identity(), s.set(h, h, h));
    trunks.setMatrixAt(i, m);
    for (let k = 0; k < 2; k++) {
      const r = h * (k ? 0.75 : 1);
      m.compose(p.set(x + (k ? 0.8 : 0), (k ? 7.2 : 5.4) * h, z + (k ? 0.5 : 0)), q.setFromEuler(new THREE.Euler(Math.random(), Math.random(), 0)), s.set(r, r * 0.9, r));
      leaves.setMatrixAt(i * 2 + k, m);
      leaves.setColorAt(i * 2 + k, c.setHSL(0.27 + Math.random() * 0.06, 0.5, 0.32 + Math.random() * 0.1));
    }
  });
  trunks.castShadow = leaves.castShadow = true;
  scene.add(trunks, leaves);
}

// テントと観客(インスタンス描画でまとめる)
function buildTents(scene) {
  const tents = [];
  for (const x of [-48, -34, -20, 20, 34, 48]) tents.push({ x, z: -43, ry: 0, team: x < 0 ? 'red' : 'white' });
  for (const x of [-48, -34, -20, -6, 8, 22, 36, 50]) tents.push({ x, z: 45, ry: Math.PI, team: null });

  const stripe = canvasTex(256, 32, (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#d8342c';
      g.fillRect((i * w) / 16, 0, w / 16, h);
    }
  });
  stripe.wrapS = THREE.RepeatWrapping;
  const blueStripe = canvasTex(256, 32, (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#2d62c8';
      g.fillRect((i * w) / 16, 0, w / 16, h);
    }
  });
  const roofMat = lambert(0xf8f8f8);
  const poleMat = lambert(0xb0b4b8);
  const benchMat = lambert(0x8a6a44);
  const roofGeo = new THREE.ConeGeometry(4.6, 1.3, 4, 1);
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6);

  const seats = [];
  for (const t of tents) {
    const g = new THREE.Group();
    g.position.set(t.x, 0, t.z);
    g.rotation.y = t.ry;
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.45, 1, 0.95);
    roof.position.y = 3.25;
    roof.castShadow = true;
    g.add(roof);
    const val = new THREE.Mesh(new THREE.BoxGeometry(9.3, 0.45, 6.1), [
      lambert(0xffffff, { map: t.team ? stripe : blueStripe }),
      lambert(0xffffff, { map: t.team ? stripe : blueStripe }),
      roofMat, roofMat,
      lambert(0xffffff, { map: t.team ? stripe : blueStripe }),
      lambert(0xffffff, { map: t.team ? stripe : blueStripe }),
    ]);
    val.position.y = 2.45;
    g.add(val);
    for (const [px, pz] of [[-4.5, -2.9], [4.5, -2.9], [-4.5, 2.9], [4.5, 2.9]]) {
      const p = new THREE.Mesh(poleGeo, poleMat);
      p.position.set(px, 1.3, pz);
      g.add(p);
    }
    for (let row = 0; row < 2; row++) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 0.5), benchMat);
      bench.position.set(0, 0.2, -1 - row * 1.4);
      bench.receiveShadow = true;
      g.add(bench);
      for (let k = 0; k < 9; k++) {
        const local = new THREE.Vector3(-3.6 + k * 0.9 + (Math.random() - 0.5) * 0.15, 0.4, -1 - row * 1.4);
        g.updateMatrixWorld(true);
        seats.push({ pos: local.applyMatrix4(g.matrixWorld), ry: t.ry, team: t.team, ph: Math.random() * 10, amp: 0.6 + Math.random() * 0.6 });
      }
    }
    scene.add(g);
  }

  const n = seats.length;
  const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.3, 3, 8);
  const headGeo = new THREE.SphereGeometry(0.2, 10, 8);
  const capGeo = new THREE.SphereGeometry(0.212, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45);
  const bodies = new THREE.InstancedMesh(bodyGeo, lambert(0xffffff), n);
  const heads = new THREE.InstancedMesh(headGeo, lambert(0xf3cdb0), n);
  const caps = new THREE.InstancedMesh(capGeo, lambert(0xffffff), n);
  const c = new THREE.Color();
  const adultColors = [0x4a78c2, 0xe08a3a, 0x58a05a, 0x9a5ab0, 0x333333, 0xd0d0d0, 0xc8505a];
  seats.forEach((s, i) => {
    bodies.setColorAt(i, c.set(s.team ? 0xfbfbfb : adultColors[i % adultColors.length]));
    caps.setColorAt(i, c.set(s.team ? TEAM[s.team].color : 0x2b1d16));
  });
  bodies.castShadow = heads.castShadow = true;
  scene.add(bodies, heads, caps);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  const e = new THREE.Euler();
  const update = (dt, t, world) => {
    for (let i = 0; i < n; i++) {
      const s = seats[i];
      const jump = Math.max(0, Math.sin(t * 7 + s.ph)) * 0.22 * s.amp * world.cheer;
      const sway = Math.sin(t * 1.5 + s.ph) * 0.05;
      q.setFromEuler(e.set(0, s.ry, sway));
      m.compose(p.set(s.pos.x, s.pos.y + 0.4 + jump, s.pos.z), q, one);
      bodies.setMatrixAt(i, m);
      m.compose(p.set(s.pos.x, s.pos.y + 0.92 + jump, s.pos.z), q, one);
      heads.setMatrixAt(i, m);
      caps.setMatrixAt(i, m);
    }
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
  };
  update(0, 0, { cheer: 0 });
  return { update };
}

// 万国旗風の三角旗(実在の国旗は描かない)
function buildFlags(scene) {
  const top = new THREE.Vector3(0, 21.5, -68);
  const ends = [
    [-75, 7, 10], [-55, 7, 40], [-25, 7, 46], [25, 7, 46], [55, 7, 40], [75, 7, 10],
  ].map((a) => new THREE.Vector3(...a));
  // ポール
  const poleMat = lambert(0xcfd3d6);
  for (const e of ends) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, e.y, 6), poleMat);
    p.position.set(e.x, e.y / 2, e.z);
    scene.add(p);
  }
  const flags = [];
  const lineMat = new THREE.LineBasicMaterial({ color: 0x555555 });
  for (const e of ends) {
    const len = top.distanceTo(e);
    const count = Math.floor(len / 1.3);
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const k = i / count;
      const pnt = top.clone().lerp(e, k);
      pnt.y -= Math.sin(k * Math.PI) * len * 0.05;
      pts.push(pnt);
      if (i > 0 && i < count) flags.push({ pos: pnt, dir: Math.atan2(e.x - top.x, e.z - top.z), ph: Math.random() * 6 });
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.4, 0, 0, 0.4, 0, 0, 0, -0.75, 0], 3));
  geo.computeVertexNormals();
  const im = new THREE.InstancedMesh(geo, lambert(0xffffff, { side: THREE.DoubleSide }), flags.length);
  const palette = [0xe53935, 0xfdd835, 0x1e88e5, 0x43a047, 0xfb8c00, 0x8e24aa, 0xffffff, 0x00acc1, 0xec407a];
  const c = new THREE.Color();
  flags.forEach((f, i) => im.setColorAt(i, c.set(palette[i % palette.length])));
  scene.add(im);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  return (dt, t) => {
    flags.forEach((f, i) => {
      q.setFromEuler(e.set(Math.sin(t * 2.2 + f.ph) * 0.35, f.dir + Math.PI / 2, 0, 'YXZ'));
      m.compose(f.pos, q, one);
      im.setMatrixAt(i, m);
    });
    im.instanceMatrix.needsUpdate = true;
  };
}

function buildClouds(scene) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8899aa, flatShading: true });
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const clouds = [];
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Group();
    const n = 3 + ((Math.random() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const s = new THREE.Mesh(geo, mat);
      const r = 5 + Math.random() * 5;
      s.scale.set(r * 1.4, r * 0.7, r);
      s.position.set(k * 7 - n * 3.5, Math.random() * 2, Math.random() * 4);
      g.add(s);
    }
    g.position.set(-260 + Math.random() * 520, 75 + Math.random() * 30, -220 + Math.random() * 300);
    clouds.push(g);
    scene.add(g);
  }
  return (dt) => {
    for (const c of clouds) {
      c.position.x += dt * 1.6;
      if (c.position.x > 280) c.position.x = -280;
    }
  };
}

function buildScoreboard(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const group = new THREE.Group();
  group.position.set(0, 0, -41);
  const board = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, 0.3), [
    lambert(0x355a3a), lambert(0x355a3a), lambert(0x355a3a), lambert(0x355a3a),
    new THREE.MeshBasicMaterial({ map: tex }), lambert(0x355a3a),
  ]);
  board.position.y = 4.6;
  board.castShadow = true;
  group.add(board);
  for (const x of [-3.8, 3.8]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.5, 0.25), lambert(0x6b5136));
    leg.position.set(x, 1.25, 0);
    group.add(leg);
  }
  scene.add(group);
  const draw = (s) => {
    g.fillStyle = '#20482a';
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#d8c49a';
    g.lineWidth = 10;
    g.strokeRect(5, 5, 502, 246);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = 'bold 40px "M PLUS Rounded 1c", sans-serif';
    g.fillText('得 点 板', 256, 52);
    g.fillStyle = '#ff5a4f';
    g.font = 'bold 44px "M PLUS Rounded 1c", sans-serif';
    g.fillText('紅組', 128, 110);
    g.fillStyle = '#ffffff';
    g.fillText('白組', 384, 110);
    g.font = 'bold 96px "M PLUS Rounded 1c", sans-serif';
    g.fillStyle = '#ffe9e6';
    g.fillText(String(s.red), 128, 215);
    g.fillStyle = '#ffffff';
    g.fillText(String(s.white), 384, 215);
    g.fillStyle = '#d8c49a';
    g.fillRect(254, 80, 4, 150);
    tex.needsUpdate = true;
  };
  draw({ red: 0, white: 0 });
  return draw;
}
