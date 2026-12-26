// MANGA MASTER BASE との受け渡し：ホームの「届いた下書き」と、ファイルでの受け渡しの案内・連携コードでつなぐ・やめるの画面
import { useCallback, useEffect, useState } from 'react';
import { MmbLinkError, loadLink, mmbDone, mmbGet, mmbHello, mmbList, parseLinkPaste, saveLink, type MmbBoxItem, type MmbLink } from '../core/mmbLink';
import type { MmbOrigin, ProjectDoc } from '../core/types';
import { readProjectOrDraft } from './backup';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

const PENDING = 'mnt-mmb-pending-done'; // 受け取ったのに箱から消せなかったもの（次につながったとき消す）
function pendingDone(): string[] {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? '[]') as string[];
  } catch {
    return [];
  }
}
function setPendingDone(ids: string[]) {
  try {
    localStorage.setItem(PENDING, JSON.stringify(ids.slice(-100)));
  } catch {
    /* 無視 */
  }
}

const daysLeft = (iso: string) => Math.max(0, Math.ceil((Date.parse(iso) + 7 * 86400_000 - Date.now()) / 86400_000));

/** ホーム：届いた下書き（つないでいる人だけ。届いていなければ何も出さない） */
export function useMmbInbox() {
  const [link, setLink] = useState<MmbLink | null>(loadLink);
  const [items, setItems] = useState<MmbBoxItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    const l = loadLink();
    setLink(l);
    if (!l) return setItems([]);
    try {
      const waiting = pendingDone();
      for (const id of waiting) await mmbDone(l, id).catch(() => undefined);
      setPendingDone([]);
      const got = new Set(waiting);
      setItems((await mmbList(l)).filter((x) => !got.has(x.id)));
      setError(null);
    } catch (e) {
      setError(e instanceof MmbLinkError && e.status === 401 ? (e as Error).message : null); // 電波が無いだけのときは黙っておく
    }
  }, []);
  useEffect(() => {
    void refresh();
    const onVis = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [refresh]);
  return { link, items, error, refresh };
}

