# 牌の画像

## 出典とライセンス

- 作者: FluffyStuff
- 元の素材: [riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)（Regular の SVG）
- ライセンス: [Creative Commons Attribution 4.0 International（CC BY 4.0）](https://creativecommons.org/licenses/by/4.0/)

このフォルダの SVG は上の素材を改変したもので、同じく CC BY 4.0 で利用できる。

## 元の素材からの変更点

- 牌の表（`Front.svg`）と各牌の絵柄を重ねて、1 牌 1 ファイルに合成した
- [SVGO](https://github.com/svg/svgo)（MIT）で軽量化した。Inkscape の編集用データを削除し、`style` 属性を表示属性に変換し、座標を小数第 3 位に丸めた
- ファイル名を小文字にした（例: `Man5-Dora.svg` → `man5-dora.svg`）
- 使っていないファイル（`Front.svg` 単体、`Blank.svg`、Black 版）は含めていない
- 裏面の地の色を赤 `#ff3737` から、画面のデザインに合わせた 3 色（橙 `#ff4413`・山吹 `#e8a012`・赤 `#ad3637`）に変えた（2026-12-22）。光沢と影の描画、形は元のまま

- 立体の牌（対局画面の卓とタイトル画面）には、実行時に画像から牌の地と光沢を除き、絵柄だけにして貼っている（`src/ui/gl/tile-art.ts`、2026-12-29）。タイトル画面では赤と緑を濃くし、彫ったように見せている（`src/ui/gl/engraving.ts`）。`src/assets/title/hand-*.webp` はそれを描いた静止画

このフォルダのファイルは、裏面の色以外は色も形も変えていない。元の素材を重ねて表示したものとの差は、輪郭のアンチエイリアス程度（300×400 で画素値の平均差 0.08 以下）。

## ファイル

| ファイル                                           | 牌       |
| -------------------------------------------------- | -------- |
| `man1.svg` 〜 `man9.svg`                           | 萬子     |
| `pin1.svg` 〜 `pin9.svg`                           | 筒子     |
| `sou1.svg` 〜 `sou9.svg`                           | 索子     |
| `man5-dora.svg`, `pin5-dora.svg`, `sou5-dora.svg`  | 赤五     |
| `ton.svg`, `nan.svg`, `shaa.svg`, `pei.svg`        | 東南西北 |
| `haku.svg`, `hatsu.svg`, `chun.svg`                | 白發中   |
| `back/haku.svg`, `back/hatsu.svg`, `back/chun.svg` | 裏面     |
