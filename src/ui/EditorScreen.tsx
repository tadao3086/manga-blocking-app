import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { aspectById } from '../core/constants';
import { panelLabels, readingOrder } from '../core/labels';
import { bleed, duplicatePanel, splitPanel, type SplitDir } from '../core/panelOps';
import { GutterControl } from './GutterControl';
import {
  addBubble, addFigure, nudgeNewFigure, addPanel, addPart, applyTemplate, changeAspect, deleteElement, deletePanel,
  flipBubble, reorderElement, reorderPanel, setAllowOverflow, setBubbleShape, setFraming, setLocked, setOwnerAuto,
  CAMERAS, cameraName, composeFigure, COMPOSITIONS, setCamera, setCrop, setOwnerPanel, setPose, setView, updateFigure, updatePart,
  setDialogue,
  placeTarget,
  setSpeaker,
  speakerLabel,
  autoAssign, moveElement, movePanel,
} from '../core/ops';
import { MoreSheet } from './MoreSheet';
import { TemplateCard } from './GuideScreen';
import { panelTemplate, textNameTemplate } from '../core/notes';
import { TextNameSheet } from './TextNameSheet';
import { FRAMINGS } from '../core/figureModel';
import { partName } from '../core/partModel';
import { poseById, VIEWS } from '../core/poses';
import { useProject, type ProjectStore } from '../state/projectStore';
import { BUBBLE_SHAPES } from '../render/BubbleShape';
import { EditorCanvas, type EditorCanvasHandle } from './EditorCanvas';
import { NavBand } from './NavBand';
import { signal } from './lessonSignals';
import { consumeIntent, onIntent } from './navIntent';
import {
  BubbleShapeSheet, CharacterManageSheet, CharacterPickSheet, DialogueSheet, FramingSheet, PartAddSheet, PartKindGrid,
  PoseSheet, ViewSheet,
} from './ElementSheets';
import { Icon } from './Icon';
import { goBack, navigate } from './router';
import { Sheet } from './Sheet';
import { AspectPicker, TemplatePicker } from './TemplatePicker';
import { HistoryButtons, SaveBadge } from './common';

type SheetKind =
  | null | 'page' | 'template' | 'aspect'
  | 'add-figure' | 'pose' | 'view' | 'fig-char' | 'framing'
  | 'add-part' | 'part-kind' | 'part-char'
  | 'shape' | 'speaker' | 'chars'
  | 'bleed' | 'dup-panel' | 'more' | 'camera' | 'textname' | 'tn-template' | 'split';

