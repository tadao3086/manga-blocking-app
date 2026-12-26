// MANGA MASTER BASE の「コマ割りの下書き」の受け取り（1.42.0〜）。
// 受け渡し箱から開くときも、ファイルを読み込むときも、同じ道を通る：
//  同じ話の作品が無い → 新しい作品 ／ ある → 正しいページ番号で足す ／ 同じページがある → 置きかえるか別に残すかを選んでもらう
import { useState } from 'react';
import { loadOrigins, originOf, rememberOrigin } from '../core/mmbLink';
import { altProject, conflictsOf, isNumbered, mergePages, pagesText, sameEpisode } from '../core/mmbMerge';
import { pageNos } from '../core/pageNo';
import type { MmbOrigin, ProjectDoc } from '../core/types';
import { loadAllProjects, saveProject, updateProject } from '../storage/db';
import { findSameProject, saveImported } from './backup';
import { Icon } from './Icon';
import { navigate } from './router';
import { Sheet } from './Sheet';

interface Ask {
  doc: ProjectDoc;
  origin: MmbOrigin;
  bases: ProjectDoc[];
  finish: (ok: boolean) => void;
}

/** 受け取りの口。receive() は、保存できたら true、やめたら false を返す */
export function useMmbReceive(toast: (t: string) => void) {
  const [ask, setAsk] = useState<Ask | null>(null);

  /** 保存できたら、その作品を開く。1ページだけなら、すぐ見られるようにそのページまで開く */
  const show = (saved: ProjectDoc, nos: number[], text: string) => {
    toast(text);
    navigate({ name: 'project', projectId: saved.id });
    const i = pageNos(saved).indexOf(nos[0]);
    if (nos.length === 1 && i >= 0) navigate({ name: 'editor', projectId: saved.id, pageId: saved.pageOrder[i] });
  };

  const candidates = async (origin: MmbOrigin) => {
    const origins = loadOrigins();
    return sameEpisode(await loadAllProjects(), origin.episodeId!, (d) => originOf(d, origins));
  };

  const saveNew = async (doc: ProjectDoc, origin: MmbOrigin, alt: boolean) => {
    const out: ProjectDoc = origin.episodeId ? { ...doc, mmb: alt ? { ...origin, alt: true } : { ...origin } } : doc;
    const saved = await saveImported(out, (await findSameProject(out)) ? 'copy' : 'new');
    rememberOrigin(saved.id, origin);
    return saved;
  };

  /** base に足す。選んでもらったあとで同じページが増えていたら、書かずに false（もう一度選んでもらう） */
  const addTo = async (baseId: string, doc: ProjectDoc, origin: MmbOrigin, known: number[], mode: 'replace' | 'separate'): Promise<boolean> => {
    if (mode === 'separate' && known.length) {
      const base = (await loadAllProjects()).find((p) => p.id === baseId);
      if (!base) throw new Error('足す先の作品が見つかりませんでした。もう一度開いてください。');
      if (conflictsOf(base, doc).some((n) => !known.includes(n))) return false;
      // 先に「別の案」を保存してから、残りのページを足す（途中で止まっても、届いたページが消えない）
      const alt = altProject(doc, known, origin, base.name);
      await saveProject({ ...alt, updatedAt: Date.now() });
      rememberOrigin(alt.id, origin);
      if (known.length === doc.pageOrder.length) {
        show(alt, known, `${pagesText(known)} を、別の作品「${alt.name}」に残しました`);
        return true;
      }
    }
    let added: number[] = [];
    let replaced: number[] = [];
    let grown = false;
    const saved = await updateProject(baseId, (base) => {
      if (conflictsOf(base, doc).some((n) => !known.includes(n))) {
        grown = true;
        return null;
      }
      const r = mergePages(base, doc, origin, mode === 'replace' ? known : []);
      ({ added, replaced } = r);
      return { ...r.doc, updatedAt: Date.now() };
    });
    if (grown) return false;
    if (!saved) throw new Error('足す先の作品が見つかりませんでした。もう一度開いてください。');
    rememberOrigin(saved.id, origin);
    const done = [added.length ? `${pagesText(added)} を足しました` : '', replaced.length ? `${pagesText(replaced)} を置きかえました` : '', mode === 'separate' && known.length ? `${pagesText(known)} は別の作品に残しました` : ''].filter(Boolean).join('。');
    show(saved, [...added, ...replaced], `「${saved.name}」に ${done}`);
    return true;
  };

  const receive = async (doc: ProjectDoc, origin: MmbOrigin): Promise<boolean> => {
    if (origin.episodeId) {
      const bases = await candidates(origin);
      if (bases.length && !isNumbered(doc)) {
        // 前の版の MANGA MASTER BASE の下書き：ページ番号が分からないので、まちがったページに足さないよう別の作品にする
        const saved = await saveNew(doc, origin, true);
        show(saved, [], `「${saved.name}」を受け取りました。ページ番号が入っていないので、別の作品にしました（MANGA MASTER BASE を新しくすると、同じ作品に足せます）`);
        return true;
      }
      if (bases.length === 1 && conflictsOf(bases[0], doc).length === 0 && (await addTo(bases[0].id, doc, origin, [], 'replace'))) return true;
      if (bases.length) {
        const now = await candidates(origin);
        if (now.length) return new Promise<boolean>((finish) => setAsk({ doc, origin, bases: now, finish }));
      }
    }
    const saved = await saveNew(doc, origin, false);
    show(saved, pageNos(saved), `「${saved.name}」を受け取りました`);
    return true;
  };

  const close = (ok: boolean) => {
    ask?.finish(ok);
    setAsk(null);
  };
  const sheet = ask && (
    <MmbReceiveSheet
      ask={ask}
      onCancel={() => close(false)}
      onAdd={async (baseId, known, mode) => {
        try {
          if (await addTo(baseId, ask.doc, ask.origin, known, mode)) return close(true);
          toast('作品のページが変わっていました。もう一度選んでください');
          setAsk({ ...ask, bases: await candidates(ask.origin) });
        } catch (e) {
          toast((e as Error).message);
          close(false);
        }
      }}
      onNew={async () => {
        try {
          const nos = pageNos(ask.doc);
          const saved = await saveNew({ ...ask.doc, name: `${ask.doc.name}（別の案）` }, ask.origin, true);
          show(saved, nos, `「${saved.name}」として受け取りました`);
          close(true);
        } catch (e) {
          toast((e as Error).message);
          close(false);
        }
      }}
    />
  );
  return { receive, sheet };
}

