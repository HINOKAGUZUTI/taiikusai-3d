import * as THREE from 'three';
import { Student } from '../character.js';
import { TEAM, TRACK, NAMES, other, rand, shuffle, damp, sleep } from '../constants.js';

const LEFT = new Set(['ArrowLeft', 'KeyA', 'KeyF', 'TouchL']);
const RIGHT = new Set(['ArrowRight', 'KeyD', 'KeyJ', 'TouchR']);
const POINTS = [40, 30, 20, 10];
const DIST = TRACK.finishX - TRACK.startX;

export class Sprint {
  static info = {
    title: '徒競走',
    sub: `${DIST}m走`,
    howto: `
      <p><kbd>←</kbd><kbd>→</kbd>(または <kbd>A</kbd><kbd>D</kbd>)を<b>交互に</b>連打して走れ!</p>
      <p>スマホは画面下の <b>左・右</b> ボタンを交互にタップ。</p>
      <p class="small">同じボタンを続けて押すとつまずく。「ドン!」の前に押すとフライング。</p>
      <p class="small">順位の得点が組に入る: 1位 40点 / 2位 30点 / 3位 20点 / 4位 10点</p>`,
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
    const names = shuffle(NAMES);
    const teams = [op, my, op, my];
    const cpuSpeeds = shuffle([8.9, 8.25, 7.6]);
    let ci = 0;
    this.runners = teams.map((team, lane) => {
      const isPlayer = lane === 1;
      const st = new Student(team, { isPlayer });
      const z = TRACK.R + TRACK.laneW * (lane + 0.5);
      st.root.position.set(TRACK.startX - 0.4, 0, z);
      st.root.rotation.y = Math.PI / 2;
      st.set('idle');
      this.group.add(st.root);
      return {
        st, lane, team, isPlayer, z,
        name: isPlayer ? 'あなた' : names[lane],
        x: TRACK.startX - 0.4,
        v: 0,
        vmax: isPlayer ? 0 : cpuSpeeds[ci++] + rand(-0.2, 0.2),
        react: rand(0.12, 0.26),
        time: null,
      };
    });
    this.player = this.runners[1];

    // ゴールテープ
    const zA = TRACK.R - 0.3;
    const zB = TRACK.R + TRACK.lanes * TRACK.laneW + 0.3;
    const postMat = new THREE.MeshLambertMaterial({ color: 0xdddddd });
    for (const z of [zA, zB]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 8), postMat);
      p.position.set(TRACK.finishX, 0.65, z);
      this.group.add(p);
    }
    this.tape = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, zB - zA), new THREE.MeshLambertMaterial({ color: 0xff4a6a }));
    this.tape.position.set(TRACK.finishX, 1.15, (zA + zB) / 2);
    this.group.add(this.tape);
    this.tapeBroken = 0;

    // スタート係
    this.starter = new Student(null);
    this.starter.root.position.set(TRACK.startX - 3, 0, TRACK.R - 2.2);
    this.starter.root.rotation.y = 0.4;
    this.group.add(this.starter.root);

    this.state = 'intro';
    this.t = 0;
    this.lastFoot = null;
    this.places = [];
    this.flying = false;
    this.freeze = 0;
    this.endTimer = null;

    g.world.setFocus(0, TRACK.R);
    g.world.cheer = 0.25;
    const cam = g.camera;
    cam.position.set(TRACK.startX + 7, 1.6, this.player.z + 6);
    this.look = new THREE.Vector3(TRACK.startX, 0.9, this.player.z);
    this.camMode = 'start';

    g.ui.setEventHud(`
      <div class="ev-top">
        <div class="ev-title">徒競走 ${DIST}m</div>
        <div class="timer"><span id="sp-time">0.00</span><small>秒</small></div>
      </div>
      <div class="race-bar">
        ${this.runners.map((r, i) => `<div class="lane"><span class="dot ${r.team} ${r.isPlayer ? 'me' : ''}" id="sp-dot${i}"></span></div>`).join('')}
        <div class="goal">GOAL</div>
      </div>
      <div class="speed"><span id="sp-speed">0</span> km/h</div>
      <div class="hint">← → を<b>交互に</b>連打!</div>`);
    this.dots = this.runners.map((_, i) => document.getElementById(`sp-dot${i}`));
    this.timeEl = document.getElementById('sp-time');
    this.speedEl = document.getElementById('sp-speed');
  }

  touch() {
    return `<button class="tbtn left" data-key="TouchL">左</button><button class="tbtn right" data-key="TouchR">右</button>`;
  }

  async start() {
    const { ui, audio } = this.g;
    this.camMode = 'start';
    for (const r of this.runners) r.st.set('idle');
    await ui.bigText('位置について', 1300);
    for (const r of this.runners) {
      r.x = TRACK.startX - 0.4;
      r.st.set('crouch');
    }
    this.state = 'set';
    await ui.bigText('よーい…', 900);
    await sleep(rand(300, 1300));
    audio.pistol();
    this.g.world.cheer = 0.9;
    audio.setCrowd(1);
    ui.bigText('ドン!', 700, 'go');
    this.state = 'race';
    this.t = 0;
    this.camMode = 'follow';
    if (this.flying) {
      this.freeze = 0.9;
      ui.popText('フライング! 出遅れた…', 'bad');
      audio.bad();
    }
    for (const r of this.runners) r.st.set('run');
  }

  readInput() {
    const presses = this.g.input.pressed;
    const p = this.player;
    for (const code of presses) {
      let foot = null;
      if (LEFT.has(code)) foot = 'L';
      else if (RIGHT.has(code)) foot = 'R';
      if (!foot) continue;
      if (this.state === 'set') {
        this.flying = true;
        continue;
      }
      if (this.state !== 'race' || p.time !== null || this.freeze > 0) continue;
      if (foot === this.lastFoot) {
        p.v *= 0.82;
        this.g.ui.popText('つまずいた!', 'bad');
      } else {
        const boost = this.t < 0.35 && this.lastFoot === null ? 2.2 : 1.45;
        if (boost > 2) this.g.ui.popText('ナイススタート!', 'good');
        p.v = Math.min(11.8, p.v + boost);
        this.g.audio.step();
      }
      this.lastFoot = foot;
    }
  }

  update(dt) {
    const g = this.g;
    this.readInput();
    for (const r of this.runners) r.st.update(dt);
    this.starter.update(dt);
    this.starter.armR.rotation.z = -2.8;

    if (this.state === 'race') {
      this.t += dt;
      this.freeze = Math.max(0, this.freeze - dt);
      for (const r of this.runners) {
        if (r.isPlayer) {
          r.v -= r.v * 1.0 * dt;
          if (r.time !== null) r.v = Math.max(0, r.v - 4 * dt);
        } else if (r.time === null) {
          if (this.t > r.react) r.v += (r.vmax + Math.sin(this.t * 2 + r.lane) * 0.25 - r.v) * 1.7 * dt;
        } else {
          r.v = Math.max(0, r.v - 3.5 * dt);
        }
        const prevX = r.x;
        r.x += r.v * dt;
        if (r.time === null && r.x >= TRACK.finishX) {
          const f = (TRACK.finishX - prevX) / Math.max(1e-6, r.x - prevX);
          r.time = this.t - dt + dt * f;
          this.places.push(r);
          if (!this.tapeBroken) this.tapeBroken = 0.001;
          if (r.isPlayer) {
            const place = this.places.length;
            g.ui.bigText(`${place}位!`, 1400, place === 1 ? 'gold' : '');
            g.audio.cheer(2.5, place === 1 ? 0.6 : 0.35);
            if (place === 1) g.audio.fanfare();
          }
        }
        r.st.set(r.time !== null && r.v < 2.5 ? 'finish' : 'run');
        r.st.speed = r.v;
        r.st.root.position.x = r.x;
      }

      const allDone = this.places.length === this.runners.length;
      const timeout = this.t > 30;
      if ((allDone || timeout) && !this.endTimer) {
        this.endTimer = 1.2;
        if (!allDone) {
          // 時間切れ: 残りは距離順
          const rest = this.runners.filter((r) => r.time === null).sort((a, b) => b.x - a.x);
          for (const r of rest) this.places.push(r);
        }
      }
      if (this.endTimer) {
        this.endTimer -= dt;
        if (this.endTimer <= 0) {
          this.state = 'done';
          g.audio.setCrowd(0.3);
          g.world.cheer = 0.3;
          this.finish();
        }
      }

      // HUD
      this.timeEl.textContent = (this.player.time ?? this.t).toFixed(2);
      this.speedEl.textContent = Math.round(this.player.v * 3.6);
      this.runners.forEach((r, i) => {
        const k = Math.min(1, Math.max(0, (r.x - TRACK.startX) / DIST));
        this.dots[i].style.left = `${k * 100}%`;
      });
    }

    // ゴールテープが切れる
    if (this.tapeBroken > 0) {
      this.tapeBroken += dt;
      const k = Math.min(1, this.tapeBroken * 2);
      this.tape.scale.set(1, 1, 1 - k);
      this.tape.position.y = 1.15 - k * 0.8;
    }

    // カメラ
    const cam = g.camera;
    const p = this.player;
    if (this.camMode === 'start') {
      cam.position.lerp(new THREE.Vector3(TRACK.startX + 6.5, 1.3, p.z + 5.2), 1 - Math.exp(-1.5 * dt));
      this.look.lerp(new THREE.Vector3(TRACK.startX - 0.5, 0.8, p.z - 0.6), 1 - Math.exp(-3 * dt));
    } else {
      const ahead = Math.min(4, p.v * 0.4);
      const target = new THREE.Vector3(p.x - 3.5 + ahead, 3.0, p.z + 8.5);
      cam.position.x = damp(cam.position.x, target.x, 5, dt);
      cam.position.y = damp(cam.position.y, target.y, 2, dt);
      cam.position.z = damp(cam.position.z, target.z, 2, dt);
      this.look.lerp(new THREE.Vector3(p.x + 2.5 + ahead, 1.0, p.z - 1.2), 1 - Math.exp(-5 * dt));
    }
    cam.lookAt(this.look);
    g.world.setFocus(p.x, p.z);
  }

  get result() {
    const my = this.g.playerTeam;
    const pts = { red: 0, white: 0 };
    const rows = this.places.map((r, i) => {
      pts[r.team] += POINTS[i];
      return `<tr class="${r.isPlayer ? 'me' : ''}"><td class="rank">${i + 1}位</td><td><span class="tag ${r.team}">${TEAM[r.team].name}</span> ${r.name}</td><td>${r.time !== null ? r.time.toFixed(2) + '秒' : '—'}</td><td>+${POINTS[i]}</td></tr>`;
    });
    const place = this.places.indexOf(this.player) + 1;
    const head = place === 1 ? '1着! ぶっちぎり!' : place === 2 ? '2着! おしい!' : place === 3 ? '3着。次はがんばろう' : '4着… 足がもつれた';
    return {
      points: pts,
      html: `<h2>徒競走 結果</h2><p class="lead">${head}</p>
        <table class="res">${rows.join('')}</table>
        <p class="gain"><span class="tag red">紅組</span> +${pts.red}  <span class="tag white">白組</span> +${pts.white}</p>`,
      win: pts[my] > pts[other(my)],
    };
  }

  dispose() {
    this.g.scene.remove(this.group);
  }
}