export function MmbInboxCard({ link, items, error, toast, receive, onReceived }: { link: MmbLink | null; items: MmbBoxItem[]; error: string | null; toast: (t: string) => void; receive: (doc: ProjectDoc, origin: MmbOrigin) => Promise<boolean>; onReceived: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!link) return null;
  if (error)
    return (
      <div className="notice-card">
        <strong>MANGA MASTER BASE から受け取れません</strong>
        <p>{error}</p>
      </div>
    );
  if (!items.length) return null;
  const open = async (it: MmbBoxItem) => {
    setBusy(it.id);
    try {
      const full = await mmbGet(link, it.id);
      const { doc, draft } = await readProjectOrDraft(new File([full.body], 'mmb-draft.json', { type: 'application/json' }));
      const { workId, workTitle, episodeId, episodeNumber } = it.meta;
      // 同じ話の作品があれば、そこに足す。「やめる」を選んだら、受け渡し箱に残しておく
      if (!(await receive(doc, draft ?? { workId, workTitle, episodeId, episodeNumber }))) return setBusy(null);
      // 読み込めたら、受け渡し箱から消す（消せなくても作品は開ける。次につながったとき消す）
      await mmbDone(link, it.id).catch(() => setPendingDone([...pendingDone(), it.id]));
      onReceived();
    } catch (e) {
      toast((e as Error).message);
      setBusy(null);
    }
  };
  return (
    <section className="mmb-inbox" aria-label="MANGA MASTER BASEから届いた下書き">
      <div className="mmb-inbox-head">
        <Icon name="download" size={18} />
        <strong>MANGA MASTER BASEから届いた下書き</strong>
        <span className="mmb-count">{items.length}</span>
      </div>
      <ul>
        {items.map((it) => (
          <li key={it.id}>
            <span className="mmb-item-text">
              <span className="mmb-item-title">{it.title}</span>
              <small>あと{daysLeft(it.createdAt)}日で自動で消えます</small>
            </span>
            <button className="btn btn-primary btn-small" disabled={!!busy} onClick={() => void open(it)}>
              {busy === it.id ? '受け取り中…' : '開く'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** ファイルでの受け渡しの案内（どなたでも）と、連携コードでつなぐ・つないだ状態を見る・やめる（しっかりコースの人だけ） */
export function MmbLinkSheet({ onClose, onChanged, toast }: { onClose: () => void; onChanged: () => void; toast: (t: string) => void }) {
  const [link, setLink] = useState<MmbLink | null>(loadLink);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [askForget, setAskForget] = useState(false);

  const connect = async () => {
    const p = parseLinkPaste(text);
    if (!p) return setErr('連携コードの形ではありません。MANGA MASTER BASE の「連携コードをコピー」で写したものを、そのまま貼ってください。');
    setBusy(true);
    setErr(null);
    try {
      const h = await mmbHello(p);
      const l = { ...p, linkedAt: Date.now() };
      saveLink(l);
      setLink(l);
      setText('');
      toast(h.waiting ? `つながりました。届いた下書きが${h.waiting}件あります` : 'つながりました');
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={link ? 'MANGA MASTER BASEとつなぐ' : 'MANGA MASTER BASEとの受け渡し'} onClose={onClose}>
      {link ? (
        <div className="mmb-linked">
          <p className="mmb-ok">
            <Icon name="check" size={18} /> つながっています
          </p>
          <p className="hint">
            つなぎ先：{new URL(link.base).host}
            <br />
            MANGA MASTER BASE の振り分け窓口で「MANGA BLOCKINGへ送る」を押すと、このアプリのホームに「届いた下書き」が出ます。1ページずつ送っても、同じ話の作品に、正しいページ番号で足していきます。
          </p>
          {askForget ? (
            <div className="mmb-forget">
              <p>この端末でのつなぎをやめますか？ 作品は消えません。MANGA MASTER BASE 側の連携コードも「取り消す」と、完全に使えなくなります。</p>
              <div className="row-btns">
                <button className="btn" onClick={() => setAskForget(false)}>
                  やめない
                </button>
                <button
                  className="btn btn-danger"
                  onClick={() => {
                    saveLink(null);
                    setLink(null);
                    setAskForget(false);
                    toast('つなぐのをやめました');
                    onChanged();
                  }}
                >
                  つなぐのをやめる
                </button>
              </div>
            </div>
          ) : (
            <button className="btn" onClick={() => setAskForget(true)}>
              つなぐのをやめる
            </button>
          )}
        </div>
      ) : (
        <div className="mmb-connect">
          <p className="hint">MANGA MASTER BASE とは、ファイルで受け渡します。つなぐ設定は要りません。</p>
          <h3 className="mmb-sub">MANGA MASTER BASE → このアプリ</h3>
          <ol className="mmb-steps">
            <li>MANGA MASTER BASE の振り分け窓口で、届いた「コマ割りの下書き（棒人間で編集できます）」の「ファイルで保存」を押す</li>
            <li>このアプリのホーム右上の「読み込み」を押して、そのファイルを選ぶ</li>
          </ol>
          <h3 className="mmb-sub">このアプリ → MANGA MASTER BASE</h3>
          <ol className="mmb-steps">
            <li>作品の「…」→「書き出し」の下のほうにある「MANGA MASTER BASE へ送るファイルを作る」を押す</li>
            <li>MANGA MASTER BASE の話の画面で「MANGA BLOCKINGから画像ネームを取り込む」を押して、そのファイルを選ぶ</li>
          </ol>
          <details className="mmb-advanced">
            <summary>自分専用の MANGA MASTER BASE を作った人は、連携コードでつなげます</summary>
            <p className="hint">
              自分で作った MANGA MASTER BASE（しっかりコース）を使っている人だけの設定です。公開版の MANGA MASTER BASE（手軽コース）には、この設定はありません。つなぐと、ファイルを保存せずに受け渡しでき、ほかの端末へも作品を送れます。
            </p>
            <ol className="mmb-steps">
              <li>MANGA MASTER BASE の「設定」→「MANGA BLOCKINGとの連携」で「連携コードを作る」</li>
              <li>「連携コードをコピー」を押す</li>
              <li>下の欄に貼って「つなぐ」</li>
            </ol>
            <textarea
              className="text-area mmb-paste"
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="https://…/link/mmbl_… を貼る"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="連携コード"
            />
            {err && <p className="mmb-err">{err}</p>}
            <button className="btn btn-primary mmb-wide" disabled={busy || !text.trim()} onClick={() => void connect()}>
              {busy ? '確かめています…' : 'つなぐ'}
            </button>
            <p className="footnote">連携コードはこの端末の中だけに保存します。つなぎ先は、貼ったコードの MANGA MASTER BASE だけです。</p>
          </details>
        </div>
      )}
    </Sheet>
  );
}
