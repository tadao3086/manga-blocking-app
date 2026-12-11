// CHARACTER BASE から貼り付けてキャラ登録（1.21.0）
import { useState } from 'react';
import { parseCbHandoff, registerCbCharacters, type CbChar, type CbHandoff } from '../core/cbHandoff';
import type { ProjectStore } from '../state/projectStore';
import { Icon } from './Icon';

export function CbPastePanel({ store, onDone, toast }: { store: ProjectStore; onDone: () => void; toast: (m: string) => void }) {
  const [text, setText] = useState('');
  const [data, setData] = useState<CbHandoff | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [workId, setWorkId] = useState<string | 'pick'>('pick');
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const read = (t: string) => {
    setText(t);
    try {
      const d = parseCbHandoff(t);
      setData(d);
      setErr(null);
      setWorkId(d.works[0]?.id ?? 'pick');
      setPicked(new Set());
    } catch (e) {
      setData(null);
      setErr(t.trim() ? (e as Error).message : null);
    }
  };
  const fromClipboard = async () => {
    try {
      read(await navigator.clipboard.readText());
    } catch {
      setErr('自動で貼り付けられませんでした。下の欄を長押しして「ペースト」してください。');
    }
  };

  const chosen: CbChar[] = !data
    ? []
    : workId === 'pick'
      ? data.characters.filter((c) => picked.has(c.id))
      : (data.works.find((w) => w.id === workId)?.characterIds ?? []).map((id) => data.characters.find((c) => c.id === id)!).filter(Boolean);

  // これから付くID（同じ名前のキャラは新しく作らない）
  const existing = store.current.characters;
  let next = existing.length;
  const preview = chosen.map((c) => {
    const same = existing.find((x) => x.name.trim() === c.name);
    if (same) return { c, label: same.label, note: same.look ? '登録済み' : '登録済み（目印を入れます）' };
    const label = String.fromCharCode(65 + (next++ % 26));
    return { c, label, note: '' };
  });

  return (
    <div className="cb-paste">
      <button className="btn wide" onClick={() => void fromClipboard()}>
        <Icon name="paste" size={18} /> コピーした文を貼り付ける
      </button>
      <textarea
        className="cb-paste-input"
        value={text}
        onChange={(e) => read(e.target.value)}
        placeholder="ここに長押しして「ペースト」でも貼り付けられます"
        rows={3}
        aria-label="CHARACTER BASE からコピーした文"
      />
      {err && <p className="cb-paste-err">{err}</p>}
      {data && (
        <>
          <div className="dialogue-label">どのキャラを入れる？</div>
          <div className="chip-list">
            {data.works.map((w) => (
              <button key={w.id} className={`chip ${workId === w.id ? 'active' : ''}`} onClick={() => setWorkId(w.id)}>
                {w.title}（{w.characterIds.length}人）
              </button>
            ))}
            <button className={`chip ${workId === 'pick' ? 'active' : ''}`} onClick={() => setWorkId('pick')}>
              1人ずつ選ぶ
            </button>
          </div>
          {workId === 'pick' && (
            <div className="chip-list">
              {data.characters.map((c) => (
                <button
                  key={c.id}
                  className={`chip ${picked.has(c.id) ? 'active' : ''}`}
                  onClick={() => {
                    const s = new Set(picked);
                    if (s.has(c.id)) s.delete(c.id);
                    else s.add(c.id);
                    setPicked(s);
                  }}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
          {preview.length > 0 && (
            <ul className="cb-paste-preview">
              {preview.map(({ c, label, note }) => (
                <li key={c.id}>
                  <span>
                    <b>{label}</b>　{c.name}
                    {note && <em>　{note}</em>}
                  </span>
                  {c.look && <small>目印：{c.look}</small>}
                </li>
              ))}
            </ul>
          )}
          <button
            className="btn btn-primary wide"
            disabled={chosen.length === 0}
            onClick={() => {
              let r = { added: 0, updated: 0 };
              store.update((d) => {
                r = registerCbCharacters(d, chosen);
              });
              toast(r.added || r.updated ? `${r.added}人を登録しました${r.updated ? `（${r.updated}人は目印を入れました）` : ''}` : '全員すでに登録されていました');
              onDone();
            }}
          >
            {chosen.length ? `${chosen.length}人を登録する` : 'キャラを選んでください'}
          </button>
        </>
      )}
      <p className="hint">参照画像は入りません。今までどおり、作画AIに渡すときに添付してください。</p>
    </div>
  );
}