function MmbReceiveSheet({ ask, onAdd, onNew, onCancel }: { ask: Ask; onAdd: (baseId: string, known: number[], mode: 'replace' | 'separate') => Promise<void>; onNew: () => Promise<void>; onCancel: () => void }) {
  const [picked, setPicked] = useState(ask.bases[0]?.id);
  const [busy, setBusy] = useState(false);
  const base = ask.bases.find((b) => b.id === picked) ?? ask.bases[0];
  const run = (f: () => Promise<void>) => {
    setBusy(true);
    void f().finally(() => setBusy(false));
  };
  if (!base) return null;
  const all = pageNos(ask.doc);
  const same = conflictsOf(base, ask.doc);
  const fresh = all.filter((n) => !same.includes(n));
  const fmt = (t: number) => new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <Sheet title={same.length ? '同じページがもうあります' : 'どの作品に足しますか？'} onClose={busy ? () => undefined : onCancel}>
      {ask.bases.length > 1 && (
        <>
          <p className="sheet-text">この話の作品が{ask.bases.length}つあります。足す作品を選んでください。</p>
          <div className="mmb-bases" role="radiogroup" aria-label="足す作品">
            {ask.bases.map((b) => (
              <label key={b.id} className={`mmb-base ${b.id === base.id ? 'on' : ''}`}>
                <input type="radio" name="mmb-base" checked={b.id === base.id} onChange={() => setPicked(b.id)} />
                <span>
                  <strong>{b.name}</strong>
                  <small>
                    {pagesText(pageNos(b))} ・ {fmt(b.updatedAt)}
                  </small>
                </span>
              </label>
            ))}
          </div>
        </>
      )}
      {same.length > 0 ? (
        <>
          <p className="sheet-text">
            届いた下書きの <b>{pagesText(same)}</b> は、「{base.name}」にもうあります。どうしますか？
            {fresh.length > 0 && (
              <>
                <br />
                <small>{pagesText(fresh)} は、どちらを選んでも「{base.name}」に足します。</small>
              </>
            )}
          </p>
          <div className="menu-list">
            <button className="menu-item" disabled={busy} onClick={() => run(() => onAdd(base.id, same, 'separate'))}>
              <Icon name="copy" />
              <span className="mmb-choice">
                別に残す（おすすめ）
                <small>今の {pagesText(same)} はそのまま。届いた分は、別の作品に入れます</small>
              </span>
            </button>
            <button className="menu-item danger" disabled={busy} onClick={() => run(() => onAdd(base.id, same, 'replace'))}>
              <Icon name="upload" />
              <span className="mmb-choice">
                {pagesText(same)} を置きかえる
                <small>今の {pagesText(same)} のコマ・人物・吹き出しは消えて、元に戻せません</small>
              </span>
            </button>
            <button className="menu-item" disabled={busy} onClick={onCancel}>
              やめる
            </button>
          </div>
        </>
      ) : (
        <div className="menu-list">
          <button className="menu-item" disabled={busy} onClick={() => run(() => onAdd(base.id, [], 'replace'))}>
            <Icon name="plus" /> この作品に {pagesText(all)} を足す
          </button>
          <button className="menu-item" disabled={busy} onClick={() => run(onNew)}>
            <Icon name="copy" /> 別の作品にする
          </button>
          <button className="menu-item" disabled={busy} onClick={onCancel}>
            やめる
          </button>
        </div>
      )}
    </Sheet>
  );
}
