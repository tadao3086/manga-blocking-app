// 新機能のお知らせ（更新のあとに1回だけ、ホームの下から出す）。新しいものを上に足す
export interface NewsItem {
  version: string;
  title: string;
  body: string;
  /** ボタンで開くもの */
  action?: 'courses';
  actionLabel?: string;
}

export const NEWS: NewsItem[] = [
  {
    version: '1.35.0',
    title: 'コマ割りの型と、コマの背景が増えました',
    body: '「ページ」→「コマ割りテンプレート」で、上のタブから目的（導入・会話・動き・見せ場・間と情報）を選べます。斜めのコマ、ぶち抜き、枠なし、ベタのコマも型に入っています。コマを選んで下のバーの「背景」を押すと、白場・グラデ・ベタ・集中線・柄トーン・シルエットを選べ、枠なしにもできます。背景は画像ネームにも描かれ、補助情報シートにも書かれます。',
  },
  {
    version: '1.33.0',
    title: '元の漫画を「下敷き」にして、見ながら直せるようになりました',
    body: 'ページを開いて、右下の「ページ」→「下敷きを入れる」で画像を選ぶと、薄い青の線で重なります。右上の「下敷き」ボタンで、濃さや位置を変えたり、いらない余白を切り取ったりできます。「足す」で、1ページに10枚まで置けます。下敷きは作業用で、書き出すPNGとバックアップには入りません。',
  },
  {
    version: '1.20.0',
    title: 'Nano Banana 3（Gemini）向けにも書き出せるようになりました',
    body: '書き出し画面のいちばん上で「ChatGPT Image 2.6」と「Nano Banana 3」を選べます。Nano Banana 3 を選ぶと、Gemini に貼る文章に切り替わり、添付は14枚まで、一部だけ直したいときの頼み方もコピーできます。',
  },
  {
    version: '1.19.0',
    title: 'コマを2つに分けられるようになりました',
    body: 'コマを選んで、下のバーの「分割」から「左右に分ける」「上下に分ける」を選べます。「カメラ」は「その他」の中に移りました。人物・パーツ・吹き出しを置いたときは、どのコマに入ったかをお知らせします。',
  },
  {
    version: '1.18.0',
    title: '吹き出しのセリフが、書き出しの資料に入るようになりました',
    body: '吹き出しに入れたセリフは、補助情報シートの最後の【セリフ一覧】と、テキストネームのひな形の「」に自動で入ります。ChatGPT はこの一覧を見て、完成原稿にセリフを書き込みます（改行したい所は、セリフの中で改行しておいてください）。',
  },
  {
    version: '1.17.0',
    title: '吹き出しにセリフを入れられるようになりました',
    body: '吹き出しを選んで、下のバーの「セリフ」を押すと、話者とセリフを入れられます（これまでの「話者」ボタンはここにまとまりました）。入れたセリフは編集画面で薄く表示されるだけで、書き出す画像ネームには文字を入れません（吹き出しは空のまま）。セリフを入れておくと完成イメージをつかみやすくなります（入力は任意で、入れなくても今までどおり使えます）。',
  },
  {
    version: '1.16.0',
    title: 'iPhone と Mac で作品を送り合えるようになりました',
    body: '作品のページ一覧の右上のメニュー →「ほかの端末へ送る」で送れます。受け取る端末では、ホームに「ほかの端末から届いた作品」と出ます（MANGA MASTER BASE とつないでいる人だけ。7日で消えます）。',
  },
  {
    version: '1.13.0',
    title: 'チュートリアルが新しくなりました',
    body: '光っている所を押すだけで、操作を1つずつ覚えられます。人物・パーツ・吹き出し・コマ・ページの全7コース。',
    action: 'courses',
    actionLabel: '見てみる',
  },
];

/** まだ見ていないお知らせのうち、いちばん新しいもの */
export function unseenNews(seenVersion: string | null): NewsItem | null {
  const latest = NEWS[0];
  if (!latest) return null;
  if (seenVersion && cmp(seenVersion, latest.version) >= 0) return null;
  return latest;
}

export function cmp(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