export function EditorScreen({
  store,
  pageId,
  focusPanelId = null,
  toast,
}: {
  store: ProjectStore;
  pageId: string;
  /** コマ拡大編集のときのコマ */
  focusPanelId?: string | null;
  toast: (t: string) => void;
}) {
  const { doc } = useProject(store);
  const page = doc.pages[pageId];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [returnSheet, setReturnSheet] = useState<SheetKind>(null);
  const canvasRef = useRef<EditorCanvasHandle>(null);
  const [jointMode, setJointMode] = useState(false);
  const [cropMode, setCropMode] = useState(false);
  const [shapeMode, setShapeMode] = useState<{ link: boolean } | null>(null);
  const [pressList, setPressList] = useState<string[] | null>(null);
  /** キャンバスを動かしたら「追加すると入る先」を表示し直すための合図 */
  const [viewTick, setViewTick] = useState(0);
  const pageIndex = doc.pageOrder.indexOf(pageId);

  // 取り消しなどで選択中のものが消えたら選択を外す
  const onThisPage = (id: string | null) =>
    !!id && !!page && (page.panelIds.includes(id) || page.layerOrder.includes(id));
  const selValid = onThisPage(selectedId);
  useEffect(() => {
    if (selectedId && !selValid) setSelectedId(null);
  }, [selectedId, selValid]);

  const selPanel = selValid && selectedId ? doc.panels[selectedId] : undefined;
  const selFig = selValid && selectedId ? doc.figures[selectedId] : undefined;
  const selBub = selValid && selectedId ? doc.bubbles[selectedId] : undefined;
  const selPart = selValid && selectedId ? doc.parts[selectedId] : undefined;

  // 選択が変わったら関節調整を終える
  useEffect(() => {
    setJointMode(false);
    setCropMode(false);
    setShapeMode(null);
  }, [selectedId]);

  // 拡大中のコマが消えたら（取り消しなど）ページ全体に戻る
  const focusExists = !!focusPanelId && !!page && page.panelIds.includes(focusPanelId);
  useEffect(() => {
    if (focusPanelId && page && !focusExists) goBack({ name: 'editor', projectId: doc.id, pageId });
  }, [focusPanelId, focusExists, page, doc.id, pageId]);

  const labels = useMemo(() => (page ? panelLabels(page.panelIds.map((id) => doc.panels[id])) : new Map<string, string>()), [doc.panels, page]);
  const charOf = (id: string | null) => (id ? doc.characters.find((c) => c.id === id) : undefined);
  const where = (panelId: string | null) => (panelId ? labels.get(panelId) ?? 'コマ' : 'コマの外');

  const removeSelected = () => {
    if (!selectedId || !selValid) return;
    const id = selectedId;
    if (selPanel) {
      store.update((d) => deletePanel(d, id));
      toast('コマを削除しました（↶で戻せます）');
    } else {
      store.update((d) => deleteElement(d, id));
      toast(`${selFig ? '人物' : selPart ? 'パーツ' : '吹き出し'}を削除しました（↶で戻せます）`);
    }
    setSelectedId(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else { signal('undo'); store.undo(); }
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selValid && !sheet) {
        e.preventDefault();
        removeSelected();
      } else if (e.key === 'Escape') {
        // シートが開いていれば閉じる。なければ選択を外す
        if (sheet) setSheet(null);
        else setSelectedId(null);
      } else if (e.key.startsWith('Arrow') && selValid && selectedId && !sheet && !mod) {
        // 矢印で少しずつ動かす（⇧を押しながらで大きく）。コマは中の人物ごと動く
        e.preventDefault();
        const step = e.shiftKey ? 10 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const id = selectedId;
        if (selPanel) store.update((d) => movePanel(d, id, dx, dy));
        else
          store.update((d) => {
            moveElement(d, id, dx, dy);
            autoAssign(d, id);
          });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 何かを選んだら、チュートリアルに知らせる
  useEffect(() => {
    if (selectedId) signal('select');
  }, [selectedId]);

  // 「次の一歩」の帯から来たら、頼まれたものを開く
  useEffect(() => {
    const take = () => {
      const a = consumeIntent(pageId, focusPanelId);
      if (!a) return;
      if (a.kind === 'chars') {
        setReturnSheet(null);
        setSheet('chars');
      } else if (a.kind === 'template') {
        setSelectedId(null);
        setSheet('template');
      } else if (a.kind === 'add-figure') {
        setSelectedId(null);
        setSheet('add-figure');
      } else if (a.kind === 'fig-char') {
        setSelectedId(a.figureId);
        setSheet('fig-char');
      }
    };
    take();
    return onIntent(take);
  }, [pageId, focusPanelId]);


  if (!page) {
    return (
      <div className="screen">
        <header className="topbar">
          <button className="icon-btn" data-tour="back-btn" onClick={() => goBack({ name: 'project', projectId: doc.id })} aria-label="戻る">
            <Icon name="back" />
          </button>
          <div className="topbar-title">ページが見つかりません</div>
        </header>
      </div>
    );
  }

  const goPage = (delta: number) => {
    const next = doc.pageOrder[pageIndex + delta];
    if (!next) return;
    signal('page-move');
    setSelectedId(null);
    navigate({ name: 'editor', projectId: doc.id, pageId: next }, { replace: true });
  };

  const center = () => canvasRef.current?.visibleCenter() ?? { x: page.width / 2, y: page.height / 2 };

  // ---------- コマ拡大 ----------
  const order = readingOrder(page.panelIds.map((id) => doc.panels[id]));
  const focusIndex = focusPanelId ? order.indexOf(focusPanelId) : -1;
  const openPanel = (id: string) => {
    signal('panel-open');
    setSelectedId(null);
    navigate({ name: 'panel', projectId: doc.id, pageId, panelId: id });
  };
  const goPanel = (delta: number) => {
    const next = order[focusIndex + delta];
    if (!next) return;
    setSelectedId(null);
    navigate({ name: 'panel', projectId: doc.id, pageId, panelId: next }, { replace: true });
  };

  /** 新しく置く素材の入れる先（画面のまん中のコマの名前） */
  const targetName = () => {
    const pid = placeTarget(doc, pageId, center());
    return pid ? labels.get(pid) ?? 'コマ' : null;
  };
  /** 置いたあとに、どのコマのどの重なりに入ったかを知らせる */
  const toastPlaced = (kind: string, id: string) => {
    const d = store.current;
    const el = d.figures[id] ?? d.bubbles[id] ?? d.parts[id];
    const pid = el?.panelId;
    toast(pid ? `${kind}を「${labels.get(pid) ?? 'コマ'}」のいちばん手前に入れました` : `${kind}をコマの外に置きました（どのコマにも入っていません）`);
  };

  const placeFigure = (characterId: string | null) => {
    const c = center();
    let id = '';
    store.update((d) => {
      id = addFigure(d, pageId, c, characterId);
      nudgeNewFigure(d, id);
    });
    setSelectedId(id);
    setSheet(null);
    toastPlaced('人物', id);
  };

  const openChars = (from: SheetKind) => {
    setReturnSheet(from);
    setSheet('chars');
  };

  // ---------- 下部メニュー（選択対象ごと） ----------
  void viewTick;
  const addTarget = targetName();
  let bottom: React.ReactNode;
  if (selPanel && shapeMode) {
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">枠の変形</span>
          <span className="context-name">●で角、◆で辺を動かす</span>
        </div>
        <div className="tool-row">
          <button
            className={`tool-btn ${shapeMode.link ? 'on' : ''}`}
            aria-pressed={shapeMode.link}
            onClick={() => setShapeMode({ link: !shapeMode.link })}
          >
            <Icon name="link" /><span>隣と連動 {shapeMode.link ? 'オン' : 'オフ'}</span>
          </button>
          <button className="tool-btn primary" data-tour="shape-done" onClick={() => setShapeMode(null)}><Icon name="check" /><span>終了</span></button>
        </div>
      </div>
    );
  } else if (selPanel) {
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">コマ</span>
          <span className="context-name">{selPanel.locked ? '【ロック中】' : ''}{labels.get(selPanel.id) ?? 'コマ'}{cameraName(selPanel.camera) ? ` ・ ${cameraName(selPanel.camera)}` : ''}{selPanel.textName.trim() ? ' ・ メモあり' : ''}{selPanel.allowOverflow ? ' ・ はみ出し許可' : ''}</span>
          <button className="trash-btn labeled" data-tour="trash-panel" aria-label="選んでいるコマを削除" title="選んでいるコマを削除（取り消しで戻せます）" onClick={removeSelected}>
            <Icon name="trash" size={18} /><span>削除</span>
          </button>
        </div>
        <div className="tool-row">
          {selPanel.id !== focusPanelId && (
            <button className="tool-btn" data-tour="panel-zoom" onClick={() => openPanel(selPanel.id)}><Icon name="zoom" /><span>拡大</span></button>
          )}
          <button className="tool-btn" data-tour="panel-shape" onClick={() => setShapeMode({ link: true })}><Icon name="shape" /><span className="tb-label">枠を<wbr />変形</span></button>
          <button className="tool-btn" data-tour="panel-split" onClick={() => setSheet('split')}><Icon name="split" /><span>分割</span></button>
          <button className="tool-btn" onClick={() => setSheet('dup-panel')}><Icon name="copy" /><span>複製</span></button>
          <button className="tool-btn" data-tour="tool-more" title="重なり順・カメラ・ロック・メモなど" onClick={() => setSheet('more')}><Icon name="more" /><span className="tb-label">カメラ・<wbr />ロック</span></button>
          <button className="tool-btn primary" data-tour="tool-done" onClick={() => setSelectedId(null)}><Icon name="check" /><span>完了</span></button>
        </div>
      </div>
    );
  } else if (selFig && cropMode) {
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind cut">切れ目</span>
          <span className="context-name">ハサミを動かして上下を切る（端まで戻すと切らない）</span>
        </div>
        <div className="tool-row">
          <button
            className="tool-btn"
            disabled={(selFig.framing ?? 'full') === 'full'}
            onClick={() => {
              store.update((d) => setCrop(d, selFig.id, { top: null, bottom: null }));
              toast('全身に戻しました');
            }}
          >
            <Icon name="undo" /><span>全身に戻す</span>
          </button>
          <button className="tool-btn primary" onClick={() => setCropMode(false)}><Icon name="check" /><span>終了</span></button>
        </div>
      </div>
    );
  } else if (selFig && jointMode) {
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">関節</span>
          <span className="context-name">点をドラッグして曲げる（薄い点は奥側の手足）</span>
        </div>
        <div className="tool-row">
          <button
            className="tool-btn"
            disabled={!selFig.pose.custom}
            onClick={() => {
              store.update((d) => setPose(d, selFig.id, selFig.pose.preset));
              toast(`「${poseById(selFig.pose.preset).name}」に戻しました`);
            }}
          >
            <Icon name="undo" /><span>元に戻す</span>
          </button>
          <button className="tool-btn primary" data-tour="joint-done" onClick={() => setJointMode(false)}><Icon name="check" /><span>終了</span></button>
        </div>
      </div>
    );
  } else if (selFig) {
    const c = charOf(selFig.characterId);
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">人物</span>
          <span className="context-name">
            {selFig.locked ? '【ロック中】' : ''}{c ? `${c.label}：${c.name}` : 'キャラ未設定'} ・ {selFig.pose.custom ? `カスタム（元：${poseById(selFig.pose.preset).name}）` : poseById(selFig.pose.preset).name} ・ {VIEWS.find((v) => v.id === selFig.view)?.name} ・ {selFig.framing === 'custom' ? '切れ目（手動）' : FRAMINGS.find((f) => f.id === (selFig.framing ?? 'full'))?.name}
          </span>
          <button className="trash-btn labeled" data-tour="trash-figure" aria-label="選んでいる人物を削除" title="選んでいる人物を削除（取り消しで戻せます）" onClick={removeSelected}>
            <Icon name="trash" size={18} /><span>削除</span>
          </button>
        </div>
        <div className="tool-row">
          <button className="tool-btn" data-tour="tool-pose" onClick={() => setSheet('pose')}><Icon name="pose" /><span>ポーズ</span></button>
          <button className="tool-btn" data-tour="tool-view" onClick={() => setSheet('view')}><Icon name="turn" /><span>向き</span></button>
          <button className="tool-btn" data-tour="tool-framing" onClick={() => setSheet('framing')}><Icon name="crop" /><span>範囲</span></button>
          <button className="tool-btn" data-tour="tool-fig-char" onClick={() => setSheet('fig-char')}><Icon name="user" /><span>キャラ</span></button>
          <button className="tool-btn" data-tour="tool-more" title="重なり順・ロック・所属コマなど" onClick={() => setSheet('more')}><Icon name="more" /><span className="tb-label">重なり・<wbr />ロック</span></button>
          <button className="tool-btn primary" data-tour="tool-done" onClick={() => setSelectedId(null)}><Icon name="check" /><span>完了</span></button>
        </div>
      </div>
    );
  } else if (selBub) {
    const spl = speakerLabel(doc, selBub);
    const sp = charOf(selBub.speakerId);
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">吹き出し</span>
          <span className="context-name">
            {selBub.locked ? '【ロック中】' : ''}{BUBBLE_SHAPES.find((s) => s.id === selBub.shape)?.name} ・ 話者 {sp ? `${sp.label}：${sp.name}` : spl.kind === 'narration' ? 'ナレーション' : '未設定'} ・ {selBub.dialogue ? 'セリフあり' : 'セリフなし'} ・ {where(selBub.panelId)}
          </span>
          <button className="trash-btn labeled" data-tour="trash-bubble" aria-label="選んでいる吹き出しを削除" title="選んでいる吹き出しを削除（取り消しで戻せます）" onClick={removeSelected}>
            <Icon name="trash" size={18} /><span>削除</span>
          </button>
        </div>
        <div className="tool-row">
          <button className="tool-btn" data-tour="tool-shape" onClick={() => setSheet('shape')}><Icon name="bubble" /><span className="tb-label">形を<wbr />選ぶ</span></button>
          <button className="tool-btn" data-tour="tool-speaker" onClick={() => setSheet('speaker')}><Icon name="dialogue" /><span>セリフ</span></button>
          <button className="tool-btn" data-tour="tool-flip" onClick={() => store.update((d) => flipBubble(d, selBub.id))}><Icon name="flip" /><span>反転</span></button>
          <button className="tool-btn" data-tour="tool-more" title="重なり順・ロック・所属コマなど" onClick={() => setSheet('more')}><Icon name="more" /><span className="tb-label">重なり・<wbr />ロック</span></button>
          <button className="tool-btn primary" data-tour="tool-done" onClick={() => setSelectedId(null)}><Icon name="check" /><span>完了</span></button>
        </div>
      </div>
    );
  } else if (selPart) {
    const c = charOf(selPart.characterId);
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">パーツ</span>
          <span className="context-name">
            {selPart.locked ? '【ロック中】' : ''}{partName(selPart.kind)} ・ {c ? `${c.label}：${c.name}` : 'キャラ未設定'} ・ {where(selPart.panelId)}
          </span>
          <button className="trash-btn labeled" data-tour="trash-part" aria-label="選んでいるパーツを削除" title="選んでいるパーツを削除（取り消しで戻せます）" onClick={removeSelected}>
            <Icon name="trash" size={18} /><span>削除</span>
          </button>
        </div>
        <div className="tool-row">
          <button className="tool-btn" data-tour="tool-part-kind" onClick={() => setSheet('part-kind')}><Icon name="hand" /><span>種類</span></button>
          <button className="tool-btn" data-tour="tool-part-char" onClick={() => setSheet('part-char')}><Icon name="user" /><span>キャラ</span></button>
          <button className="tool-btn" data-tour="tool-flip" onClick={() => store.update((d) => updatePart(d, selPart.id, { flipX: !selPart.flipX }))}><Icon name="flip" /><span>反転</span></button>
          <button className="tool-btn" data-tour="tool-more" title="重なり順・ロック・所属コマなど" onClick={() => setSheet('more')}><Icon name="more" /><span className="tb-label">重なり・<wbr />ロック</span></button>
          <button className="tool-btn primary" data-tour="tool-done" onClick={() => setSelectedId(null)}><Icon name="check" /><span>完了</span></button>
        </div>
      </div>
    );
  } else {
    bottom = (
      <>
        <div className="add-target" data-tour="add-target">
          <Icon name="panel" size={14} />
          <span>{addTarget ? `追加すると「${addTarget}」に入ります（画面のまん中のコマ）` : 'コマがまだないので、追加したものはページに置かれます'}</span>
        </div>
        <div className="tool-row">
        <button aria-label="人物を追加" title="人物を追加" data-tour="add-figure" className="tool-btn" onClick={() => setSheet('add-figure')}><span className="add-icon"><Icon name="user" /></span><span className="tb-label">人物を<wbr />追加</span></button>
        <button aria-label="パーツを追加" title="パーツ（手・小物など）を追加" data-tour="add-part" className="tool-btn" onClick={() => setSheet('add-part')}><span className="add-icon"><Icon name="hand" /></span><span className="tb-label">パーツを<wbr />追加</span></button>
        <button aria-label="吹き出しを追加" title="吹き出しを追加" data-tour="add-bubble"
          className="tool-btn"
          onClick={() => {
            const c = center();
            let id = '';
            store.update((d) => {
              id = addBubble(d, pageId, c);
            });
            setSelectedId(id);
            toastPlaced('吹き出し', id);
          }}
        >
          <span className="add-icon"><Icon name="bubble" /></span><span className="tb-label">吹き出しを<wbr />追加</span>
        </button>
        <button aria-label="コマを追加" title="コマを追加" data-tour="add-panel"
          className="tool-btn"
          onClick={() => {
            const c = center();
            let id = '';
            store.update((d) => {
              id = addPanel(d, pageId, c);
            });
            setSelectedId(id);
            toast('コマを画面のまん中に追加しました（枠をドラッグで動かせます）');
          }}
        >
          <span className="add-icon"><Icon name="panel" /></span><span className="tb-label">コマを<wbr />追加</span>
        </button>
        <button className="tool-btn" data-tour="tool-page" title="コマ割りテンプレート・ページの比率・キャラ登録など" onClick={() => setSheet('page')}><Icon name="layout" /><span className="tb-label">ページ<wbr />設定</span></button>
        </div>
      </>
    );
  }

  return (
    <div className="screen editor">
      {focusPanelId ? (
      <header className="topbar">
        <button className="icon-btn" aria-label="ページに戻る" onClick={() => goBack({ name: 'editor', projectId: doc.id, pageId })}>
          <Icon name="back" />
        </button>
        <div className="page-nav">
          <button className="icon-btn small" aria-label="前のコマ" disabled={focusIndex <= 0} onClick={() => goPanel(-1)}>
            <Icon name="left" size={20} />
          </button>
          <span className="page-nav-label" aria-label={`コマ ${focusIndex + 1}／${order.length}`}>
            {focusIndex + 1}
            <small>/{order.length}</small>
          </span>
          <button className="icon-btn small" aria-label="次のコマ" disabled={focusIndex < 0 || focusIndex >= order.length - 1} onClick={() => goPanel(1)}>
            <Icon name="right" size={20} />
          </button>
        </div>
        <button className="btn btn-small topbar-export" aria-label="書き出す（画像とChatGPTに貼る文章）" title="書き出す（画像とChatGPTに貼る文章）" onClick={() => navigate({ name: 'export', projectId: doc.id, pageId })}>
          <Icon name="download" size={18} /><span className="te-text">書き出す</span>
        </button>
        <HistoryButtons store={store} />
        <SaveBadge store={store} />
      </header>
      ) : (
      <header className="topbar">
        <button className="icon-btn" data-tour="back-btn" aria-label="ページ一覧へ戻る" onClick={() => goBack({ name: 'project', projectId: doc.id })}>
          <Icon name="back" />
        </button>
        <div className="page-nav">
          <button className="icon-btn small" aria-label="前のページ" disabled={pageIndex <= 0} onClick={() => goPage(-1)}>
            <Icon name="left" size={20} />
          </button>
          <span className="page-nav-label">
            P{pageIndex + 1}
            <small>/{doc.pageOrder.length}</small>
          </span>
          <button className="icon-btn small" data-tour="page-next-arrow" aria-label="次のページ" disabled={pageIndex >= doc.pageOrder.length - 1} onClick={() => goPage(1)}>
            <Icon name="right" size={20} />
          </button>
        </div>
        <button className="btn btn-small topbar-export" aria-label="書き出す（画像とChatGPTに貼る文章）" title="書き出す（画像とChatGPTに貼る文章）" onClick={() => navigate({ name: 'export', projectId: doc.id, pageId })}>
          <Icon name="download" size={18} /><span className="te-text">書き出す</span>
        </button>
        <HistoryButtons store={store} />
        <SaveBadge store={store} />
      </header>
      )}
      {focusPanelId && <div className="panel-strip">{labels.get(focusPanelId) ?? 'コマ'}</div>}
      <NavBand doc={doc} preferPageId={pageId} toast={toast} where="editor" />

      <EditorCanvas
        ref={canvasRef}
        store={store}
        doc={doc}
        page={page}
        selectedId={selValid ? selectedId : null}
        onSelect={setSelectedId}
        focusPanelId={focusExists ? focusPanelId : null}
        jointMode={jointMode}
        cropMode={cropMode}
        shapeMode={selPanel ? shapeMode : null}
        onPanelOpen={focusPanelId ? undefined : openPanel}
        onLongPress={(ids) => { signal('longpress'); setPressList(ids); }}
        onViewChange={() => setViewTick((t) => t + 1)}
      />

      <footer className="bottombar">{bottom}</footer>

      {/* ---------- ページ ---------- */}
      {sheet === 'page' && (
        <Sheet title="ページ" onClose={() => setSheet(null)}>
          <div className="menu-list">
            <button className="menu-item" data-tour="page-template" onClick={() => setSheet('template')}><Icon name="layout" /> コマ割りテンプレート</button>
            <button className="menu-item" data-tour="page-aspect" onClick={() => setSheet('aspect')}><Icon name="ratio" /> ページの比率（今：{aspectById(page.aspectId).label}）</button>
            <button className="menu-item" onClick={() => openChars('page')}><Icon name="user" /> キャラ登録（この作品）</button>
            <button
              className="menu-item"
              onClick={() => {
                setSheet(null);
                navigate({ name: 'export', projectId: doc.id, pageId });
              }}
            >
              <Icon name="upload" /> このページを書き出す（作画AI用）
            </button>
            <button className="menu-item" onClick={() => setSheet('tn-template')}><Icon name="copy" /> テキストネームのひな形</button>
            <button className="menu-item" onClick={() => { setSheet(null); navigate({ name: 'guide' }); }}><Icon name="info" /> ネームの書き方</button>
            <GutterControl store={store} pageId={pageId} />
          </div>
        </Sheet>
      )}
      {sheet === 'tn-template' && (
        <Sheet title="テキストネームのひな形" onClose={() => setSheet(null)}>
          <p className="hint">コピーしてメモなどに貼り、表情・しぐさとセリフを埋めます。</p>
          <TemplateCard text={textNameTemplate(doc, pageId)} toast={toast} />
        </Sheet>
      )}
      {pressList && (
        <Sheet title="ここにあるもの（手前から順）" onClose={() => setPressList(null)}>
          <div className="menu-list">
            {pressList.map((id) => {
              const p = doc.panels[id], f = doc.figures[id], b = doc.bubbles[id], pt = doc.parts[id];
              let icon = 'panel', name = '';
              if (p) name = `コマ：${labels.get(id) ?? ''}`;
              else if (f) {
                const c = charOf(f.characterId);
                icon = 'user';
                name = `人物：${c ? `${c.label} ${c.name}` : 'キャラ未設定'}（${poseById(f.pose.preset).name}）`;
              } else if (b) {
                icon = 'bubble';
                name = `吹き出し：${BUBBLE_SHAPES.find((x) => x.id === b.shape)?.name ?? ''}・話者 ${speakerLabel(doc, b).text}`;
              } else if (pt) {
                icon = 'hand';
                name = `パーツ：${partName(pt.kind)}`;
              } else return null;
              const locked = (p ?? f ?? b ?? pt).locked;
              return (
                <button
                  key={id}
                  data-tour={f && selectedId !== id ? 'press-figure' : undefined}
                  className={`menu-item ${selectedId === id ? 'current' : ''}`}
                  onClick={() => {
                    setSelectedId(id);
                    setPressList(null);
                  }}
                >
                  <Icon name={icon} /> {name}{locked ? '（ロック中）' : ''}
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
      {sheet === 'more' && selectedId && selValid && (
        <MoreSheet
          doc={doc}
          id={selectedId}
          kindName={selPanel ? 'コマ' : selFig ? '人物' : selPart ? 'パーツ' : '吹き出し'}
          labels={labels}
          onClose={() => setSheet(null)}
          onLayer={(m) => {
            const id = selectedId;
            store.update((d) => (selPanel ? reorderPanel(d, id, m) : reorderElement(d, id, m)));
          }}
          onLock={(v) => {
            const id = selectedId;
            store.update((d) => setLocked(d, id, v));
          }}
          onOwner={selPanel ? undefined : (pid) => {
            const id = selectedId;
            store.update((d) => setOwnerPanel(d, id, pid));
          }}
          onOwnerAuto={selPanel ? undefined : () => {
            const id = selectedId;
            store.update((d) => setOwnerAuto(d, id));
          }}
          onOverflow={selPanel ? (v) => store.update((d) => setAllowOverflow(d, selPanel.id, v)) : undefined}
          onCamera={selPanel ? () => setSheet('camera') : undefined}
          cameraLabel={selPanel ? cameraName(selPanel.camera) : null}
          onBleed={selPanel ? () => setSheet('bleed') : undefined}
          onTextName={selPanel ? () => setSheet('textname') : undefined}
          onDelete={() => {
            setSheet(null);
            removeSelected();
          }}
        />
      )}
      {sheet === 'textname' && selPanel && (
        <TextNameSheet
          initial={selPanel.textName}
          label={labels.get(selPanel.id) ?? 'コマ'}
          template={panelTemplate(doc, selPanel.id)}
          toast={toast}
          onClose={() => setSheet(null)}
          onSave={(v) => {
            if (v !== selPanel.textName) store.update((d) => void (d.panels[selPanel.id].textName = v));
          }}
        />
      )}
      {sheet === 'camera' && selPanel && (
        <Sheet title="カメラ（このコマの視点）" onClose={() => setSheet(null)}>
          <p className="hint">絵は変わりません。補助情報シートに「このコマは俯瞰」のように書き出して、作画AIに伝えます。編集画面ではコマの左上に印が出ます。</p>
          <div className="compose-list">
            {CAMERAS.map((c) => (
              <button
                key={c.id}
                data-tour={`camera-${c.id}`}
                className={`compose-item ${selPanel.camera === c.id ? 'active' : ''}`}
                onClick={() => {
                  store.update((d) => setCamera(d, selPanel.id, c.id));
                  setSheet(null);
                }}
              >
                <strong>{c.name}</strong>
                <small>{c.note}</small>
              </button>
            ))}
            <button
              className={`compose-item ${!selPanel.camera ? 'active' : ''}`}
              onClick={() => {
                store.update((d) => setCamera(d, selPanel.id, null));
                setSheet(null);
              }}
            >
              <strong>指定なし</strong>
              <small>ふつうの目線</small>
            </button>
          </div>
        </Sheet>
      )}
      {sheet === 'bleed' && selPanel && (
        <Sheet title="断ち切り（ページの端まで伸ばす）" onClose={() => setSheet(null)}>
          <p className="hint">選んだ側の辺を、ページの端まで伸ばします（↶ 取り消しで戻せます）。</p>
          <div className="bleed-grid">
            {([['top', '上'], ['left', '左'], ['right', '右'], ['bottom', '下']] as const).map(([side, name]) => (
              <button
                key={side}
                data-tour={`bleed-${side}`}
                className={`btn bleed-${side}`}
                onClick={() => {
                  store.update((d) => bleed(d, selPanel.id, side));
                  toast(`${name}の辺をページの端まで伸ばしました`);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {sheet === 'dup-panel' && selPanel && (
        <Sheet title="コマを複製" onClose={() => setSheet(null)}>
          <p className="hint">中の人物・パーツ・吹き出しも一緒に複製します。複製したコマは別々に編集できます。</p>
          <div className="menu-list">
            {doc.pageOrder.map((pid, i) => (
              <button
                key={pid}
                className="menu-item"
                onClick={() => {
                  let nid = '';
                  store.update((d) => {
                    nid = duplicatePanel(d, selPanel.id, pid) ?? '';
                  });
                  setSheet(null);
                  if (pid === pageId) {
                    setSelectedId(nid);
                    toast('このページに複製しました（少しずらして置きました）');
                  } else {
                    toast(`P${i + 1} の同じ位置に複製しました`);
                  }
                }}
              >
                <Icon name="copy" /> {pid === pageId ? `このページ（P${i + 1}）に複製` : `P${i + 1} に複製`}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {sheet === 'template' && (
        <Sheet title="コマ割りテンプレート" onClose={() => setSheet(null)}>
          <p className="hint">今のコマ割りを置き換えます（↶ 取り消しで戻せます）。人物・吹き出しはそのまま残り、所属コマは位置から自動で決め直します。</p>
          <TemplatePicker
            aspectId={page.aspectId}
            onPick={(tid) => {
              store.update((d) => applyTemplate(d, pageId, tid));
              setSelectedId(null);
              setSheet(null);
              toast('テンプレートを適用しました');
            }}
          />
        </Sheet>
      )}
      {sheet === 'aspect' && (
        <Sheet title="ページの比率" onClose={() => setSheet(null)}>
          <p className="hint">比率を変えても、コマ・人物・吹き出しの位置と大きさはそのままです。必要に応じて手で調整してください。</p>
          <AspectPicker
            value={page.aspectId}
            onPick={(aid) => {
              if (aid !== page.aspectId) {
                store.update((d) => changeAspect(d, pageId, aid));
                toast(`比率を ${aspectById(aid).label} に変更しました`);
              }
              setSheet(null);
            }}
          />
        </Sheet>
      )}

      {sheet === 'split' && selPanel && (
        <Sheet title="このコマを2つに分ける" onClose={() => setSheet(null)}>
          <div className="split-choices">
            {([
              { dir: 'lr', name: '左右に分ける', svg: <><rect x="4" y="4" width="38" height="52" /><rect x="48" y="4" width="38" height="52" /></> },
              { dir: 'tb', name: '上下に分ける', svg: <><rect x="4" y="4" width="82" height="23" /><rect x="4" y="33" width="82" height="23" /></> },
            ] as { dir: SplitDir; name: string; svg: ReactNode }[]).map((o) => (
              <button
                key={o.dir}
                className="split-choice"
                data-tour={`split-${o.dir}`}
                onClick={() => {
                  if (selPanel.locked) {
                    toast('ロック中のコマは分けられません（「その他」でロックを外してください）');
                    return;
                  }
                  let nid: string | null = null;
                  store.update((d) => {
                    nid = splitPanel(d, selPanel.id, o.dir);
                  });
                  setSheet(null);
                  toast(nid ? `${o.name}ました（↶で取り消せます）` : 'このコマは小さすぎて、これ以上分けられません');
                }}
              >
                <svg width="90" height="60" viewBox="0 0 90 60" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">{o.svg}</svg>
                {o.name}
              </button>
            ))}
          </div>
          <p className="hint">まん中で2つに分けます。すき間はページの今のすき間にそろえます。中の人物・吹き出し・パーツは、位置で分かれた先のコマに入ります（↶ 取り消しで戻せます）。</p>
        </Sheet>
      )}

      {/* ---------- 人物 ---------- */}
      {sheet === 'add-figure' && (
        <CharacterPickSheet
          doc={doc}
          title="どのキャラを置きますか？"
          target={targetName()}
          value={undefined}
          allowNone
          onPick={placeFigure}
          onManage={() => openChars('add-figure')}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'pose' && selFig && (
        <PoseSheet
          fig={selFig}
          onClose={() => setSheet(null)}
          onPick={(pid) => store.update((d) => setPose(d, selFig.id, pid))}
          onJoint={() => {
            setSheet(null);
            setJointMode(true);
          }}
        />
      )}
      {sheet === 'view' && selFig && (
        <ViewSheet
          fig={selFig}
          onClose={() => setSheet(null)}
          onPick={(v) => store.update((d) => setView(d, selFig.id, v))}
          onFlip={() => store.update((d) => updateFigure(d, selFig.id, { flipX: !selFig.flipX }))}
        />
      )}
      {sheet === 'fig-char' && selFig && (
        <CharacterPickSheet
          doc={doc}
          title="この人物のキャラ"
          value={selFig.characterId}
          allowNone
          onPick={(cid) => {
            store.update((d) => updateFigure(d, selFig.id, { characterId: cid }));
            setSheet(null);
          }}
          onManage={() => openChars('fig-char')}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'framing' && selFig && (
        <FramingSheet
          fig={selFig}
          onClose={() => setSheet(null)}
          onPick={(fr) => store.update((d) => setFraming(d, selFig.id, fr))}
          onCustom={() => {
            setSheet(null);
            setJointMode(false);
            setCropMode(true);
          }}
          onCompose={(c) => {
            store.update((d) => composeFigure(d, selFig.id, c));
            setSheet(null);
            toast(`「${COMPOSITIONS.find((x) => x.id === c)?.name}」でコマに合わせました`);
          }}
        />
      )}

      {/* ---------- パーツ ---------- */}
      {sheet === 'add-part' && (
        <PartAddSheet
          doc={doc}
          target={targetName()}
          onClose={() => setSheet(null)}
          onManage={() => openChars('add-part')}
          onAdd={(kind, cid) => {
            const c = center();
            let id = '';
            store.update((d) => {
              id = addPart(d, pageId, c, kind, cid);
            });
            setSelectedId(id);
            setSheet(null);
            toastPlaced('パーツ', id);
          }}
        />
      )}
      {sheet === 'part-kind' && selPart && (
        <Sheet title="パーツの種類" onClose={() => setSheet(null)}>
          <PartKindGrid value={selPart.kind} onPick={(k) => store.update((d) => updatePart(d, selPart.id, { kind: k }))} />
        </Sheet>
      )}
      {sheet === 'part-char' && selPart && (
        <CharacterPickSheet
          doc={doc}
          title="このパーツのキャラ"
          value={selPart.characterId}
          allowNone
          onPick={(cid) => {
            store.update((d) => updatePart(d, selPart.id, { characterId: cid }));
            setSheet(null);
          }}
          onManage={() => openChars('part-char')}
          onClose={() => setSheet(null)}
        />
      )}

      {/* ---------- 吹き出し ---------- */}
      {sheet === 'shape' && selBub && (
        <BubbleShapeSheet
          b={selBub}
          onClose={() => setSheet(null)}
          onPick={(s) => store.update((d) => setBubbleShape(d, selBub.id, s))}
          onTail={(t) => store.update((d) => setBubbleShape(d, selBub.id, selBub.shape, t))}
        />
      )}
      {sheet === 'speaker' && selBub && (
        <DialogueSheet
          key={selBub.id}
          doc={doc}
          b={selBub}
          onSpeaker={(v) => store.update((d) => setSpeaker(d, selBub.id, v))}
          onSave={(t) => store.update((d) => setDialogue(d, selBub.id, t))}
          onManage={() => openChars('speaker')}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'chars' && (
        <CharacterManageSheet
          store={store}
          toast={toast}
          onClose={() => {
            setSheet(returnSheet);
            setReturnSheet(null);
          }}
        />
      )}
    </div>
  );
}
