// ============================================================
// はじめて開いたときの案内（ウォークスルー3枚＋「マンガ作りは初めて？」）
// ・横にめくる（指でスワイプ・「次へ」）。点で何枚目かを示し、いつでもスキップできる
// ・最後の質問で、おすすめのコースを決める（飛ばしてもよい）
// ============================================================
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { courseById, type CourseId } from '../core/lessons';
import { Icon } from './Icon';
import { saveRecommend, setWelcomeDone } from './onboardingState';

const SLIDES = [
  {
    title: '人形を置いて、ネームを作る',
    body: 'コマを割って、パペットマン（関節で動く人形）を置くだけ。絵が苦手でも大丈夫。',
    img: '/samples/sample-tsukuru-name.png',
  },
  {
    title: 'ChatGPTに渡す',
    body: '書き出した画像ネーム・キャラの絵・指示文を、ChatGPTにそのまま渡します。',
    img: null,
  },
  {
    title: 'マンガが完成！',
    body: '人形の位置やポーズのとおりに、ChatGPTがキャラを描いてくれます。',
    img: '/samples/sample-tsukuru-result.jpg',
  },
] as const;

const CHOICES: { label: string; sub: string; course: CourseId | null }[] = [
  { label: 'はじめて', sub: '操作のきほんから覚えたい', course: 'common' },
  { label: '少しやったことがある', sub: 'コマ割りとページの操作を練習したい', course: 'panel' },
  { label: 'すぐ作りたい', sub: 'チュートリアルはあとで', course: null },
];

export function Welcome({ onDone }: { onDone: (startCourse: CourseId | null) => void }) {
  const [i, setI] = useState(0);
  const last = SLIDES.length; // 最後は質問
  const startX = useRef<number | null>(null);

  const finish = (course: CourseId | null) => {
    setWelcomeDone();
    if (course) saveRecommend(course);
    onDone(course);
  };

  return createPortal(
    <div
      className="welcome"
      role="dialog"
      aria-label="はじめての案内"
      onPointerDown={(e) => (startX.current = e.clientX)}
      onPointerUp={(e) => {
        if (startX.current === null) return;
        const dx = e.clientX - startX.current;
        startX.current = null;
        if (dx < -50 && i < last) setI(i + 1);
        if (dx > 50 && i > 0) setI(i - 1);
      }}
    >
      <div className="welcome-top">
        <img src="/icons/icon-192.png" alt="" className="welcome-logo" />
        {i < last && (
          <button className="welcome-skip" onClick={() => setI(last)}>
            スキップ
          </button>
        )}
      </div>

      {i < last ? (
        <div className="welcome-slide" key={i}>
          <div className="welcome-art">
            {SLIDES[i].img ? (
              <img src={SLIDES[i].img!} alt="" />
            ) : (
              <div className="welcome-flow" aria-hidden="true">
                <div className="flow-row">
                  <span className="flow-tile">
                    <img src="/samples/sample-tsukuru-name.png" alt="" />
                    画像ネーム
                  </span>
                  <span className="flow-tile">
                    <Icon name="user" size={30} />
                    キャラの絵
                  </span>
                  <span className="flow-tile">
                    <Icon name="copy" size={30} />
                    指示文
                  </span>
                </div>
                <span className="flow-arrow">↓</span>
                <span className="flow-gpt">ChatGPT</span>
              </div>
            )}
          </div>
          <div className="welcome-no">{i + 1} / {SLIDES.length}</div>
          <h2 className="welcome-title">{SLIDES[i].title}</h2>
          <p className="welcome-body">{SLIDES[i].body}</p>
        </div>
      ) : (
        <div className="welcome-slide" key="q">
          <h2 className="welcome-title q">マンガ作りは初めて？</h2>
          <p className="welcome-body">答えに合わせて、おすすめのチュートリアルを用意します。</p>
          <div className="welcome-choices">
            {CHOICES.map((c) => (
              <button key={c.label} className="welcome-choice" onClick={() => finish(c.course)}>
                <strong>{c.label}</strong>
                <small>{c.course ? `${c.sub} → 「${courseById(c.course).name}」から` : c.sub}</small>
              </button>
            ))}
          </div>
          <button className="welcome-later" onClick={() => finish(null)}>
            答えずに始める
          </button>
        </div>
      )}

      <div className="welcome-foot">
        <span className="welcome-dots" aria-hidden="true">
          {[...SLIDES, null].map((_, k) => (
            <i key={k} className={k === i ? 'now' : ''} />
          ))}
        </span>
        {i < last && (
          <button className="welcome-next" onClick={() => setI(i + 1)}>
            次へ
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
