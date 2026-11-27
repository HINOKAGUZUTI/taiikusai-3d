export const TEAM = {
  red: { key: 'red', name: '紅組', color: 0xe0302a, css: '#e0302a' },
  white: { key: 'white', name: '白組', color: 0xf7f7f7, css: '#ffffff' },
};

export const other = (team) => (team === 'red' ? 'white' : 'red');

// 400m トラック風の楕円。直線は x = -50..50、カーブ半径 R
export const TRACK = {
  R: 28,
  laneW: 1.4,
  lanes: 4,
  startX: -40,
  finishX: 40,
};

export const NAMES = [
  'たけし', 'さくら', 'ゆうと', 'はると', 'みお', 'そうた', 'ひなた', 'あおい',
  'れん', 'ゆい', 'こはる', 'だいき', 'りく', 'めい', 'かいと', 'つむぎ',
];

export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export function gauss() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
