import * as THREE from 'three';
import { buildWorld } from './world.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { TEAM, other, sleep } from './constants.js';
import { Sprint } from './events/sprint.js';
import { Tamaire } from './events/tamaire.js';
import { Tsunahiki } from './events/tsunahiki.js';
import { Ceremony } from './events/ceremony.js';

const EVENTS = [Sprint, Tamaire, Tsunahiki];

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);

const game = {
  scene,
  camera,
  renderer,
  audio: new Sound(),
  input: new Input(canvas),
  playerTeam: 'red',
  scores: { red: 0, white: 0 },
  history: [],
  current: null,
};
game.world = buildWorld(scene);
game.ui = new UI(game);
game.input.onKey = (e) => game.ui.handleKey(e);

// 3・2・1 のカウントダウン(玉入れ・綱引き)
game.countdown = async () => {
  for (const n of ['3', '2', '1']) {
    game.audio.beep(false);
    await game.ui.bigText(n, 700, 'count');
  }
  game.audio.whistle(0.5);
  game.ui.bigText('スタート!', 700, 'go');
};

function resize() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // 縦長画面では少し引いて見せる
  camera.fov = w < h ? 72 : 55;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// タイトル画面ではグラウンドをぐるっと見せる
const titleView = {
  t: 0,
  update(dt) {
    this.t += dt * 0.06;
    camera.position.set(Math.sin(this.t) * 62, 24, Math.cos(this.t) * 50);
    camera.lookAt(0, 2, -6);
    game.world.setFocus(0, 0);
  },
};

const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  game.world.update(dt);
  if (game.current) game.current.update(dt);
  game.input.endFrame();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

const muteBtn = document.getElementById('mute');
muteBtn.addEventListener('click', () => {
  game.audio.init();
  game.audio.setMuted(!game.audio.muted);
  muteBtn.classList.toggle('off', game.audio.muted);
  muteBtn.setAttribute('aria-label', game.audio.muted ? '音を出す' : '音を消す');
});

async function title() {
  game.current = titleView;
  game.ui.showHud(false);
  game.ui.setTouch('');
  const choice = await game.ui.panel(
    `<div class="logo"><span class="r">紅</span><span class="w">白</span>対抗</div>
     <h1>3D 体育祭</h1>
     <p class="lead">徒競走・玉入れ・綱引きの 3 種目で紅組と白組が得点を競う!</p>
     <ol class="program">
       ${EVENTS.map((E, i) => `<li><span class="no">${i + 1}</span>${E.info.title}<small>${E.info.sub}</small></li>`).join('')}
     </ol>
     <p class="small">どちらの組で出場する?</p>`,
    [
      { label: '紅組で出場', value: 'red', primary: true, cls: 'red' },
      { label: '白組で出場', value: 'white', cls: 'white' },
    ],
    'title',
  );
  game.audio.init();
  game.audio.startBGM();
  game.playerTeam = choice;
  game.scores = { red: 0, white: 0 };
  game.history = [];
  game.ui.setPlayerTeam(choice);
  await game.ui.setScores(game.scores, false);
}

async function runEvent(E, index) {
  const ev = new E(game);
  ev.setup();
  game.current = ev;
  game.ui.showHud(true);
  game.audio.setCrowd(0.35);
  await game.ui.panel(
    `<div class="prog">第${index + 1}種目</div><h2>${E.info.title}<small>${E.info.sub}</small></h2>${E.info.howto}`,
    [{ label: '競技開始!', value: 'go', primary: true }],
    'intro',
  );
  game.audio.stopBGM();
  game.ui.setTouch(ev.touch ? ev.touch() : '');
  game.ui.eventHud.classList.add('live');
  await ev.start();
  await ev.done;
  game.ui.setTouch('');
  game.ui.eventHud.classList.remove('live');
  await sleep(600);
  const r = ev.result;
  game.audio.startBGM();
  await game.ui.panel(r.html, [{ label: index < EVENTS.length - 1 ? '次の種目へ' : '閉会式へ', value: 'next', primary: true }], 'result');
  game.scores.red += r.points.red;
  game.scores.white += r.points.white;
  game.history.push({ title: E.info.title, ...r.points });
  await game.ui.setScores(game.scores);
  await sleep(500);
  ev.dispose();
}

async function ceremony() {
  const { red, white } = game.scores;
  const winner = red > white ? 'red' : white > red ? 'white' : null;
  const my = game.playerTeam;
  const cer = new Ceremony(game, winner);
  cer.setup();
  game.current = cer;
  game.ui.setEventHud('');
  game.audio.stopBGM();
  game.audio.fanfare();
  game.audio.cheer(4, 0.5);
  game.audio.setCrowd(0.8);
  await game.ui.bigText(winner ? `${TEAM[winner].name} 優勝!` : '両組優勝!', 2200, 'gold');
  const head = !winner ? '引き分け! どちらも最高だった!' : winner === my ? 'おめでとう! あなたの組の優勝!' : `${TEAM[other(my)].name}の優勝… 来年こそ!`;
  const rows = game.history
    .map((h) => `<tr><td>${h.title}</td><td class="r">${h.red}</td><td class="w">${h.white}</td></tr>`)
    .join('');
  game.audio.startBGM();
  await game.ui.panel(
    `<h2>閉会式</h2><p class="lead">${head}</p>
     <table class="res final">
       <tr><th></th><th><span class="tag red">紅組</span></th><th><span class="tag white">白組</span></th></tr>
       ${rows}
       <tr class="total"><td>合計</td><td class="r">${red}</td><td class="w">${white}</td></tr>
     </table>`,
    [{ label: 'もう一度あそぶ', value: 'again', primary: true }],
    'result',
  );
  cer.dispose();
  game.audio.setCrowd(0.2);
}

async function main() {
  requestAnimationFrame(loop);
  document.body.classList.add('ready');
  for (;;) {
    await title();
    for (let i = 0; i < EVENTS.length; i++) await runEvent(EVENTS[i], i);
    await ceremony();
  }
}

main();
