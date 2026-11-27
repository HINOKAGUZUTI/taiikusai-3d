import * as THREE from 'three';
import { Student } from '../character.js';
import { TEAM, other, rand, gauss, damp, clamp } from '../constants.js';
import { canvasTex } from '../world.js';

export const RIM_Y = 4.0;
export const RIM_R = 0.42;
export const BOTTOM_Y = 3.5;
export const BOTTOM_R = 0.3;
export const BALL_R = 0.07;
const GRAV = 9.8;
const TIME = 30;
const PITCH = 1.25; // 約72°
const CPU_SPEED_SIGMA = { mine: 0.12, rival: 0.1 };
const CPU_YAW_SIGMA = 0.05;

// 指定の仰角で target に届く初速
export function solveSpeed(from, target, pitch) {
  const D = Math.hypot(target.x - from.x, target.z - from.z);
  const h = target.y - from.y;
  const c = Math.cos(pitch);
  const denom = 2 * c * c * (D * Math.tan(pitch) - h);
  if (denom <= 0) return 12;
  return Math.sqrt((GRAV * D * D) / denom);
}

export function launchVel(yaw, pitch, speed, out = new THREE.Vector3()) {
  const h = Math.cos(pitch) * speed;
  return out.set(Math.sin(yaw) * h, Math.sin(pitch) * speed, Math.cos(yaw) * h);
}

// 1 ステップ分の玉の物理。basket に入ったら 'in' を返す
export function stepBall(b, dt, baskets) {
  const px = b.p.x;
  const py = b.p.y;
  const pz = b.p.z;
  b.v.y -= GRAV * dt;
  b.p.addScaledVector(b.v, dt);
  for (const k of baskets) {
    const dx = b.p.x - k.x;
    const dz = b.p.z - k.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.2) continue;
    // 上からリムの面を通過
    if (py >= RIM_Y && b.p.y < RIM_Y && b.v.y < 0) {
      const f = (py - RIM_Y) / (py - b.p.y);
      const cx = px + (b.p.x - px) * f - k.x;
      const cz = pz + (b.p.z - pz) * f - k.z;
      const cd = Math.hypot(cx, cz);
      if (cd < RIM_R - BALL_R * 0.4) return k;
      if (cd < RIM_R + BALL_R) {
        // リムに当たった
        if (cd < RIM_R && Math.random() < 0.5) return k;
        const nx = cx / (cd || 1);
        const nz = cz / (cd || 1);
        b.v.x = b.v.x * 0.3 + nx * 1.1;
        b.v.z = b.v.z * 0.3 + nz * 1.1;
        b.v.y = Math.abs(b.v.y) * 0.3;
        b.p.y = RIM_Y + 0.01;
        b.rim = true;
        continue;
      }
    }
    // 下からかごの底に当たる
    if (py < BOTTOM_Y && b.p.y >= BOTTOM_Y && d < BOTTOM_R + BALL_R) {
      b.p.y = BOTTOM_Y - 0.01;
      b.v.y = -Math.abs(b.v.y) * 0.3;
      b.v.x *= 0.5;
      b.v.z *= 0.5;
      continue;
    }
    // かごの側面
    if (b.p.y > BOTTOM_Y && b.p.y < RIM_Y) {
      const r = BOTTOM_R + ((b.p.y - BOTTOM_Y) / (RIM_Y - BOTTOM_Y)) * (RIM_R - BOTTOM_R);
      const pd = Math.hypot(px - k.x, pz - k.z);
      if (d < r + BALL_R && pd >= r + BALL_R - 0.02) {
        const nx = dx / (d || 1);
        const nz = dz / (d || 1);
        const vn = b.v.x * nx + b.v.z * nz;
        if (vn < 0) {
          b.v.x -= 1.5 * vn * nx;
          b.v.z -= 1.5 * vn * nz;
        }
        b.p.x = k.x + nx * (r + BALL_R);
        b.p.z = k.z + nz * (r + BALL_R);
      }
    }
  }
  if (b.p.y < BALL_R) {
    b.p.y = BALL_R;
    b.v.y = -b.v.y * 0.3;
    b.v.x *= 0.6;
    b.v.z *= 0.6;
    if (Math.abs(b.v.y) < 0.6) return 'ground';
  }
  return null;
}

const ballGeo = new THREE.SphereGeometry(BALL_R, 10, 8);

