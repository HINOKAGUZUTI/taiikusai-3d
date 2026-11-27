import * as THREE from 'three';
import { TEAM } from './constants.js';

const G = {
  head: new THREE.SphereGeometry(0.25, 20, 16),
  hair: new THREE.SphereGeometry(0.265, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
  torso: new THREE.CapsuleGeometry(0.19, 0.22, 4, 12),
  arm: new THREE.CapsuleGeometry(0.058, 0.36, 4, 8),
  hand: new THREE.SphereGeometry(0.068, 8, 6),
  sleeve: new THREE.CylinderGeometry(0.085, 0.09, 0.16, 10),
  leg: new THREE.CapsuleGeometry(0.075, 0.55, 4, 8),
  shorts: new THREE.CylinderGeometry(0.2, 0.22, 0.24, 12),
  shoe: new THREE.BoxGeometry(0.13, 0.08, 0.24),
  band: new THREE.CylinderGeometry(0.262, 0.262, 0.07, 20, 1, true),
  tail: new THREE.BoxGeometry(0.05, 0.22, 0.015),
  eye: new THREE.SphereGeometry(0.028, 8, 6),
  cheek: new THREE.CircleGeometry(0.035, 10),
  marker: new THREE.ConeGeometry(0.16, 0.3, 4),
};

const matCache = new Map();
function mat(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...extra }));
  return matCache.get(key);
}

const SKINS = [0xf6d2b4, 0xefc39f, 0xe8b48e, 0xf3cdb0];
const HAIRS = [0x2b1d16, 0x3a2a20, 0x1d1714, 0x4a3324];

export class Student {
  constructor(team, { isPlayer = false, scale = 0.9 } = {}) {
    this.team = team;
    const skin = mat(SKINS[(Math.random() * SKINS.length) | 0]);
    const hair = mat(HAIRS[(Math.random() * HAIRS.length) | 0]);
    const shirt = mat(0xfbfbfb);
    const shorts = mat(0x1f2f6b);
    const teamMat = team ? mat(TEAM[team].color) : mat(0x2a7a3a);

    const root = (this.root = new THREE.Group());
    root.scale.setScalar(scale);
    const hips = (this.hips = new THREE.Group());
    hips.position.y = 0.78;
    root.add(hips);

    const sh = new THREE.Mesh(G.shorts, shorts);
    sh.position.y = -0.02;
    hips.add(sh);

    this.legL = this.makeLeg(0.1, skin);
    this.legR = this.makeLeg(-0.1, skin);
    hips.add(this.legL, this.legR);

    const spine = (this.spine = new THREE.Group());
    hips.add(spine);
    const torso = new THREE.Mesh(G.torso, team ? shirt : mat(0x2a7a3a));
    torso.position.y = 0.28;
    spine.add(torso);
    // 襟のライン(チームカラー)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 6, 16), teamMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.55;
    spine.add(collar);

    this.armL = this.makeArm(0.26, skin, team ? shirt : mat(0x2a7a3a));
    this.armR = this.makeArm(-0.26, skin, team ? shirt : mat(0x2a7a3a));
    spine.add(this.armL, this.armR);

    const head = (this.head = new THREE.Group());
    head.position.y = 0.82;
    spine.add(head);
    head.add(new THREE.Mesh(G.head, skin));
    const hr = new THREE.Mesh(G.hair, hair);
    hr.rotation.x = -0.25;
    hr.position.set(0, 0.02, -0.02);
    head.add(hr);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(G.eye, mat(0x1a1a1a));
      e.position.set(0.085 * s, 0.01, 0.23);
      head.add(e);
      const c = new THREE.Mesh(G.cheek, mat(0xff9a8a, { transparent: true, opacity: 0.6 }));
      c.position.set(0.14 * s, -0.06, 0.205);
      c.rotation.y = 0.5 * s;
      head.add(c);
    }
    if (team) {
      // はちまき
      const band = new THREE.Mesh(G.band, mat(TEAM[team].color, { side: THREE.DoubleSide }));
      band.position.y = 0.06;
      head.add(band);
      this.tails = [];
      for (const s of [-1, 1]) {
        const t = new THREE.Mesh(G.tail, teamMat);
        t.geometry = G.tail;
        const pivot = new THREE.Group();
        pivot.position.set(0.04 * s, 0.06, -0.26);
        t.position.y = -0.1;
        pivot.add(t);
        pivot.rotation.z = 0.35 * s;
        head.add(pivot);
        this.tails.push(pivot);
      }
    }

