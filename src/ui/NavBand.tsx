// ============================================================
// 「次の一歩」の帯：6つの目盛り＋次にやること＋その場所へのボタン。
// タップで細くたためる（たたんだ状態は端末に覚える）。
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { nextStep, STEPS, type NavAction } from '../core/nextStep';
import type { ProjectDoc } from '../core/types';
import { Icon } from './Icon';
import { addSkip, clearSkips, loadFolded, loadSkips, saveFolded, setIntent } from './navIntent';
import { navigate } from './router';
import { TutorialBand } from './TutorialBand';
import { isTutorialProject, onTutorialChange } from './tutorialState';

export function runNavAction(projectId: string, a: NavAction) {
  if (a.kind === 'export') {
    navigate({ name: 'export', projectId });
    return;
  }
  if (a.kind !== 'page') setIntent(a);
  const panelId = a.kind === 'add-figure' ? a.panelId : a.kind === 'fig-char' ? a.panelId : null;
  if (panelId) navigate({ name: 'panel', projectId, pageId: a.pageId, panelId });
  else navigate({ name: 'editor', projectId, pageId: a.pageId });
}

/** 練習用の作品ならチュートリアルの帯、それ以外は「次の一歩」の帯 */
export function NavBand(props: { doc: ProjectDoc; preferPageId?: string | null; prefix?: string; toast?: (t: string) => void; where?: 'editor' | 'other' }) {
  const [tut, setTut] = useState(() => isTutorialProject(props.doc.id));
  useEffect(() => {
    setTut(isTutorialProject(props.doc.id));
    return onTutorialChange(() => setTut(isTutorialProject(props.doc.id)));
  }, [props.doc.id]);
  return tut ? <TutorialBand doc={props.doc} toast={props.toast} where={props.where} /> : <StepBand {...props} />;
}

function StepBand({ doc, preferPageId, prefix }: { doc: ProjectDoc; preferPageId?: string | null; prefix?: string }) {
  const [skips, setSkips] = useState(() => loadSkips(doc.id));
  useEffect(() => setSkips(loadSkips(doc.id)), [doc.id]);
  const [folded, setFolded] = useState(loadFolded);
  const s = useMemo(() => nextStep(doc, { preferPageId, skips }), [doc, preferPageId, skips]);

  const toggle = () => {
    setFolded(!folded);
    saveFolded(!folded);
  };

  const bar = (
    <div className="nav-steps" aria-hidden="true">
      {STEPS.map((st, i) => (
        <span key={st.key} className={`nav-seg ${i < s.index ? 'done' : i === s.index ? 'now' : ''}`} />
      ))}
    </div>
  );
  const head = `${s.index + 1}/${STEPS.length} ${STEPS[s.index].label}`;

  if (folded) {
    return (
      <button className="nav-band folded" onClick={toggle} aria-label={`次の一歩を広げる（${head}）`}>
        {bar}
        <span className="nav-head">{prefix ? `${prefix}・` : ''}{head}</span>
        <Icon name="down" size={16} />
      </button>
    );
  }

  return (
    <section className="nav-band" aria-label="次の一歩">
      <button className="nav-fold" onClick={toggle} aria-label="次の一歩をたたむ">
        {bar}
        <span className="nav-head">{prefix ? `${prefix}・` : ''}{head}</span>
        <Icon name="up" size={16} />
      </button>
      <div className="nav-body">
        <span className="nav-title">{s.title}</span>
        <button className="btn btn-small nav-go" onClick={() => runNavAction(doc.id, s.action)}>
          {s.button}
        </button>
      </div>
      {(s.skipKey || skips.size > 0) && (
        <div className="nav-sub">
          {s.skipKey && (
            <button className="nav-link" onClick={() => setSkips(addSkip(doc.id, s.skipKey!))}>
              {s.skipLabel}
            </button>
          )}
          {skips.size > 0 && (
            <button
              className="nav-link muted"
              onClick={() => {
                clearSkips(doc.id);
                setSkips(new Set());
              }}
            >
              飛ばした案内を戻す（{skips.size}）
            </button>
          )}
        </div>
      )}
    </section>
  );
}