export class Tamaire {
  static info = {
    title: '玉入れ',
    sub: `${TIME}秒勝負`,
    howto: `
      <p>自分の組のかごに玉を投げ入れろ!</p>
      <p><b>マウス / 指を長押し</b>でパワーがたまり、<b>離すと投げる</b>。黄色い点線が玉の通り道。</p>
      <p>ねらいは <b>マウスの左右</b>(スマホは押したまま左右にドラッグ)、または <kbd>←</kbd><kbd>→</kbd>。<kbd>Space</kbd> 長押しでも投げられる。</p>
      <p class="small">得点: かごに入った玉 1 個につき 2 点</p>`,
  };

  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.done = new Promise((r) => (this.finish = r));
  }

  setup() {
    const g = this.g;
    const my = g.playerTeam;
    const op = other(my);
    g.scene.add(this.group);
    this.my = my;
    this.balls = [];
    this.ballMats = {
      red: new THREE.MeshLambertMaterial({ color: TEAM.red.color }),
      white: new THREE.MeshLambertMaterial({ color: 0xffffff }),
    };

    this.baskets = [
      this.makeBasket(my, -4.5),
      this.makeBasket(op, 4.5),
    ];
    this.byTeam = { [my]: this.baskets[0], [op]: this.baskets[1] };

    // 選手
    this.cpus = [];
    const place = (team, k, n, offset) => {
      const bk = this.byTeam[team];
      const th = offset + (k / n) * Math.PI * 2 + rand(-0.12, 0.12);
      const r = rand(2.1, 3.1);
      const st = new Student(team);
      st.root.position.set(bk.x + Math.cos(th) * r, 0, bk.z + Math.sin(th) * r);
      st.root.rotation.y = Math.atan2(bk.x - st.root.position.x, bk.z - st.root.position.z);
      st.set('idleUp');
      this.group.add(st.root);
      return st;
    };
    for (let k = 1; k < 8; k++) {
      this.cpus.push({ st: place(my, k, 8, Math.PI / 2), team: my, timer: rand(0.3, 1.5), pending: -1 });
    }
    for (let k = 0; k < 8; k++) {
      this.cpus.push({ st: place(op, k, 8, Math.PI / 8), team: op, timer: rand(0.3, 1.5), pending: -1 });
    }
    const pst = (this.player = new Student(my, { isPlayer: true }));
    const mb = this.byTeam[my];
    pst.root.position.set(mb.x, 0, mb.z + 2.5);
    pst.set('idleUp');
    if (pst.marker) pst.marker.visible = false; // 背中越しの視点なので目印は不要
    this.group.add(pst.root);
    this.baseYaw = Math.atan2(mb.x - pst.root.position.x, mb.z - pst.root.position.z);

    // 足元に転がる玉
    for (const bk of this.baskets) {
      for (let i = 0; i < 70; i++) {
        const th = Math.random() * Math.PI * 2;
        const r = rand(0.6, 3.8);
        this.addBall(bk.team, new THREE.Vector3(bk.x + Math.cos(th) * r, BALL_R, bk.z + Math.sin(th) * r), null, 'ground');
      }
    }

    // 弾道プレビュー
    const n = 48;
    this.preview = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)),
      new THREE.PointsMaterial({ color: 0xffe14a, size: 0.09, sizeAttenuation: true, depthTest: false, transparent: true }),
    );
    this.preview.renderOrder = 10;
    this.preview.visible = false;
    this.preview.frustumCulled = false;
    this.group.add(this.preview);

    this.state = 'intro';
    this.t = 0;
    this.left = TIME;
    this.aim = 0;
    this.charging = false;
    this.chargeT = 0;
    this.power = 0;
    this.cool = 0;
    this.myHits = 0;
    this.myThrows = 0;

    g.world.setFocus(0, 0);
    g.world.cheer = 0.3;
    this.camPos = new THREE.Vector3(0, 6, 14);
    g.camera.position.copy(this.camPos);
    this.look = new THREE.Vector3(0, 3, 0);

    g.ui.setEventHud(`
      <div class="ev-top">
        <div class="ev-title">玉入れ</div>
        <div class="timer"><span id="tm-time">${TIME}</span><small>秒</small></div>
      </div>
      <div class="tama-count">
        <div class="cnt red"><span class="tag red">紅組</span><b id="tm-red">0</b></div>
        <div class="cnt white"><span class="tag white">白組</span><b id="tm-white">0</b></div>
      </div>
      <div class="gauge"><div class="fill" id="tm-gauge"></div><div class="mark"></div><span>パワー</span></div>
      <div class="hint">長押しでためて、離して投げる!</div>`);
    this.el = {
      time: document.getElementById('tm-time'),
      red: document.getElementById('tm-red'),
      white: document.getElementById('tm-white'),
      gauge: document.getElementById('tm-gauge'),
    };
  }

  makeBasket(team, x) {
    const bk = { team, x, z: 0, count: 0 };
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, BOTTOM_Y, 10), new THREE.MeshLambertMaterial({ color: 0xc9a46a }));
    pole.position.set(x, BOTTOM_Y / 2, 0);
    pole.castShadow = true;
    this.group.add(pole);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.15, 12), new THREE.MeshLambertMaterial({ color: 0x777777 }));
    base.position.set(x, 0.075, 0);
    this.group.add(base);
    const net = canvasTex(128, 64, (g2, w, h) => {
      g2.clearRect(0, 0, w, h);
      g2.strokeStyle = team === 'red' ? '#ffd2cc' : '#ffffff';
      g2.lineWidth = 2;
      for (let i = -h; i < w; i += 10) {
        g2.beginPath();
        g2.moveTo(i, 0);
        g2.lineTo(i + h, h);
        g2.moveTo(i + h, 0);
        g2.lineTo(i, h);
        g2.stroke();
      }
    });
    net.wrapS = THREE.RepeatWrapping;
    net.repeat.set(2, 1);
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(RIM_R, BOTTOM_R, RIM_Y - BOTTOM_Y, 24, 1, true),
      new THREE.MeshLambertMaterial({ map: net, transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 }),
    );
    basket.position.set(x, (RIM_Y + BOTTOM_Y) / 2, 0);
    this.group.add(basket);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(BOTTOM_R, 20), basket.material);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(x, BOTTOM_Y, 0);
    this.group.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(RIM_R, 0.025, 8, 32), new THREE.MeshLambertMaterial({ color: team === 'red' ? TEAM.red.color : 0xf0f0f0 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, RIM_Y, 0);
    rim.castShadow = true;
    this.group.add(rim);
    return bk;
  }

  addBall(team, p, v, state = 'air') {
    const mesh = new THREE.Mesh(ballGeo, this.ballMats[team]);
    mesh.castShadow = true;
    mesh.position.copy(p);
    this.group.add(mesh);
    const b = { team, mesh, p: p.clone(), v: v ? v.clone() : new THREE.Vector3(), state };
    this.balls.push(b);
    if (this.balls.length > 520) {
      const i = this.balls.findIndex((x) => x.state === 'ground');
      if (i >= 0) {
        this.group.remove(this.balls[i].mesh);
        this.balls.splice(i, 1);
      }
    }
    return b;
  }

  sinkInto(b, bk) {
    b.state = 'basket';
    b.basket = bk;
    bk.count++;
    const th = Math.random() * Math.PI * 2;
    const r = Math.random() * 0.22;
    const lvl = Math.min(0.38, bk.count * 0.004);
    b.p.set(bk.x + Math.cos(th) * r, BOTTOM_Y + BALL_R + lvl + Math.random() * 0.05, bk.z + Math.sin(th) * r);
    b.mesh.position.copy(b.p);
  }

  releasePoint(st) {
    const yaw = st.root.rotation.y;
    const p = st.root.position;
    return new THREE.Vector3(p.x + Math.sin(yaw) * 0.25, 1.6, p.z + Math.cos(yaw) * 0.25);
  }

  playerVel(power) {
    const bk = this.byTeam[this.my];
    const from = this.releasePoint(this.player);
    const ideal = solveSpeed(from, new THREE.Vector3(bk.x, RIM_Y - 0.02, bk.z), PITCH);
    return launchVel(this.baseYaw + this.aim, PITCH, ideal * (0.9 + 0.2 * power));
  }

  async start() {
    await this.g.countdown();
    this.state = 'play';
    this.t = 0;
    this.g.world.cheer = 0.8;
    this.g.audio.setCrowd(0.9);
  }

  handlePlayer(dt) {
    const { input } = this.g;
    const ptr = input.pointer;
    // ねらい
    if (input.held.has('ArrowLeft') || input.held.has('KeyA')) this.aim += 0.7 * dt;
    if (input.held.has('ArrowRight') || input.held.has('KeyD')) this.aim -= 0.7 * dt;
    if (ptr.type === 'mouse' && ptr.moved) {
      this.aim = -ptr.nx * 0.4;
      ptr.moved = false;
    } else if (ptr.type !== 'mouse' && ptr.down) {
      this.aim = -(ptr.nx - ptr.startNx) * 0.8;
    }
    this.aim = clamp(this.aim, -0.5, 0.5);
    this.player.root.rotation.y = this.baseYaw + this.aim;

    const startCharge = input.pointerPressed || input.pressed.includes('Space');
    const release = (input.pointerReleased && this.charging && this.chargeBy === 'ptr') ||
      (input.released.includes('Space') && this.charging && this.chargeBy === 'key');
    this.cool -= dt;
    if (startCharge && !this.charging && this.state === 'play') {
      this.charging = true;
      this.chargeBy = input.pointerPressed ? 'ptr' : 'key';
      this.chargeT = 0;
    }
    if (this.charging) {
      this.chargeT += dt;
      this.power = 0.5 - 0.5 * Math.cos((this.chargeT * Math.PI * 2) / 1.6);
      this.player.set('charge');
      this.player.charge = this.power;
    }
    if (release && this.charging) {
      this.charging = false;
      if (this.state === 'play' && this.cool <= 0) {
        const v = this.playerVel(this.power);
        const b = this.addBall(this.my, this.releasePoint(this.player), v);
        b.byPlayer = true;
        this.myThrows++;
        this.player.throwNow();
        this.cool = 0.25;
      } else {
        this.player.set('idleUp');
      }
    }
    if (this.state !== 'play' && this.charging) {
      this.charging = false;
      this.player.set('idleUp');
    }
    this.el.gauge.style.height = `${(this.charging ? this.power : 0) * 100}%`;

    // 弾道プレビュー
    this.preview.visible = this.charging;
    if (this.charging) {
      const pos = this.preview.geometry.attributes.position;
      const p = this.releasePoint(this.player);
      const v = this.playerVel(this.power);
      const h = 0.03;
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(i, p.x, p.y, p.z);
        if (p.y > 0) {
          v.y -= GRAV * h;
          p.addScaledVector(v, h);
        }
      }
      pos.needsUpdate = true;
    }
  }

  update(dt) {
    const g = this.g;
    if (this.state === 'play') {
      this.t += dt;
      this.left = Math.max(0, TIME - this.t);
      if (this.left <= 0) {
        this.state = 'ending';
        this.endT = 0;
        g.audio.whistle(1.0);
        g.ui.bigText('そこまで!', 1200);
        g.world.cheer = 0.4;
        for (const c of this.cpus) c.st.set('idle');
        this.player.set('idle');
      }
    }
    this.handlePlayer(dt);

    // CPU
    if (this.state === 'play') {
      for (const c of this.cpus) {
        c.timer -= dt;
        if (c.timer <= 0) {
          c.timer = rand(0.9, 1.6);
          c.st.throwNow();
          c.pending = 0.16;
        }
        if (c.pending > 0) {
          c.pending -= dt;
          if (c.pending <= 0) {
            const bk = this.byTeam[c.team];
            const from = this.releasePoint(c.st);
            const pitch = rand(1.18, 1.32);
            const ideal = solveSpeed(from, new THREE.Vector3(bk.x, RIM_Y - 0.02, bk.z), pitch);
            const sig = c.team === this.my ? CPU_SPEED_SIGMA.mine : CPU_SPEED_SIGMA.rival;
            const yaw = c.st.root.rotation.y + gauss() * CPU_YAW_SIGMA;
            this.addBall(c.team, from, launchVel(yaw, pitch, ideal * (1 + gauss() * sig)));
          }
        }
      }
    }
    for (const c of this.cpus) c.st.update(dt);
    this.player.update(dt);

    // 玉の物理
    for (const b of this.balls) {
      if (b.state !== 'air') continue;
      const sub = 3;
      for (let s = 0; s < sub; s++) {
        const r = stepBall(b, dt / sub, b.noBasket ? [] : this.baskets);
        if (r === 'ground') {
          b.state = 'ground';
          break;
        }
        if (r && r !== 'ground') {
          this.sinkInto(b, r);
          if (b.byPlayer && r.team === this.my) {
            this.myHits++;
            g.audio.pop();
            g.ui.popText('ナイス!', 'good');
          }
          break;
        }
      }
      b.mesh.position.copy(b.p);
    }

    if (this.state === 'ending') {
      this.endT += dt;
      if (this.endT > 2.2 && !this.balls.some((b) => b.state === 'air')) this.beginCount();
    }
    if (this.state === 'count') this.updateCount(dt);

    // HUD
    const red = this.state === 'count' || this.state === 'done' ? this.counted.red : this.baskets.find((b) => b.team === 'red').count;
    const white = this.state === 'count' || this.state === 'done' ? this.counted.white : this.baskets.find((b) => b.team === 'white').count;
    this.el.red.textContent = red;
    this.el.white.textContent = white;
    this.el.time.textContent = Math.ceil(this.left);

    // カメラ
    const cam = g.camera;
    const p = this.player.root.position;
    const yaw = this.player.root.rotation.y;
    if (this.state === 'count' || this.state === 'done') {
      this.camPos.set(0, 5.5, 11);
      this.look.lerp(new THREE.Vector3(0, 3.6, 0), 1 - Math.exp(-3 * dt));
    } else {
      // 肩越し(右後ろ・少し高め)から見て、弾道の弧が見えるようにする
      const rx = -Math.cos(yaw);
      const rz = Math.sin(yaw);
      this.camPos.set(p.x - Math.sin(yaw) * 3.6 + rx * 1.3, 2.9, p.z - Math.cos(yaw) * 3.6 + rz * 1.3);
      this.look.lerp(new THREE.Vector3(p.x + Math.sin(yaw) * 2.5, 3.3, p.z + Math.cos(yaw) * 2.5), 1 - Math.exp(-8 * dt));
    }
    cam.position.x = damp(cam.position.x, this.camPos.x, 4, dt);
    cam.position.y = damp(cam.position.y, this.camPos.y, 4, dt);
    cam.position.z = damp(cam.position.z, this.camPos.z, 4, dt);
    cam.lookAt(this.look);
  }

  // 「ひとーつ、ふたーつ…」と玉を投げ上げて数える
  beginCount() {
    this.state = 'count';
    this.counted = { red: 0, white: 0 };
    this.countT = 0;
    this.countNext = 0.6;
    this.countStep = 0;
    for (const c of this.cpus) c.st.set('idle');
    this.g.ui.bigText('かぞえます!', 1100);
  }

  updateCount(dt) {
    const g = this.g;
    this.countT += dt;
    if (this.countT >= this.countNext) {
      const interval = Math.max(0.06, 0.32 - this.countStep * 0.018);
      this.countNext = this.countT + interval;
      let any = false;
      for (const bk of this.baskets) {
        if (this.counted[bk.team] < bk.count) {
          this.counted[bk.team]++;
          any = true;
          const b = this.balls.find((x) => x.state === 'basket' && x.basket === bk);
          if (b) {
            b.state = 'air';
            b.v.set(rand(-0.4, 0.4), rand(3, 4), rand(0.8, 1.6));
            b.p.y = RIM_Y + 0.1;
            b.basket = null;
            b.noBasket = true;
          }
        }
      }
      if (any) {
        this.countStep++;
        g.audio.tone(500 + this.countStep * 8, 0.06, { type: 'square', vol: 0.08 });
      } else if (!this.countFinished) {
        this.countFinished = true;
        const mine = this.counted[this.my];
        const theirs = this.counted[other(this.my)];
        g.ui.bigText(mine > theirs ? `${TEAM[this.my].name}の勝ち!` : mine < theirs ? `${TEAM[other(this.my)].name}の勝ち…` : '引き分け!', 1500, mine > theirs ? 'gold' : '');
        if (mine > theirs) g.audio.fanfare();
        g.audio.cheer(2.5, 0.5);
        g.world.cheer = 0.9;
        for (const c of this.cpus) c.st.set(this.counted[c.team] >= this.counted[other(c.team)] ? 'cheer' : 'idle');
        this.player.set(mine >= theirs ? 'cheer' : 'idle');
        setTimeout(() => {
          this.state = 'done';
          g.world.cheer = 0.3;
          g.audio.setCrowd(0.3);
          this.finish();
        }, 1800);
      }
    }
  }

  get result() {
    const pts = { red: this.counted.red * 2, white: this.counted.white * 2 };
    const my = this.my;
    const op = other(my);
    const rate = this.myThrows ? Math.round((this.myHits / this.myThrows) * 100) : 0;
    return {
      points: pts,
      html: `<h2>玉入れ 結果</h2>
        <p class="lead">${this.counted[my] > this.counted[op] ? '玉入れは勝利!' : this.counted[my] < this.counted[op] ? '玉入れは負け…' : '玉入れは引き分け'}</p>
        <table class="res">
          <tr><td><span class="tag red">紅組</span></td><td>${this.counted.red} 個</td><td>+${pts.red}</td></tr>
          <tr><td><span class="tag white">白組</span></td><td>${this.counted.white} 個</td><td>+${pts.white}</td></tr>
        </table>
        <p class="small">あなたの成績: ${this.myThrows} 投 ${this.myHits} 入(成功率 ${rate}%)</p>`,
    };
  }

  dispose() {
    this.g.scene.remove(this.group);
  }
}
