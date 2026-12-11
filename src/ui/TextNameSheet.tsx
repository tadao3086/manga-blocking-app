// コマごとのテキストネーム（任意のメモ）。補助情報シートにそのまま書き出される
// 下に「このコマのひな形」を見るだけの表示で出す（今の吹き出しの位置・話者・セリフから毎回作る）
import { useState } from 'react';
import { copyText } from './GuideScreen';
import { Sheet } from './Sheet';

export function TextNameSheet({
  initial,
  label,
  template,
  toast,
  onSave,
  onClose,
}: {
  initial: string;
  label: string;
  template: string;
  toast: (t: string) => void;
  onSave: (v: string) => void;
  onClose: () => void;
}) {
  const [v, setV] = useState(initial);
  const close = () => {
    onSave(v);
    onClose();
  };
  return (
    <Sheet title={`テキストネーム：${label}`} onClose={close}>
      <p className="hint">
        このコマのメモです（任意）。補助情報シートの「テキストネーム」欄にそのまま書き出されます。
        セリフはテキストネームの本文で指示し、ここでは「誰が・何をする」などの補足に使うと分かりやすくなります。
      </p>
      <textarea data-tour="textname-input" className="text-area" rows={4} value={v} onChange={(e) => setV(e.target.value)} placeholder="例）Aが振り向いて驚く。背景は放課後の教室" />

      <h4 className="sheet-sub">このコマのひな形（見るだけ）</h4>
      <p className="hint">今の吹き出しの位置・話者から自動で作っています（吹き出しを動かすと変わります）。表情・しぐさとセリフは、コピーしてメモアプリなどで埋めてください。</p>
      <div className="text-card">
        <pre className="text-preview" aria-label="このコマのひな形">{template}</pre>
        <div className="text-actions">
          <button className="btn btn-small" onClick={() => void copyText(template, 'このコマのひな形', toast)}>
            コピー
          </button>
        </div>
      </div>

      <div className="sheet-actions">
        <button className="btn btn-primary" data-tour="textname-save" onClick={close}>
          決定
        </button>
      </div>
    </Sheet>
  );
}
