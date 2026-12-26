# MANGA BLOCKING

<p align="center"><img src="public/samples/sample-tsukuru-result.jpg" width="260" alt="サンプルマンガ「作る側へ」"></p>

画像生成AI（ChatGPT など）でマンガを作画するための「画像ネーム」（コマ割り・関節で動く人型・吹き出し）を作るアプリです。
iPhone を中心に、Mac でも使えます。作品は、あなたの端末の中にだけ保存されます。アプリの中では AI で絵を作りません。

**手軽コース（URLを開くだけ）**：https://manga-blocking-app.heychuhbj.workers.dev

**しっかりコース（自分専用のアプリを作る）**：

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/tadao3086/manga-blocking-app)

MANGA MASTER BASE・CHARACTER BASE と組み合わせて使うアプリです。
**2つのコースのちがい・つくりかた・3つのつなぎ方は、[配布ページ（MANGA MASTER BASE）](https://github.com/tadao3086/manga-master-base-app) にまとめてあります。**

- しっかりコースに必要なもの：GitHub と Cloudflare のアカウント（どちらも無料）
- パスワード・データベースの準備はいりません（データは端末の中だけ）
- MANGA MASTER BASE から「コマ割りの下書き（棒人間で編集できます）」を1ページずつ受け取れます。同じ話の下書きは、つないでいてもファイルでも、同じ作品に正しいページ番号で足されます（1.42.0〜）
- 自分の MANGA MASTER BASE とつなぐと、コマ割りの下書き・仕上がりの受け渡しと、iPhone ⇄ Mac の「送る・受け取る」ができます
- ホーム画面のアイコンを消すと、その中の作品も消えます。ときどきバックアップを書き出してください

## 更新について

手軽コースは自動で新しくなります。しっかりコースの更新のしかたは、[配布ページ（MANGA MASTER BASE）の「更新について」](https://github.com/tadao3086/manga-master-base-app#%E6%9B%B4%E6%96%B0%E3%81%AB%E3%81%A4%E3%81%84%E3%81%A6)を見てください。

## ライセンス・無保証

個人で使うのは自由、アプリの中身を売るのは禁止です（PolyForm Noncommercial License 1.0.0）。**このアプリで作ったマンガやキャラは、あなたのものです。売るなど商用で使うのも自由です。**
アプリは現状のまま提供し、使ったことで起きた損害について作者は責任を負いません。大切な作品は、各アプリの「設定」でバックアップ（ZIP）を保存してください。
くわしくは [LICENSE.ja.md](LICENSE.ja.md)（日本語の説明）と [LICENSE](LICENSE)（英語の原文）を見てください。
