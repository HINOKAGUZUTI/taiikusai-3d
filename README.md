# 3D 体育祭 〜紅白対抗〜

ブラウザで遊べる 3D の体育祭ゲーム。紅組か白組を選び、3 種目の合計得点で優勝を争う。

**遊ぶ → https://hinokaguzuti.github.io/taiikusai-3d/**

## 種目

| # | 種目 | 操作 | 得点 |
| --- | --- | --- | --- |
| 1 | 徒競走(80m) | `←` `→`(`A` `D`)を交互に連打。スマホは「左」「右」ボタン | 1位 40 / 2位 30 / 3位 20 / 4位 10 |
| 2 | 玉入れ(30秒) | 長押しでパワーをため、離して投げる。マウスの左右でねらう | かごに入った玉 1 個につき 2 点 |
| 3 | 綱引き | 縮む輪が重なった瞬間に `Space` / クリック / タップ | 勝った組に 80 点 |

- 徒競走は「ドン!」の前に押すとフライング、同じキーを続けて押すとつまずく
- 綱引きはでたらめに連打するとリズムが乱れて逆に引き込まれる

## 動作環境

PC(Chrome / Edge / Safari / Firefox の最新版)とスマホのブラウザで遊べる。WebGL が必要。音が鳴るので、音を出したくないときは画面の左下(スマホは「左」ボタンの上)のスピーカーボタンでミュートする。

## 技術

- [three.js](https://threejs.org/) r170(`vendor/` に同梱。ビルド不要)
- 効果音・BGM は Web Audio API で生成(音源ファイルなし)
- キャラクター・校舎・テントなどはすべてコードで作ったプリミティブ

## ローカルで動かす

ES Modules を使うため、ファイルを直接開くのではなく HTTP サーバー経由で開く。

```bash
python3 -m http.server 8000
```

ブラウザで http://localhost:8000/ を開く。

## GitHub Pages での公開

Settings → Pages → Build and deployment で **Source: Deploy from a branch**、**Branch: `main` / `/ (root)`** を選んで保存する。数分で上の URL に公開される。

## ライセンス

MIT(three.js のライセンスは `vendor/three-LICENSE`)
