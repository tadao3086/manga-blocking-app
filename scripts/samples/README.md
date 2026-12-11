# サンプル作品の元データ

`public/samples/sample-delivery-project.json` と `sample-tenteko-project.json` は、
ここにある「設計メモ」（mmb-name-draft）を MANGA MASTER BASE の `draftToNameToolFile` で変換して作ったもの。
物語は3アプリ共通のサンプル（顔のないオリジナルキャラ：ソラ・ジン／ナツ・ハル）。
アプリは読み込むときに新しいIDと `isSample: true` を付ける（`src/core/samples.ts`）。
