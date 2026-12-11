// ============================================================
// チュートリアルの帯：練習用の作品でだけ、「次の一歩」の帯の代わりに出す。
// コース（共通・人物…・見本）の手順・やること・できたかの判定・次へ。タップで細くたためる。
// 判定のため、手順を始めたときの作品（base）と、そのあと届いた合図を覚えておく。
// ============================================================
import { useEffect, useState } from 'react';
import { courseById, type LessonCtx } from '../core/lessons';
import { TUTORIAL_SAMPLE_PROJECT, tutorialPanels } from '../core/tutorial';
import type { ProjectDoc } from '../core/types';
import { readProjectFile, saveImported } from './backup';
import { CoachOverlay } from './CoachOverlay';
import { Icon } from './Icon';
import { onSignal, resetSignals, signalsSinceReset } from './lessonSignals';
import { loadFolded, saveFolded, setIntent } from './navIntent';
import { navigate } from './router';
import { loadTutorial, markCourseDone, onTutorialChange, saveTutorial } from './tutorialState';

// 手順を始めたときの作品（画面を移っても消えないように、ここに持つ）
let baseKey = '';
let baseDoc: ProjectDoc | null = null;

export function TutorialBand({ doc, toast, where }: { doc: ProjectDoc; toast?: (t: string) => void; where?: 'editor' | 'other' }) {
  const [state, setState] = useState(loadTutorial);
  useEffect(() => onTutorialChange(() => setState(loadTutorial())), []);
  const [, setTick] = useState(0);
  useEffect(() => onSignal(() => setTick((t) => t + 1)), []);
  const [folded, setFolded] = useState(loadFolded);
  const [zoom, setZoom] = useState(false);
  if (!state || state.projectId !== doc.id) return null;

  const course = courseById(state.course);
  const steps = course.steps;
  if (steps.length === 0) return null;
  const i = Math.min(Math.max(state.step, 0), steps.length - 1);
  const st = steps[i];
  const last = i === steps.length - 1;

  const key = `${doc.id}:${course.id}:${i}`;
  if (key !== baseKey || !baseDoc) {
    baseKey = key;
    baseDoc = doc;
    resetSignals();
  }
  const ctx: LessonCtx = { doc, base: baseDoc, signals: signalsSinceReset() };
  const ok = st.done(ctx);

  // 光らせて案内するコース：編集画面では重ねて案内、ほかの画面では「続ける」だけ
  if (course.coach) {
    if (where === 'editor') {
      return <CoachOverlay doc={doc} toast={toast} course={course} step={i} ctx={ctx} onStep={(n) => saveTutorial({ projectId: doc.id, course: course.id, step: n })} />;
    }
    return (
      <button className="nav-band tutorial folded" onClick={() => navigate({ name: 'editor', projectId: doc.id, pageId: doc.pageOrder[0] })}>
        <span className="nav-head">
          練習中：{course.name} {i + 1}/{steps.length}　→ 続ける
        </span>
      </button>
    );
  }

  const pageId = doc.pageOrder[0];
  const setStep = (n: number) => saveTutorial({ projectId: doc.id, course: course.id, step: n });
  const toggle = () => {
    setFolded(!folded);
    saveFolded(!folded);
  };
  const finish = () => {
    markCourseDone(course.id);
    saveTutorial(null);
    toast?.(`「${course.name}」コース完了！おつかれさまでした`);
  };

  const go = () => {
    const g = st.go;
    if (!g || !pageId) return;
    if (g.kind === 'export') return navigate({ name: 'export', projectId: doc.id });
    if (g.kind === 'project') return navigate({ name: 'project', projectId: doc.id });
    if (g.kind === 'template') {
      setIntent({ kind: 'template', pageId });
      return navigate({ name: 'editor', projectId: doc.id, pageId });
    }
    if (g.kind === 'panel') {
      const panelId = tutorialPanels(doc)[g.index];
      if (!panelId) {
        toast?.('先に「コマを割る」をすませましょう');
        return setStep(0);
      }
      return navigate({ name: 'panel', projectId: doc.id, pageId, panelId });
    }
    navigate({ name: 'editor', projectId: doc.id, pageId });
  };

  const openSample = async () => {
    try {
      const res = await fetch(TUTORIAL_SAMPLE_PROJECT);
      const file = new File([await res.text()], 'sample.json', { type: 'application/json' });
      const sample = await readProjectFile(file);
      const saved = await saveImported(sample, 'copy');
      markCourseDone(course.id);
      toast?.('お手本の作品を開きました（作品一覧にも入っています）');
      navigate({ name: 'project', projectId: saved.id });
    } catch {
      toast?.('お手本を開けませんでした（電波のある所で、もう一度ためしてください）');
    }
  };

  const bar = (
    <div className="nav-steps" aria-hidden="true">
      {steps.map((_, k) => (
        <span key={k} className={`nav-seg ${k < i ? 'done' : k === i ? 'now' : ''}`} />
      ))}
    </div>
  );
  const head = `${course.name} ${i + 1}/${steps.length}`;

  return (
    <>
      {folded ? (
        <button className="nav-band tutorial folded" onClick={toggle} aria-label={`チュートリアルを広げる（${head}）`}>
          {bar}
          <span className="nav-head">{head} {st.title}{ok ? ' ✓' : ''}</span>
          <Icon name="down" size={16} />
        </button>
      ) : (
        <section className="nav-band tutorial" aria-label="チュートリアル">
          <button className="nav-fold" onClick={toggle} aria-label="チュートリアルをたたむ">
            {bar}
            <span className="nav-head">{head}</span>
            <Icon name="up" size={16} />
          </button>
          <div className="nav-title">
            {st.title}
            {ok && <span className="tutorial-ok"> ✓ できた！</span>}
          </div>
          <ol className="tutorial-todo">
            {(st.todo ?? []).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          {st.textName && (
            <details className="tutorial-tn">
              <summary>このコマのテキストネーム</summary>
              <pre>{st.textName}</pre>
            </details>
          )}
          <div className="tutorial-actions">
            {st.go && (
              <button className="btn btn-small" onClick={go}>
                {st.goLabel}
              </button>
            )}
            {course.sampleImage && (
              <button className="btn btn-small" onClick={() => setZoom(true)}>
                お手本を見る
              </button>
            )}
            {!last ? (
              <button className={`btn btn-small ${ok ? 'btn-primary' : ''}`} onClick={() => setStep(i + 1)}>
                {ok ? '次へ' : 'とばして次へ'}
              </button>
            ) : course.id === 'sample' ? (
              <button className="btn btn-small btn-primary" onClick={() => void openSample()}>
                お手本の作品を開く
              </button>
            ) : (
              <button className={`btn btn-small ${ok ? 'btn-primary' : ''}`} onClick={finish}>
                コースを終える
              </button>
            )}
          </div>
          <div className="nav-sub">
            {i > 0 && (
              <button className="nav-link" onClick={() => setStep(i - 1)}>
                前の手順へ
              </button>
            )}
            <button
              className="nav-link muted"
              onClick={() => {
                if (last) return finish();
                saveTutorial(null);
                toast?.('チュートリアルをやめました（練習の作品はそのまま残ります）');
              }}
            >
              {last ? 'チュートリアルを終える' : 'チュートリアルをやめる'}
            </button>
          </div>
        </section>
      )}
      {zoom && course.sampleImage && (
        <button className="guide-zoom" onClick={() => setZoom(false)} aria-label="お手本を閉じる">
          <img src={course.sampleImage} alt="お手本の画像ネーム" />
        </button>
      )}
    </>
  );
}
