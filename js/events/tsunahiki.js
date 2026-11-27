import * as THREE from 'three';
import { Student } from '../character.js';
import { TEAM, other, rand, damp } from '../constants.js';
import { canvasTex } from '../world.js';

const TIME = 30;
const WIN = 3; // 中心の印がこの距離動いたら勝ち
const BEAT = 0.8; // 「オーエス」のテンポ(秒)
const N = 8;

export class Tsunahiki {
  static info = {
    title: '綱引き',
    sub: '最終決戦',
    howto: `
      <p>「オー・エス!」のリズムに合わせて綱を引け!</p>
      <p>縮んでくる輪が<b>まん中の輪に重なった瞬間</b>に <kbd>Space</kbd>(またはクリック / タップ)。</p>
      <p class="small">タイミングが合うほど強く引ける(PERFECT > GOOD)。連続成功でコンボが伸びる。でたらめに連打するとリズムが乱れて逆効果。</p>
      <p class="small">綱の赤い印を自陣の線(${WIN}m)まで引き込めば勝ち。${TIME}秒たったら印のある側の勝ち。勝つと 80 点。</p>`,
  };

  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.done = new Promise((r) => (this.finish = r));
  }

  setup() {
    const g = this.g;
    const my = (this.my = g.playerTeam);
    const op = (this.op = other(my));
    g.scene.add(this.group);

    // 地面の線
    const lineMat = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -3 });
    for (const x of [-WIN, 0, WIN]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 5), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.02, 0);
      this.group.add(m);
    }

    // 綱
    const ropeTex = canvasTex(256, 32, (c, w, h) => {
      c.fillStyle = '#d8c08a';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#a68a52';
      c.lineWidth = 6;
      for (let x = -h; x < w + h; x += 16) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x + h, h);
        c.stroke();
      }
    });
    ropeTex.wrapS = THREE.RepeatWrapping;
    ropeTex.repeat.set(40, 1);
    const rope = (this.rope = new THREE.Group());
    const ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 26, 10), new THREE.MeshLambertMaterial({ map: ropeTex }));
    ropeMesh.rotation.z = Math.PI / 2;
    ropeMesh.castShadow = true;
    rope.add(ropeMesh);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.03), new THREE.MeshLambertMaterial({ color: 0xff2a2a }));
    mark.position.y = -0.22;
    rope.add(mark);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mark.material);
    rope.add(knot);
    rope.position.y = 0.82;
    this.group.add(rope);

    // 選手(自分の組は左 = -x 側)
    this.members = [];
    for (const team of [my, op]) {
      const side = team === my ? -1 : 1;
      for (let i = 0; i < N; i++) {
        const isPlayer = team === my && i === 0;
        const st = new Student(team, { isPlayer });
        st.root.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        st.set('pull');
        st.lean = 0.35;
        this.group.add(st.root);
        this.members.push({
          st, team, side, isPlayer,
          off: side * (1.9 + i * 0.85),
          z: (i % 2 ? 0.32 : -0.32) * (side < 0 ? 1 : -1),
          jitter: rand(0, 10),
        });
      }
    }
    this.player = this.members.find((m) => m.isPlayer);

    this.state = 'intro';
    this.t = 0;
    this.s = 0; // 綱の位置(マイナスが自分側)
    this.vel = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.stats = { perfect: 0, good: 0, miss: 0 };
    this.usedBeat = -1;
    this.surge = 0;
    this.nextSurge = rand(5, 8);
    this.punch = 0;
    this.shake = 0;
    this.lastTick = -1;

    g.world.setFocus(0, 0);
    g.world.cheer = 0.4;
    this.look = new THREE.Vector3(0, 1, 0);
    g.camera.position.set(-6, 4, 12);

    g.ui.setEventHud(`
      <div class="ev-top">
        <div class="ev-title">綱引き</div>
        <div class="timer"><span id="tn-time">${TIME}</span><small>秒</small></div>
      </div>
      <div class="rope-bar">
        <div class="side mine ${my}">${TEAM[my].name}</div>
        <div class="bar"><div class="zone l"></div><div class="zone r"></div><div class="center"></div><div class="knot" id="tn-knot"></div></div>
        <div class="side theirs ${op}">${TEAM[op].name}</div>
      </div>
      <div class="beat"><div class="target"></div><div class="ring" id="tn-ring"></div><div class="chant" id="tn-chant">オー</div></div>
      <div class="combo" id="tn-combo"></div>
      <div class="surge hidden" id="tn-surge">相手の猛攻!</div>`);
    this.el = {
      time: document.getElementById('tn-time'),
      knot: document.getElementById('tn-knot'),
      ring: document.getElementById('tn-ring'),
      chant: document.getElementById('tn-chant'),
      combo: document.getElementById('tn-combo'),
      surge: document.getElementById('tn-surge'),
    };
  }

  touch() {
    return `<button class="tbtn pull" data-key="TouchPull">引く!</button>`;
  }

  async start() {
    await this.g.countdown();
    this.state = 'play';
    this.t = 0;
    this.g.world.cheer = 0.9;
    this.g.audio.setCrowd(1);
  }

  judge() {
    const { ui, audio } = this.g;
    const idx = Math.round(this.t / BEAT);
    const delta = this.t - idx * BEAT;
    if (idx === 0) return;
    if (idx === this.usedBeat) {
      // 1 拍に 2 回以上 = 連打
      this.vel += 0.12;
      this.combo = 0;
      ui.popText('リズムが乱れた!', 'bad');
      audio.bad();
      return;
    }
    this.usedBeat = idx;
    const ad = Math.abs(delta);
    let imp;
    if (ad < 0.075) {
      imp = 0.85;
      this.combo++;
      this.stats.perfect++;
      ui.popText('PERFECT!', 'perfect');
      audio.good();
      this.punch = 1;
      this.shake = 0.12;
    } else if (ad < 0.17) {
      imp = 0.5;
      this.combo++;
      this.stats.good++;
      ui.popText('GOOD', 'good');
      audio.step();
      this.punch = 0.6;
    } else {
      imp = 0.06;
      this.combo = 0;
      this.stats.miss++;
      ui.popText('MISS', 'bad');
    }
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const mult = 1 + Math.min(0.5, this.combo * 0.04);
    // 相手の猛攻中に PERFECT で耐えると少しボーナス
    if (this.surge > 0 && ad < 0.075) imp += 0.25;
    this.vel -= imp * mult;
  }

  update(dt) {
    const g = this.g;
    const { input } = g;

    if (this.state === 'play') {
      this.t += dt;
      const pulls = input.pressed.filter((c) => c === 'Space' || c === 'TouchPull' || c === 'Enter').length + (input.pointerPressed ? 1 : 0);
      for (let i = 0; i < pulls; i++) this.judge();

      // 拍の音と掛け声
      const ph = this.t / BEAT;
      const fl = Math.floor(ph);
      if (fl !== this.lastTick) {
        this.lastTick = fl;
        g.audio.drum(fl % 2 === 0);
        this.el.chant.textContent = 'エス!';
        this.el.chant.classList.remove('hit');
        void this.el.chant.offsetWidth;
        this.el.chant.classList.add('hit');
      }
      if (ph - fl > 0.45 && this.el.chant.textContent !== 'オー') this.el.chant.textContent = 'オー';

      // 相手の猛攻
      this.nextSurge -= dt;
      if (this.nextSurge <= 0) {
        this.surge = 1.6;
        this.nextSurge = rand(6, 9);
        this.el.surge.classList.remove('hidden');
        g.audio.cheer(1.2, 0.25);
      }
      if (this.surge > 0) {
        this.surge -= dt;
        if (this.surge <= 0) this.el.surge.classList.add('hidden');
      }

      const team = 0.35;
      const rival = 0.72 + 0.15 * Math.sin(this.t * 0.9) + (this.surge > 0 ? 0.9 : 0);
      this.vel += (rival - team) * dt;
      this.vel -= this.vel * 2.6 * dt;
      this.s += this.vel * dt;

      let end = null;
      if (this.s <= -WIN) end = 'win';
      else if (this.s >= WIN) end = 'lose';
      else if (this.t >= TIME) end = this.s < -0.05 ? 'win' : this.s > 0.05 ? 'lose' : 'draw';
      if (end) this.end(end);
    } else if (this.state === 'over') {
      this.vel -= this.vel * 3 * dt;
      this.s += this.vel * dt;
    }

    // 輪(ビートガイド)
    if (this.state === 'play') {
      const ph = (this.t / BEAT) % 1;
      const sc = 1 + (1 - ph) * 1.6;
      this.el.ring.style.transform = `translate(-50%,-50%) scale(${sc})`;
      this.el.ring.style.opacity = String(0.35 + ph * 0.65);
      this.el.time.textContent = Math.max(0, Math.ceil(TIME - this.t));
      this.el.combo.textContent = this.combo >= 2 ? `${this.combo} COMBO` : '';
    }
    this.el.knot.style.left = `${50 + (this.s / WIN) * 50}%`;

    // 綱と選手
    this.punch = Math.max(0, this.punch - dt * 3);
    this.rope.position.x = this.s;
    const speed = Math.abs(this.vel);
    for (const m of this.members) {
      const st = m.st;
      st.root.position.set(this.s + m.off, 0, m.z);
      if (st.state === 'pull') {
        const mine = m.team === this.my;
        const base = 0.38 + Math.sin(this.t * 3 + m.jitter) * 0.04;
        st.lean = base + (mine ? this.punch * 0.25 : this.surge > 0 ? 0.2 : 0);
        st.speed = speed;
      }
      st.update(dt);
    }

    // カメラ
    const cam = g.camera;
    this.shake = Math.max(0, this.shake - dt);
    const sx = (Math.random() - 0.5) * this.shake * 0.6;
    const sy = (Math.random() - 0.5) * this.shake * 0.6;
    cam.position.x = damp(cam.position.x, this.s * 0.6 - 1 + sx, 3, dt);
    cam.position.y = damp(cam.position.y, 3.6 + sy, 3, dt);
    cam.position.z = damp(cam.position.z, 10.5, 3, dt);
    this.look.lerp(new THREE.Vector3(this.s * 0.6 - 1, 0.9, 0), 1 - Math.exp(-4 * dt));
    cam.lookAt(this.look);
  }

  end(outcome) {
    const g = this.g;
    this.state = 'over';
    this.outcome = outcome;
    this.el.surge.classList.add('hidden');
    g.audio.whistle(0.9);
    for (const m of this.members) {
      const won = outcome === 'draw' ? false : (m.team === this.my) === (outcome === 'win');
      m.st.set(outcome === 'draw' ? 'idle' : won ? 'cheer' : 'down');
    }
    if (outcome === 'win') {
      g.ui.bigText('勝った!!', 1600, 'gold');
      g.audio.fanfare();
      g.audio.cheer(3, 0.6);
    } else if (outcome === 'lose') {
      g.ui.bigText('負けた…', 1600);
      g.audio.cheer(2, 0.3);
    } else {
      g.ui.bigText('引き分け!', 1600);
    }
    g.world.cheer = 1;
    setTimeout(() => {
      g.audio.setCrowd(0.3);
      g.world.cheer = 0.4;
      this.finish();
    }, 2200);
  }

  get result() {
    const pts = { red: 0, white: 0 };
    if (this.outcome === 'win') pts[this.my] = 80;
    else if (this.outcome === 'lose') pts[this.op] = 80;
    else {
      pts.red = 40;
      pts.white = 40;
    }
    const lead = this.outcome === 'win' ? '綱引き勝利! 力を合わせた!' : this.outcome === 'lose' ? '綱引きは負け… 相手が一枚上手' : '綱引きは引き分け';
    return {
      points: pts,
      html: `<h2>綱引き 結果</h2><p class="lead">${lead}</p>
        <table class="res">
          <tr><td>PERFECT</td><td>${this.stats.perfect}</td></tr>
          <tr><td>GOOD</td><td>${this.stats.good}</td></tr>
          <tr><td>MISS</td><td>${this.stats.miss}</td></tr>
          <tr><td>最大コンボ</td><td>${this.maxCombo}</td></tr>
        </table>
        <p class="gain"><span class="tag red">紅組</span> +${pts.red}  <span class="tag white">白組</span> +${pts.white}</p>`,
    };
  }

  dispose() {
    this.g.scene.remove(this.group);
  }
}
