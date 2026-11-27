import * as THREE from 'three';
import { Student } from '../character.js';
import { other, rand } from '../constants.js';

// 閉会式(表彰台・トロフィー・紙吹雪)
export class Ceremony {
  constructor(game, winner) {
    this.g = game;
    this.winner = winner; // 'red' | 'white' | null(引き分け)
    this.group = new THREE.Group();
  }

  setup() {
    const g = this.g;
    g.scene.add(this.group);
    const my = g.playerTeam;
    const C = (this.center = new THREE.Vector3(0, 0, -4));

    const stage = new THREE.Mesh(new THREE.BoxGeometry(8, 0.9, 3.2), new THREE.MeshLambertMaterial({ color: 0xe9e2d3 }));
    stage.position.set(C.x, 0.45, C.z);
    stage.castShadow = stage.receiveShadow = true;
    this.group.add(stage);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(8.05, 0.5, 3.25), new THREE.MeshLambertMaterial({ color: 0xd8342c }));
    skirt.position.set(C.x, 0.35, C.z);
    this.group.add(skirt);

    // トロフィー
    const gold = new THREE.MeshPhongMaterial({ color: 0xffc93c, specular: 0xfff4c0, shininess: 90, emissive: 0x5a3a00 });
    const prof = [
      [0, 0], [0.32, 0], [0.32, 0.08], [0.12, 0.14], [0.08, 0.4], [0.1, 0.48], [0.38, 0.62], [0.42, 1.0], [0.4, 1.02], [0.34, 0.66], [0.0, 0.56],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const cup = (this.cup = new THREE.Group());
    const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), gold);
    body.castShadow = true;
    cup.add(body);
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 16, Math.PI), gold);
      h.position.set(0.42 * s, 0.8, 0);
      h.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      cup.add(h);
    }
    cup.position.set(C.x, 0.9, C.z + 0.6);
    this.group.add(cup);

    // 選手
    this.students = [];
    const top = this.winner || my;
    const bottom = this.winner ? other(this.winner) : other(my);
    for (let i = 0; i < 8; i++) {
      const st = new Student(top, { isPlayer: top === my && i === 3 });
      st.root.position.set(C.x - 3.2 + i * 0.92, 0.9, C.z - 0.6 + (i % 2) * 0.3);
      st.set(this.winner ? 'cheer' : 'clap');
      st.t = i * 0.37;
      this.group.add(st.root);
      this.students.push(st);
    }
    for (let i = 0; i < 8; i++) {
      const st = new Student(bottom, { isPlayer: bottom === my && i === 3 });
      st.root.position.set(C.x - 3.5 + i * 1.0, 0, C.z + 3.2 + (i % 2) * 0.4);
      st.root.rotation.y = Math.PI;
      st.set(this.winner ? 'clap' : 'cheer');
      st.t = i * 0.41;
      this.group.add(st.root);
      this.students.push(st);
    }

    // 紙吹雪
    const n = 600;
    const geo = new THREE.PlaneGeometry(0.12, 0.07);
    this.confetti = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
    this.flakes = [];
    const cols = [0xff4d4d, 0xffd84d, 0x4da6ff, 0x5bd16b, 0xff8de0, 0xffffff, 0xffa64d];
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      this.flakes.push({
        p: new THREE.Vector3(C.x + rand(-9, 9), rand(0, 14), C.z + rand(-6, 8)),
        r: new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)),
        w: new THREE.Vector3(rand(-4, 4), rand(-4, 4), rand(-4, 4)),
        f: rand(0.6, 1.3),
        ph: rand(0, 6),
      });
      this.confetti.setColorAt(i, c.set(cols[i % cols.length]));
    }
    this.confetti.frustumCulled = false;
    this.group.add(this.confetti);
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.one = new THREE.Vector3(1, 1, 1);

    this.t = 0;
    g.world.setFocus(C.x, C.z);
    g.world.cheer = 1;
  }

  update(dt) {
    this.t += dt;
    for (const s of this.students) s.update(dt);
    this.cup.rotation.y += dt * 0.8;
    const C = this.center;
    this.flakes.forEach((f, i) => {
      f.p.y -= f.f * dt;
      f.p.x += Math.sin(this.t * 1.3 + f.ph) * 0.4 * dt;
      if (f.p.y < 0.02) f.p.y = rand(10, 14);
      f.r.x += f.w.x * dt;
      f.r.y += f.w.y * dt;
      f.r.z += f.w.z * dt;
      this.q.setFromEuler(f.r);
      this.m.compose(f.p, this.q, this.one);
      this.confetti.setMatrixAt(i, this.m);
    });
    this.confetti.instanceMatrix.needsUpdate = true;
    const a = Math.sin(this.t * 0.25) * 0.7;
    const cam = this.g.camera;
    cam.position.set(C.x + Math.sin(a) * 11, 3.6, C.z + Math.cos(a) * 11);
    cam.lookAt(C.x, 1.6, C.z);
  }

  dispose() {
    this.g.scene.remove(this.group);
  }
}