    if (isPlayer) {
      const m = (this.marker = new THREE.Mesh(G.marker, new THREE.MeshBasicMaterial({ color: 0xffd400 })));
      m.rotation.x = Math.PI;
      m.position.y = 2.25;
      root.add(m);
    }

    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
      }
    });
    if (this.marker) this.marker.castShadow = false;

    this.state = 'idle';
    this.t = Math.random() * 10;
    this.phase = 0;
    this.speed = 0;
    this.lean = 0.4;
    this.actionT = 99;
    this.charge = 0;
  }

  makeLeg(x, skin) {
    const p = new THREE.Group();
    p.position.set(x, 0, 0);
    const l = new THREE.Mesh(G.leg, skin);
    l.position.y = -0.37;
    p.add(l);
    const s = new THREE.Mesh(G.shoe, mat(0xf2f2f2));
    s.position.set(0, -0.73, 0.04);
    p.add(s);
    return p;
  }

  makeArm(x, skin, shirt) {
    const p = new THREE.Group();
    p.position.set(x, 0.48, 0);
    const sl = new THREE.Mesh(G.sleeve, shirt);
    sl.position.y = -0.05;
    p.add(sl);
    const a = new THREE.Mesh(G.arm, skin);
    a.position.y = -0.27;
    p.add(a);
    const h = new THREE.Mesh(G.hand, skin);
    h.position.y = -0.52;
    p.add(h);
    return p;
  }

  set(state) {
    if (this.state !== state) {
      this.state = state;
      this.actionT = 0;
    }
  }

  throwNow() {
    this.state = 'throw';
    this.actionT = 0;
  }

  update(dt) {
    this.t += dt;
    this.actionT += dt;
    const t = this.t;
    const { legL, legR, armL, armR, spine, hips, head } = this;
    legL.rotation.set(0, 0, 0);
    legR.rotation.set(0, 0, 0);
    armL.rotation.set(0, 0, 0.08);
    armR.rotation.set(0, 0, -0.08);
    spine.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    hips.position.y = 0.78;
    hips.position.z = 0;

    switch (this.state) {
      case 'idle': {
        hips.position.y = 0.78 + Math.sin(t * 2) * 0.008;
        armL.rotation.x = Math.sin(t * 1.3) * 0.06;
        armR.rotation.x = -Math.sin(t * 1.3) * 0.06;
        head.rotation.y = Math.sin(t * 0.5) * 0.2;
        break;
      }
      case 'crouch': {
        // スタート前の構え
        spine.rotation.x = 0.55;
        hips.position.y = 0.66;
        legL.rotation.x = -0.6;
        legR.rotation.x = 0.35;
        armL.rotation.x = 0.6;
        armR.rotation.x = -0.7;
        head.rotation.x = -0.35;
        break;
      }
      case 'run': {
        const amp = Math.min(1, this.speed / 7) * 0.95 + 0.08;
        this.phase += dt * (this.speed * 1.45 + 1);
        const s = Math.sin(this.phase);
        legL.rotation.x = s * amp;
        legR.rotation.x = -s * amp;
        armL.rotation.x = -s * amp * 1.1;
        armR.rotation.x = s * amp * 1.1;
        armL.rotation.z = 0.15;
        armR.rotation.z = -0.15;
        spine.rotation.x = 0.12 + 0.18 * amp;
        head.rotation.x = -0.1 - 0.1 * amp;
        hips.position.y = 0.76 + Math.abs(Math.cos(this.phase)) * 0.07 * amp;
        break;
      }
      case 'charge': {
        // 玉を持って構える
        hips.position.y = 0.72;
        legL.rotation.x = -0.15;
        legR.rotation.x = 0.15;
        spine.rotation.x = -0.1;
        armR.rotation.x = 0.4 + this.charge * 0.6;
        armL.rotation.x = -0.6;
        head.rotation.x = -0.45;
        break;
      }
      case 'throw': {
        const a = this.actionT;
        head.rotation.x = -0.5;
        if (a < 0.08) {
          armR.rotation.x = 0.9;
          hips.position.y = 0.7;
        } else if (a < 0.25) {
          const k = (a - 0.08) / 0.17;
          armR.rotation.x = 0.9 - k * 3.6;
          hips.position.y = 0.7 + k * 0.14;
        } else if (a < 0.55) {
          const k = (a - 0.25) / 0.3;
          armR.rotation.x = -2.7 + k * 2.7;
          hips.position.y = 0.84 - k * 0.06;
        } else {
          this.state = 'idleUp';
        }
        armL.rotation.x = -0.3;
        break;
      }
      case 'idleUp': {
        // 玉入れ中の待機(上を見上げる)
        head.rotation.x = -0.45;
        hips.position.y = 0.78 + Math.sin(t * 6) * 0.01;
        armL.rotation.x = -0.2;
        armR.rotation.x = 0.2 + Math.sin(t * 3) * 0.1;
        break;
      }
      case 'pull': {
        // 綱引き:後ろに体重をかける
        const lean = this.lean;
        hips.position.y = 0.64;
        hips.position.z = -0.1;
        spine.rotation.x = -lean;
        head.rotation.x = lean * 0.6;
        armL.rotation.x = -1.25 + lean * 0.9;
        armR.rotation.x = -1.25 + lean * 0.9;
        armL.rotation.z = -0.15;
        armR.rotation.z = 0.15;
        this.phase += dt * this.speed * 9;
        const st = Math.sin(this.phase) * Math.min(0.35, this.speed * 0.8);
        legL.rotation.x = -0.75 + st;
        legR.rotation.x = 0.25 - st;
        break;
      }
      case 'cheer': {
        const j = Math.abs(Math.sin(t * 7));
        hips.position.y = 0.78 + j * 0.18;
        armL.rotation.z = 2.5 + Math.sin(t * 14) * 0.3;
        armR.rotation.z = -2.5 - Math.sin(t * 14) * 0.3;
        legL.rotation.x = -j * 0.3;
        legR.rotation.x = -j * 0.3;
        head.rotation.x = -0.2;
        break;
      }
      case 'clap': {
        armL.rotation.x = -1.2;
        armR.rotation.x = -1.2;
        const c = Math.abs(Math.sin(t * 9)) * 0.35;
        armL.rotation.z = -0.35 + c;
        armR.rotation.z = 0.35 - c;
        hips.position.y = 0.78 + Math.abs(Math.sin(t * 4.5)) * 0.03;
        break;
      }
      case 'down': {
        // がっくり膝をつく
        hips.position.y = 0.42;
        legL.rotation.x = -1.5;
        legR.rotation.x = -1.5;
        spine.rotation.x = 0.5;
        head.rotation.x = 0.5;
        armL.rotation.x = -0.6;
        armR.rotation.x = -0.6;
        break;
      }
      case 'finish': {
        // ゴールで手を上げる
        const k = Math.min(1, this.actionT * 3);
        hips.position.y = 0.78 + Math.abs(Math.sin(t * 6)) * 0.05;
        armL.rotation.z = 2.7 * k;
        armR.rotation.z = -2.7 * k;
        break;
      }
      default:
        break;
    }

    if (this.tails) {
      const sway = this.state === 'run' ? 0.9 : 0.2;
      for (let i = 0; i < 2; i++) {
        this.tails[i].rotation.x = 0.5 * sway + Math.sin(t * 9 + i) * 0.15 * sway;
      }
    }
    if (this.marker) {
      this.marker.position.y = 2.2 + Math.sin(t * 4) * 0.08;
      this.marker.rotation.y += dt * 2;
    }
  }
}
