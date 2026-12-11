// ============================================================
// service worker（ビルド時に build/pwaPlugin.ts が dist/sw.js として書き出す）
// ・オフラインで開けるよう、アプリ一式をあらかじめ保存しておく
// ・新しい版は「待機」させ、アプリから合図（SKIP_WAITING）が来たときだけ切り替える
//   （編集中に勝手に切り替えて、古い画面が壊れるのを防ぐ）
// ============================================================
const BUILD = '__BUILD__';
const CACHE = 'mnt-' + BUILD;
const PRECACHE = __ASSETS__;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))),
  );
  // 初めて入るとき（前の版がない）はすぐ有効にする。更新のときは合図を待つ
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mnt-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 版の窓口は必ずネットから（オフラインなら失敗でよい）
  if (url.pathname.endsWith('/version.json')) return;

  // 画面の入口：ネット優先（新しい版をすぐ反映）、オフラインなら保存したもの
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).catch(() =>
        caches.match('./index.html', { ignoreSearch: true, ignoreVary: true }).then((r) => r || caches.match('./', { ignoreVary: true })),
      ),
    );
    return;
  }

  // それ以外（JS・CSS・画像）：保存したものを優先、なければネットから取って保存
  e.respondWith(
    caches.match(req, { ignoreSearch: true, ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
