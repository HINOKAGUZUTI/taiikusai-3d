import { TEAM, sleep } from './constants.js';

const $ = (s) => document.querySelector(s);

export class UI {
  constructor(game) {
    this.game = game;
    this.screen = $('#screen');
    this.bigEl = $('#big');
    this.hud = $('#hud');
    this.eventHud = $('#event-hud');
    this.touch = $('#touch');
    this.scoreRed = $('#score-red');
    this.scoreWhite = $('#score-white');
    this.panelResolve = null;
    this.shown = { red: 0, white: 0 };
  }

  // パネルを出してボタンが押されるまで待つ
  panel(html, buttons = [{ label: 'OK', value: 'ok', primary: true }], cls = '') {
    return new Promise((resolve) => {
      const btns = buttons
        .map((b, i) => `<button class="btn ${b.primary ? 'primary' : ''} ${b.cls || ''}" data-i="${i}">${b.label}</button>`)
        .join('');
      this.screen.innerHTML = `<div class="panel ${cls}">${html}<div class="btns">${btns}</div></div>`;
      this.screen.classList.add('show');
      const finish = (i) => {
        this.screen.classList.remove('show');
        this.screen.innerHTML = '';
        this.panelResolve = null;
        this.game.audio.beep(true);
        resolve(buttons[i].value);
      };
      this.screen.querySelectorAll('button[data-i]').forEach((b) => {
        b.addEventListener('click', () => finish(+b.dataset.i));
      });
      const primary = Math.max(0, buttons.findIndex((b) => b.primary));
      // ボタンが表示されてすぐの連打で閉じないよう少し待つ
      setTimeout(() => {
        this.panelResolve = () => finish(primary);
      }, 350);
    });
  }

  // Enter / Space でパネルを閉じる
  handleKey(e) {
    if (!this.panelResolve) return false;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.panelResolve();
      return true;
    }
    return false;
  }

  bigText(text, ms = 900, cls = '') {
    const el = document.createElement('div');
    el.className = `big ${cls}`;
    el.textContent = text;
    this.bigEl.appendChild(el);
    setTimeout(() => el.classList.add('out'), Math.max(0, ms - 250));
    setTimeout(() => el.remove(), ms);
    return sleep(ms);
  }

  popText(text, cls = '') {
    const el = document.createElement('div');
    el.className = `pop ${cls}`;
    el.textContent = text;
    this.bigEl.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  showHud(on) {
    this.hud.classList.toggle('hidden', !on);
  }

  setEventHud(html) {
    this.eventHud.innerHTML = html;
  }

  setTouch(html) {
    this.touch.innerHTML = html || '';
    if (html) this.game.input.bindButtons(this.touch);
  }

  setPlayerTeam(team) {
    document.querySelectorAll('#scoreboard .team').forEach((el) => {
      el.classList.toggle('me', el.classList.contains(team));
    });
  }

  // 得点を数え上げ表示
  async setScores(scores, animate = true) {
    const from = { ...this.shown };
    this.shown = { ...scores };
    this.game.world.setScoreboard(scores);
    if (!animate) {
      this.scoreRed.textContent = scores.red;
      this.scoreWhite.textContent = scores.white;
      return;
    }
    const dur = 900;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const k = Math.min(1, (performance.now() - t0) / dur);
        this.scoreRed.textContent = Math.round(from.red + (scores.red - from.red) * k);
        this.scoreWhite.textContent = Math.round(from.white + (scores.white - from.white) * k);
        if (k < 1) requestAnimationFrame(tick);
        else resolve();
      };
      tick();
    });
    for (const t of ['red', 'white']) {
      if (scores[t] > from[t]) {
        const el = document.querySelector(`#scoreboard .team.${t}`);
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
      }
    }
  }
}

export const teamLabel = (team, mine) =>
  `<span class="tag ${team}">${TEAM[team].name}</span>${mine === team ? '<span class="you">あなた</span>' : ''}`;
