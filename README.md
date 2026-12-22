# MANGA BLOCKING

<p align="center"><img src="public/samples/sample-tsukuru-result.jpg" width="260" alt="サンプルマンガ「作る側へ」"></p>

画像生成AI（ChatGPT など）でマンガを作画するための「画像ネーム」（コマ割り・関節で動く人型・吹き出し）を作るアプリです。
iPhone を中心に、Mac でも使えます。作品は、あなたの端末の中に保存されます。自分の MANGA MASTER BASE（しっかりコース）とつなぐと、そこにも自動で保存され、アイコンを消しても戻せます。アプリの中では AI で絵を作りません。

**手軽コース（URLを開くだけ）**：https://manga-blocking-app.heychuhbj.workers.dev

**しっかりコース（自分専用のアプリを作る）**：

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/tadao3086/manga-blocking-app)

MANGA MASTER BASE・CHARACTER BASE と組み合わせて使うアプリです。
**2つのコースのちがい・つくりかた・3つのつなぎ方は、[配布ページ（MANGA MASTER BASE）](https://github.com/tadao3086/manga-master-base-app) にまとめてあります。**

- しっかりコースに必要なもの：GitHub と Cloudflare のアカウント（どちらも無料）
- パスワード・データベースの準備はいりません
- 自分の MANGA MASTER BASE とつなぐと、作品のクラウド保存（つないだ端末どうしで同じ中身になる）と、画像ネームの下書き・仕上がりの受け渡しができます
- つないでいないときは、ホーム画面のアイコンを消すと、その中の作品も消えます。ときどきバックアップを書き出してください

## 更新について

手軽コースは自動で新しくなります。しっかりコースは、[更新のページ](https://manga-master-base-app.heychuhbj.workers.dev/update.html?app=manga-blocking-app)から新しくできます（MANGA MASTER BASE を先に）。

## ライセンス・無保証

個人で使うのは自由、アプリの中身を売るのは禁止です（PolyForm Noncommercial License 1.0.0）。**このアプリで作ったマンガやキャラは、あなたのものです。売るなど商用で使うのも自由です。**
アプリは現状のまま提供し、使ったことで起きた損害について作者は責任を負いません。大切な作品は、各アプリの「設定」でバックアップ（ZIP）を保存してください。
くわしくは [LICENSE.ja.md](LICENSE.ja.md)（日本語の説明）と [LICENSE](LICENSE)（英語の原文）を見てください。
