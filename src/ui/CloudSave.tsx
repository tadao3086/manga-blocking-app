// クラウド保存（1.41.0）の画面の部品：ホームの状態の帯・お知らせ・くわしい画面
import { useEffect, useState } from 'react';
import { loadLink } from '../core/mmbLink';
import { clearCopies, cloudInfo, syncAll, useCloud, type CloudStatus } from '../state/cloud';
import { Icon } from './Icon';

const fmt = (t: number) => new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
export function cloudLine(s: CloudStatus): string {
  if (s.phase === 'running' && s.progress) return s.progress;
  if (s.phase === 'error') return 'まだ保存できていない変更があります';
  return s.savedAt ? `保存済み（${fmt(s.savedAt)}）` : '合わせています…';
}

/** ホームのいちばん上：重なった作品・保存できていない変更のお知らせ */
export function CloudNotice({ onOpen }: { onOpen: () => void }) {
  const s = useCloud();
  if (s.phase === 'off') return null;
  return (
    <>
      {s.copies.length > 0 && (
        <div className="notice-card" role="status">
          <strong>2つの端末で直していた作品を、両方残しました</strong>
          <p>この端末の分は「{s.copies.join('」「')}」です。見比べて、いらない方を削除してください。</p>
          <button className="btn btn-small" onClick={clearCopies}>わかった</button>
        </div>
      )}
      {s.phase === 'error' && (
        <div className="notice-card" role="status">
          <strong>まだクラウドに保存できていない変更があります</strong>
          <p>{s.error}</p>
          <button className="btn btn-small" onClick={onOpen}>くわしく見る</button>
        </div>
      )}
    </>
  );
}

/** つないだ状態の画面に出す、クラウド保存の状態 */
export function CloudPanel() {
  const s = useCloud();
  const [info, setInfo] = useState<{ works: number; used: number; max: number } | null>(null);
  useEffect(() => {
    let live = true;
    const l = loadLink();
    if (l) cloudInfo(l).then((r) => live && setInfo(r)).catch(() => undefined);
    return () => { live = false; };
  }, [s.savedAt]);
  const mb = (n: number) => `${Math.round(n / 1_000_000)}MB`;
  return (
    <div className="cloud-panel">
      <strong>クラウド保存</strong>
      <p className={`cloud-state ${s.phase === 'error' ? 'bad' : ''}`} role="status">
        <Icon name={s.phase === 'error' ? 'info' : 'check'} size={18} /> {cloudLine(s)}
      </p>
      {s.error && <p className="mmb-err">{s.error}</p>}
      {info && <p className="hint">クラウドの作品：{info.works}つ　／　置き場の残り：{mb(Math.max(0, info.max - info.used))}（{mb(info.max)}のうち。MANGA MASTER BASE の分も合わせて）</p>}
      <button className="btn btn-primary mmb-wide" disabled={s.phase === 'running'} onClick={() => void syncAll()}>
        {s.phase === 'running' ? '合わせています…' : 'いま合わせる'}
      </button>
      <p className="hint">
        作品・下敷き・仕上げページを、あなたのMANGA MASTER BASEに自動で保存します。つないだ端末どうしで同じ中身になり、ホーム画面のアイコンを消しても、入れ直してつなぐと戻ります。サンプル作品は保存しません。
      </p>
    </div>
  );
}
