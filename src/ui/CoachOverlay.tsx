// ============================================================
// コーチマーク形式のチュートリアル（1.9.0〜）
// ・次に触る所だけを明るく残して、まわりを暗くする（暗さは見た目だけ。どこでも触れる）
// ・明るい所のまわりで輪が脈打ち（ホットスポット）、すぐ横に小さな吹き出し（ツールチップ）
// ・ドラッグ・ピンチ・長押しは、指のアニメで見せる
// ・できたら ✓ とほめ言葉を1秒出して自動で次へ。コースの最後は紙吹雪
// ============================================================
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { COURSES, type Course, type LessonCtx, type LessonTarget, type LessonGesture } from '../core/lessons';
import type { ProjectDoc } from '../core/types';
import { openSampleProject, runLessonGo } from './lessonGo';
import { tutorialPanels } from '../core/tutorial';
import { startCourse } from './courseStart';
import { Icon } from './Icon';
import { navigate } from './router';
import { loadDoneCourses, markCourseDone, saveTutorial } from './tutorialState';

interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
  hint: string;
  id: string;
}

const ON_CANVAS = new Set(['figure', 'bubble', 'part', 'panel', 'handle-scale', 'handle-rot', 'handle-tail', 'tpanel-0', 'tpanel-1', 'tpanel-2', 'tpanel-3', 'tpanel-4']);

/** 画面に見えている、いちばん上の候補を探す（シートの下に隠れているものは使わない）。
 *  判定のあいだだけ、チュートリアル自身の吹き出しを見えないことにする */
function findSpot(step: SpotStep, resolve: (id: string) => string): Spot | null {
  const own = [...document.querySelectorAll<HTMLElement>('.coach-layer, .coach-pill')];
  own.forEach((e) => (e.style.visibility = 'hidden'));
  try {
    return findSpotInner(step, resolve);
  } finally {
    own.forEach((e) => (e.style.visibility = ''));
  }
}

function findSpotInner(step: SpotStep, resolve: (id: string) => string): Spot | null {
  const targets = [...(step.targets ?? [])];
  // ページの上の部品が画面の外に出ているときは、「全体」で戻してもらう
  // 前の手順のシートが開いたままのときは、まず閉じてもらう（シートの中で操作する手順＝hint ありは除く）
  if (!step.hint) targets.push({ id: 'sheet-close', hint: 'まず ✕ でとじよう' });
  if (targets.some((t) => ON_CANVAS.has(t.id))) targets.push({ id: 'fit', hint: '見つからないときは「全体」をタップ' });
  // ページ一覧にいるときは、ページを開いてもらう
  targets.push({ id: 'page-open', hint: 'ページをタップして開こう' });
  for (const t of targets) {
    const els = document.querySelectorAll<Element>(resolve(t.id));
    for (const el of els) {
      let r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      // コマのバーの横にずらす列（1.29.0）で隠れているボタンは、見える所までずらしてから測り直す
      const strip = el.closest('.tool-scroll');
      if (strip) {
        const sr = strip.getBoundingClientRect();
        if (r.left < sr.left - 1 || r.right > sr.right + 1) {
          el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          r = el.getBoundingClientRect();
        }
      }
      const off = r.top < 0 || r.bottom > window.innerHeight || r.right < 0 || r.left > window.innerWidth;
      // シートの中で下に隠れているボタンは、見える所までスクロールしてから測り直す
      if (off && el.closest('.sheet')) {
        el.scrollIntoView({ block: 'center' });
        r = el.getBoundingClientRect();
      }
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) continue;
      // 真ん中を触ったときに、本当にその部品に届くか（上にシートなどが重なっていないか）
      const cx = Math.min(Math.max(r.left + r.width / 2, 1), window.innerWidth - 1);
      const cy = Math.min(Math.max(r.top + r.height / 2, 1), window.innerHeight - 1);
      const hit = document.elementFromPoint(cx, cy);
      const area = t.id === 'canvas' || t.id === 'panel' || t.id.startsWith('tpanel-');
      // コマのような広い所は、上に人物がいても「キャンバスの中」なら触れる場所とみなす
      if (area) {
        if (t.id !== 'canvas' && hit && !hit.closest('[data-tour="canvas"]')) continue;
      } else if (hit && hit !== el && !el.contains(hit) && !hit.closest?.(resolve(t.id))) continue;
      return { x: r.left, y: r.top, w: r.width, h: r.height, hint: t.hint, id: t.id };
    }
  }
  return null;
}

