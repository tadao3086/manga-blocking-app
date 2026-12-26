// ============================================================
// マンガづくりの工程（1.22.0）：3アプリ共通の5段の帯と「今ここ」
//  ①キャラ（CHARACTER BASE）→ ②話・文字（MANGA MASTER BASE）→ ③コマ割り（MANGA BLOCKING）
//  → ④作画（外のAI）→ ⑤検収・採用（MANGA MASTER BASE）
// iPhone ではホーム画面アプリどうしをリンクで開くと Safari で開き、保存場所が別なので作品が見えない。
// そのため、ほかの段は押してもリンクで開かず「ホーム画面の〇〇を開いてください」と案内するだけにする（2026-12-10 本人と決定）。
// 同じ帯を CHARACTER BASE・MANGA MASTER BASE にも置く（見た目・言葉をそろえる）。
// ============================================================
import { useState } from 'react';

export interface FlowStep {
  no: number;
  name: string;
  /** 帯の中の表示（狭い画面で変な所で折り返さないよう、区切りのよい所で改行） */
  label: string;
  app: string;
  /** ホーム画面の名前（案内に使う）。外のAIは null */
  home: string | null;
  what: string;
}
export const FLOW_STEPS: FlowStep[] = [
  { no: 1, name: 'キャラ', label: 'キャラ', app: 'CHARA', home: 'CHARA BASE', what: 'キャラの設定を決めて、「キャラをコピー」で渡します' },
  { no: 2, name: '話・文字', label: '話・文字', app: 'MMB', home: 'M.M.BASE', what: 'ストーリーとテキストネームを作ります' },
  { no: 3, name: 'コマ割り', label: 'コマ\n割り', app: 'BLOCKING', home: 'M.BLOCKING', what: 'コマを割り、棒人間と吹き出しを置いて、画像ネームを作ります。1ページずつでも進められます' },
  { no: 4, name: '作画', label: '作画', app: '外のAI', home: null, what: 'ChatGPT や Gemini に、書き出した資料を渡して描いてもらいます' },
  { no: 5, name: '検収・採用', label: '検収\n採用', app: 'MMB', home: 'M.M.BASE', what: '描いてもらった原稿を取り込み、採用を決めます' },
];

const KEY = 'mnt-flow-folded';

export function FlowBar({ here }: { here: number }) {
  const [folded, setFolded] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  const [info, setInfo] = useState<FlowStep | null>(null);
  const fold = (v: boolean) => {
    setFolded(v);
    try {
      localStorage.setItem(KEY, v ? '1' : '0');
    } catch {
      /* 覚えられなくても動く */
    }
  };
  return (
    <section className={`flow-bar ${folded ? 'folded' : ''}`} aria-label="マンガづくりの工程">
      <button className="flow-head" onClick={() => fold(!folded)} aria-expanded={!folded}>
        <span>マンガづくりの工程</span>
        <span className="flow-here">{folded ? `今ここ：${here}. ${FLOW_STEPS[here - 1].name}` : 'たたむ'}</span>
      </button>
      {!folded && (
        <>
          <div className="flow-steps">
            {FLOW_STEPS.map((s) => (
              <button
                key={s.no}
                className={`flow-step ${s.no === here ? 'here' : ''} ${s.home ? '' : 'outside'}`}
                aria-current={s.no === here ? 'step' : undefined}
                onClick={() => setInfo(info?.no === s.no ? null : s)}
              >
                <b>{s.no}</b>
                <span className="flow-label">{s.label}</span>
                <small>{s.no === here ? '今ここ' : s.app}</small>
              </button>
            ))}
          </div>
          {info && (
            <p className="flow-info">
              {info.no === here
                ? `今ここ：${info.what}。`
                : info.home
                  ? `${info.no}. ${info.name}：${info.what}。ホーム画面の「${info.home}」を開いてください。`
                  : `${info.no}. ${info.name}：${info.what}。書き出し画面で資料を作れます。`}
            </p>
          )}
        </>
      )}
    </section>
  );
}