const PAD = 6;

/** 光らせる候補（手順そのもの、またはチェックリストのまだの項目） */
interface SpotStep {
  targets?: LessonTarget[];
  hint?: string;
  gesture?: LessonGesture;
}

export function CoachOverlay({
  doc,
  toast,
  course,
  step: i,
  ctx,
  onStep,
}: {
  doc: ProjectDoc;
  toast?: (t: string) => void;
  course: Course;
  step: number;
  ctx: LessonCtx;
  onStep: (n: number) => void;
}) {
  const steps = course.steps;
  const st = steps[i];
  const last = i === steps.length - 1;
  const ok = st.done(ctx);
  // チェックリストの手順は、まだの項目のうち最初のものを案内する
  const checkState = (st.checks ?? []).map((k) => k.done(ctx));
  const activeIdx = checkState.findIndex((d) => !d);
  const active = activeIdx >= 0 ? st.checks![activeIdx] : null;
  const spotKey = `${course.id}:${i}:${activeIdx}`;
  const spotStep: SpotStep = useMemo(
    () => (active ? { targets: active.targets, hint: active.hint, gesture: active.gesture } : st),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spotKey],
  );
  const gesture = spotStep.gesture;
  const [showSample, setShowSample] = useState(false);
  const [showTn, setShowTn] = useState(false);

  // 「tpanel-N」は、練習の作品で読む順 N 番目のコマ
  const panelIds = tutorialPanels(doc).join(',');
  const resolve = useMemo(() => {
    const ids = panelIds.split(',');
    return (id: string) => {
      const m = /^tpanel-(\d)$/.exec(id);
      if (m) return ids[Number(m[1])] ? `[data-panel="${ids[Number(m[1])]}"]` : '[data-none]';
      return `[data-tour="${id}"]`;
    };
  }, [panelIds]);

  // 光らせる場所：画面が動いても追いかける
  const [spot, setSpot] = useState<Spot | null>(null);
  useLayoutEffect(() => {
    let raf = 0;
    let prev = '\u0000';
    const tick = () => {
      const s = findSpot(spotStep, resolve);
      const key = s ? `${Math.round(s.x)},${Math.round(s.y)},${Math.round(s.w)},${Math.round(s.h)},${s.hint}` : '';
      if (key !== prev) {
        prev = key;
        setSpot(s);
      }
      raf = window.setTimeout(tick, 200) as unknown as number;
    };
    tick();
    return () => window.clearTimeout(raf);
  }, [spotStep, resolve]);

  // できたら：ほめる → 1.1秒後に次へ（最後は紙吹雪）
  const [cheer, setCheer] = useState<'step' | 'course' | null>(null);
  const handled = useRef('');
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  useEffect(() => {
    const key = `${course.id}:${i}`;
    if (!ok || handled.current === key) return;
    handled.current = key;
    if (last) {
      markCourseDone(course.id);
      setCheer('course');
      return;
    }
    setCheer('step');
    const t = window.setTimeout(() => {
      setCheer(null);
      onStepRef.current(i + 1);
    }, 1100);
    return () => window.clearTimeout(t);
  }, [ok, i, last, course.id]);

  const [small, setSmall] = useState(false);
  const quit = () => saveTutorial(null);

  if (cheer === 'course') {
    const done = loadDoneCourses();
    const next = COURSES.find((c) => c.create && !done.has(c.id) && c.id !== course.id);
    return createPortal(
      <div className="coach-finish" role="dialog" aria-label="コース完了">
        <Confetti />
        <div className="coach-finish-card">
          <div className="coach-check big">
            <Icon name="check" size={34} />
          </div>
          <div className="coach-finish-title">「{course.name}」コース完了！</div>
          <p className="coach-finish-text">{st.praise ?? 'おつかれさまでした'}</p>
          <div className="coach-finish-actions">
            {course.id === 'sample' && (
              <button
                className="btn btn-primary"
                onClick={async () => {
                  saveTutorial(null);
                  if (!(await openSampleProject())) toast?.('お手本を開けませんでした（電波のある所で、もう一度）');
                }}
              >
                お手本の作品を開いて見比べる
              </button>
            )}
            {next && course.id !== 'sample' && (
              <button
                className="btn btn-primary"
                onClick={() => {
                  saveTutorial(null);
                  void startCourse(next);
                }}
              >
                次は「{next.name}」
              </button>
            )}
            <button
              className="btn"
              onClick={() => {
                saveTutorial(null);
                navigate({ name: 'home' });
              }}
            >
              ホームへ
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  const head = `${course.name} ${i + 1} / ${steps.length}`;
  if (small) {
    return createPortal(
      <button className="coach-pill" onClick={() => setSmall(false)} aria-label={`チュートリアルを開く（${head}）`}>
        <Icon name="info" size={16} />
        {head}
      </button>,
      document.body,
    );
  }

  // 吹き出しの置き場所：光らせた所が下半分なら上に、上半分なら下に
  const sheetEl = document.querySelector('.sheet');
  const sheetOpen = !!sheetEl;
  // シートが低いときは、案内をシートの上の空いた所に出す（シートの中身を隠さない）
  const sheetTop = sheetEl ? sheetEl.getBoundingClientRect().top : 0;
  const roomAbove = sheetTop > 230;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // 画面の大部分（キャンバス全体など）は暗くしない：指のアニメだけ見せる
  const big = !!spot && spot.w * spot.h > vw * vh * 0.4;
  const hole = spot && !big ? { x: spot.x - PAD, y: spot.y - PAD, w: spot.w + PAD * 2, h: spot.h + PAD * 2 } : null;
  const below = hole ? hole.y + hole.h / 2 < vh * 0.5 : false;
  const tipStyle: React.CSSProperties = hole
    ? below
      ? { top: Math.min(hole.y + hole.h + 14, vh - 190) }
      : { bottom: Math.max(vh - hole.y + 14, 12) }
    : sheetOpen && roomAbove
      ? { bottom: window.innerHeight - sheetTop + 10 }
      : big || sheetOpen
      ? { bottom: sheetOpen ? 'calc(12px + env(safe-area-inset-bottom))' : 'calc(96px + env(safe-area-inset-bottom))' }
      : { top: 'calc(64px + env(safe-area-inset-top))' };
  const arrowLeft = hole ? Math.min(Math.max(hole.x + hole.w / 2 - 12 - 6, 18), vw - 24 - 30) : 0;
  // コマは、人物のいない左上あたりを指す
  const corner = !!spot && (spot.id === 'panel' || spot.id.startsWith('tpanel-'));
  const gx = hole ? hole.x + hole.w * (corner ? 0.25 : 0.5) : spot ? spot.x + spot.w / 2 : vw / 2;
  const gy = hole ? hole.y + hole.h * (corner ? 0.25 : 0.5) : spot ? spot.y + spot.h * 0.4 : vh / 2;
  const showHand = !!gesture && !cheer && (!!hole || gesture === 'pinch');

  return createPortal(
    <div className="coach-layer" aria-live="polite">
      {hole && !cheer && (
        <>
          <svg className="coach-dim" width={vw} height={vh} aria-hidden="true">
            <defs>
              <mask id="coach-hole">
                <rect width={vw} height={vh} fill="#fff" />
                <rect x={hole.x} y={hole.y} width={hole.w} height={hole.h} rx={12} fill="#000" />
              </mask>
            </defs>
            <rect width={vw} height={vh} fill="rgba(12,22,20,0.55)" mask="url(#coach-hole)" />
          </svg>
          <span className="coach-ring" style={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }} />
          <span className="coach-ring pulse" style={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }} />
        </>
      )}
      {showHand && (
        <span className={`coach-hand ${gesture}`} style={{ left: gx, top: gy }} aria-hidden="true">
          {gesture === 'pinch' ? (
            <>
              <i className="dot a" />
              <i className="dot b" />
            </>
          ) : (
            <>
              {gesture === 'longpress' && <i className="press" />}
              <Icon name="hand" size={30} />
            </>
          )}
        </span>
      )}
      {cheer === 'step' && (
        <div className="coach-cheer">
          <div className="coach-check">
            <Icon name="check" size={30} />
          </div>
          <div className="coach-cheer-text">{st.praise ?? 'できた！'}</div>
        </div>
      )}
      {!cheer && (
        <div className={`coach-tip ${hole ? (below ? 'below' : 'above') : big ? 'float' : 'free'}`} style={tipStyle}>
          {hole && <span className="coach-arrow" style={{ left: arrowLeft }} />}
          <div className="coach-tip-head">
            <span className="coach-step">{head}</span>
            <button className="coach-x" onClick={() => setSmall(true)} aria-label="小さくする">
              <Icon name="down" size={16} />
            </button>
          </div>
          <div className="coach-title">{st.title}</div>
          <div className="coach-hint">{spot?.hint ?? spotStep.hint ?? st.hint ?? ''}</div>
          {st.checks && st.checks.length > 1 && (
            <ul className="coach-checks">
              {st.checks.map((k, n) => (sheetOpen && n !== activeIdx) ? null : (
                <li key={k.label} className={checkState[n] ? 'done' : n === activeIdx ? 'now' : ''}>
                  <span className="mark" aria-hidden="true">{checkState[n] ? '✓' : ''}</span>
                  {k.label}
                </li>
              ))}
            </ul>
          )}
          {!sheetOpen && (st.go || course.sampleImage || st.textName) && (
            <div className="coach-extras">
              {st.go && (
                <button
                  className="coach-chip go"
                  onClick={() => {
                    if (!runLessonGo(doc, st.go!)) {
                      toast?.('先に「コマを割ろう」をすませましょう');
                      onStep(0);
                    }
                  }}
                >
                  {st.goLabel}
                </button>
              )}
              {course.sampleImage && (
                <button className="coach-chip" onClick={() => setShowSample(true)}>
                  お手本
                </button>
              )}
              {st.textName && (
                <button className={`coach-chip ${showTn ? 'on' : ''}`} onClick={() => setShowTn(!showTn)}>
                  テキストネーム
                </button>
              )}
            </div>
          )}
          {showTn && st.textName && <pre className="coach-tn">{st.textName}</pre>}
          <div className="coach-foot">
            <span className="coach-dots" aria-hidden="true">
              {steps.map((_, k) => (
                <i key={k} className={k < i ? 'done' : k === i ? 'now' : ''} />
              ))}
            </span>
            <button className="coach-link" onClick={quit}>
              やめる
            </button>
            <button className="coach-next" onClick={() => (last ? (markCourseDone(course.id), setCheer('course')) : onStep(i + 1))}>
              スキップ
            </button>
          </div>
        </div>
      )}
      {showSample && course.sampleImage && (
        <button className="guide-zoom coach-zoom" onClick={() => setShowSample(false)} aria-label="お手本を閉じる">
          <img src={course.sampleImage} alt="お手本の画像ネーム" />
        </button>
      )}
    </div>,
    document.body,
  );
}

/** コース完了の紙吹雪（1.6秒で消える） */
function Confetti() {
  const pieces = Array.from({ length: 36 }, (_, k) => k);
  const colors = ['#f6a524', '#1d9e75', '#e0457b', '#5b8def', '#ffd23f'];
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((k) => (
        <i
          key={k}
          style={{
            left: `${(k * 37) % 100}%`,
            background: colors[k % colors.length],
            animationDelay: `${(k % 9) * 0.05}s`,
            transform: `rotate(${k * 23}deg)`,
          }}
        />
      ))}
    </div>
  );
}
