import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { aspectById } from '../core/constants';
import { isGappy, pageNo } from '../core/pageNo';
import { panelLabels, readingOrder } from '../core/labels';
import { bleed, duplicatePanel, scalePanel, splitPanel, swapPanels, type SplitDir } from '../core/panelOps';
import { SwapPanelSheet } from './SwapPanelSheet';
import { GutterControl } from './GutterControl';
import {
  addBubble, addFigure, nudgeNewFigure, addPanel, addPart, applyTemplate, changeAspect, deleteElement, deletePanel,
  flipBubble, reorderElement, reorderPanel, setAllowOverflow, setBubbleShape, setFraming, setLocked, setOwnerAuto,
  applyShot, shotOf, setBodyType, addSfx, bridgeBubble, linkBubble, makeTallBubble, setBubbleOverflow, setOffscreen, setVoice, SFX_STYLES, updateBubble,
  CAMERAS, cameraName, panelBgName, setPanelBg, setPanelFrame, composeFigure, COMPOSITIONS, setCamera, setCrop, setOwnerPanel, setPose, setView, updateFigure, updatePart,
  setDialogue,
  placeTarget,
  placePoint,
  setSpeaker,
  speakerLabel,
  autoAssign, moveElement, movePanel,
} from '../core/ops';
import { MoreSheet } from './MoreSheet';
import { PanelBgSheet } from './PanelBgSheet';
import { BubblePlace } from './BubblePlace';
import { ShotStrip } from './ShotStrip';
import { BodyTypePick } from './BodyTypePick';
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
  BubbleShapeSheet, SfxSheet, CharacterManageSheet, CharacterPickSheet, DialogueSheet, FramingSheet, PartAddSheet, PartKindGrid,
  PoseSheet, ViewSheet,
} from './ElementSheets';
import { Icon } from './Icon';
import { goBack, navigate } from './router';
import { ConfirmSheet, Sheet } from './Sheet';
import { UnderlaySheet } from './UnderlaySheet';
import { useUnderlays } from './useUnderlay';
import { UnderlayCrop } from './UnderlayCrop';
import { bbox } from '../core/geometry';
import { croppedSize, FULL_CROP, fitInBox, fitUnderlay, rectAfterCrop, rectAfterReplace, scaleUnderlay, UNDERLAY_MAX_SCALE, UNDERLAY_MIN_SCALE, underlayScale } from '../core/underlay';
import { AspectPicker, TemplatePicker } from './TemplatePicker';
import { HistoryButtons, SaveBadge } from './common';
import { KenpinSheet, type KenpinViewKind } from './KenpinSheet';
import { KenpinView } from './KenpinView';

type SheetKind =
  | null | 'page' | 'template' | 'aspect'
  | 'add-figure' | 'pose' | 'view' | 'fig-char' | 'framing'
  | 'add-part' | 'part-kind' | 'part-char'
  | 'shape' | 'speaker' | 'chars'
  | 'bleed' | 'dup-panel' | 'swap-panel' | 'more' | 'camera' | 'textname' | 'tn-template' | 'split' | 'panel-bg' | 'sfx'
  | 'underlay' | 'underlay-remove' | 'underlay-crop' | 'kenpin';

const logScale = (v: number) => Math.round(Math.log(v) * 100) / 100;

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
  /** 大きさモード（1.30.0）：始めたときのコマの幅（％の基準） */
  const [sizeMode, setSizeMode] = useState<{ baseW: number } | null>(null);
  const [pressList, setPressList] = useState<string[] | null>(null);
  const [kenpinView, setKenpinView] = useState<KenpinViewKind | null>(null);
  const pageIndex = doc.pageOrder.indexOf(pageId);
  const underlays = useUnderlays(doc.id, pageId);
  const [underlayId, setUnderlayId] = useState<string | null>(null);
  /** 選んでいる下敷き（選んでいなければ、最後に入れたもの） */
  const underlay = underlays.list.find((u) => u.id === underlayId) ?? underlays.list.at(-1) ?? null;
  const changeUnderlay = (p: Parameters<typeof underlays.change>[1]) => underlay && underlays.change(underlay.id, p);
  /** 画像を選ぶ目的：null なら足す、IDならその下敷きの差し替え */
  const replaceId = useRef<string | null>(null);
  const underlayFile = useRef<HTMLInputElement>(null);
  const [alignMode, setAlignMode] = useState(false);
  const [underlayBusy, setUnderlayBusy] = useState(false);
  const aligning = alignMode && !!underlay;
  useEffect(() => setAlignMode(false), [pageId]);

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
    setSizeMode(null);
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
      } else if (aligning) {
        if (e.key === 'Escape') setAlignMode(false);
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
  /** 新しく置く素材の基準点（コマ拡大中は、いま開いているコマの中） */
  const placeAt = () => placePoint(doc, pageId, center(), focusExists ? focusPanelId : null);

  // ---------- 下敷き ----------
  const panelBoxes = () => page.panelIds.map((id) => bbox(doc.panels[id].points));
  const pickUnderlay = (id: string | null) => {
    setSheet(null);
    replaceId.current = id;
    underlayFile.current?.click();
  };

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
    const pid = placeTarget(doc, pageId, placeAt());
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
    const c = placeAt();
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
  let bottom: React.ReactNode;
  if (aligning) {
    const size = underlayScale(page, underlay.rect) * 100;
    const middle = { x: underlay.rect.x + underlay.rect.w / 2, y: underlay.rect.y + underlay.rect.h / 2 };
    const panelId = focusExists ? focusPanelId : placeTarget(doc, pageId, middle);
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">下敷き{underlays.list.length > 1 ? underlays.list.indexOf(underlay) + 1 : ''}</span>
          <span className="context-name">指で動かす・2本指で大きさ</span>
        </div>
        <label className="align-size">
          <span>大きさ</span>
          <input
            type="range" aria-label="下敷きの大きさ" aria-valuetext={`${Math.round(size)}%`}
            min={logScale(UNDERLAY_MIN_SCALE * 100)} max={logScale(UNDERLAY_MAX_SCALE * 100)} step={0.01} value={logScale(size)} /* 小さいときも細かく動かせるように、対数の目盛り */
            onChange={(e) => {
              changeUnderlay({ rect: scaleUnderlay(page, underlay.rect, Math.exp(Number(e.target.value)) / size, middle) });
            }}
          />
          <span>{Math.round(size)}%</span>
        </label>
        <div className="tool-row">
          <button className="tool-btn" onClick={() => changeUnderlay({ rect: fitUnderlay(page, croppedSize(underlay)) })}><Icon name="fit" /><span>ページに合わせる</span></button>
          <button
            className="tool-btn" disabled={!panelId}
            onClick={() => panelId && changeUnderlay({ rect: fitInBox(bbox(doc.panels[panelId].points), croppedSize(underlay)) })}
          >
            <Icon name="panel" /><span>コマに合わせる</span>
          </button>
          <button className="tool-btn primary" onClick={() => setAlignMode(false)}><Icon name="check" /><span>終了</span></button>
        </div>
      </div>
    );
  } else if (selPanel && sizeMode) {
    const nowW = bbox(selPanel.points).w;
    const pct = Math.round((nowW / sizeMode.baseW) * 100);
    const scaleBy = (k: number) => {
      let ok = false;
      store.update((d) => void (ok = scalePanel(d, selPanel.id, k)));
      if (!ok) toast(selPanel.locked ? 'ロック中のコマは大きさを変えられません' : 'これ以上は小さくできません');
    };
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">大きさ</span>
          <span className="context-name">コマと中のキャラ・吹き出しが一緒に変わります　{pct}%</span>
        </div>
        <label className="align-size">
          <span>大きさ</span>
          <input
            type="range" aria-label="コマの大きさ" aria-valuetext={`${pct}%`}
            min={30} max={300} step={1} value={Math.min(300, Math.max(30, pct))}
            onPointerDown={() => store.begin()}
            onChange={(e) => {
              const target = (Number(e.target.value) / 100) * sizeMode.baseW;
              const k = target / nowW;
              store.live((d) => void scalePanel(d, selPanel.id, k));
            }}
            onPointerUp={() => store.commit()}
            onPointerCancel={() => store.commit()}
            onKeyUp={() => store.commit()}
            onBlur={() => store.commit()}
          />
          <span>{pct}%</span>
        </label>
        <div className="tool-row">
          <button className="tool-btn" disabled={selPanel.locked} onClick={() => scaleBy(1 / 1.1)}><Icon name="minus" /><span>小さく</span></button>
          <button className="tool-btn" disabled={selPanel.locked} onClick={() => scaleBy(1.1)}><Icon name="plus" /><span>大きく</span></button>
          <button className="tool-btn primary" data-tour="size-done" onClick={() => { store.commit(); setSizeMode(null); }}><Icon name="check" /><span>終了</span></button>
        </div>
      </div>
    );
  } else if (selPanel && shapeMode) {
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">形</span>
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
          <span className="context-name">{selPanel.locked ? '【ロック中】' : ''}{labels.get(selPanel.id) ?? 'コマ'}{cameraName(selPanel.camera) ? ` ・ ${cameraName(selPanel.camera)}` : ''}{selPanel.textName.trim() ? ' ・ メモあり' : ''}{selPanel.allowOverflow ? ' ・ はみ出し許可' : ''}{panelBgName(selPanel.bg) ? ` ・ 背景：${panelBgName(selPanel.bg)}` : ''}{selPanel.frame === 'none' ? ' ・ 枠なし' : ''}</span>
          <button className="icon-btn small trash-btn" data-tour="trash-panel" aria-label="削除" onClick={removeSelected}>
            <Icon name="trash" size={20} />
          </button>
        </div>
        <div className="tool-row">
          <div className="tool-scroll">
            {selPanel.id !== focusPanelId && (
              <button className="tool-btn" data-tour="panel-zoom" onClick={() => openPanel(selPanel.id)}><Icon name="zoom" /><span>拡大</span></button>
            )}
            <button className="tool-btn" data-tour="panel-swap" onClick={() => setSheet('swap-panel')}><Icon name="swap" /><span>差し替え</span></button>
            <button className="tool-btn" data-tour="panel-size" onClick={() => setSizeMode({ baseW: bbox(selPanel.points).w })}><Icon name="resize" /><span>大きさ</span></button>
            <button className="tool-btn" data-tour="panel-shape" onClick={() => setShapeMode({ link: true })}><Icon name="shape" /><span>形</span></button>
            <button className="tool-btn" data-tour="panel-split" onClick={() => setSheet('split')}><Icon name="split" /><span>分割</span></button>
            <button className={`tool-btn ${selPanel.bg || selPanel.frame === 'none' ? 'on' : ''}`} data-tour="panel-bg" onClick={() => setSheet('panel-bg')}><Icon name="bg" /><span>背景</span></button>
            <button className="tool-btn" onClick={() => setSheet('dup-panel')}><Icon name="copy" /><span>複製</span></button>
            <button className="tool-btn" data-tour="tool-more" onClick={() => setSheet('more')}><Icon name="more" /><span>その他</span></button>
          </div>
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
          <button className="icon-btn small trash-btn" data-tour="trash-figure" aria-label="削除" onClick={removeSelected}>
            <Icon name="trash" size={20} />
          </button>
        </div>
        <ShotStrip
          current={shotOf(selFig)}
          onPick={(shot) => {
            let nid = selFig.id;
            store.update((d) => { nid = applyShot(d, selFig.id, shot); });
            if (nid !== selFig.id) {
              setSelectedId(nid);
              toast(shot === 'eyes' ? '目元のパーツに置き換えました（↶で戻せます）' : '手のパーツに置き換えました（↶で戻せます）');
            }
          }}
        />
        <div className="tool-row">
          <button className="tool-btn" data-tour="tool-pose" onClick={() => setSheet('pose')}><Icon name="pose" /><span>ポーズ</span></button>
          <button className="tool-btn" data-tour="tool-view" onClick={() => setSheet('view')}><Icon name="turn" /><span>向き</span></button>
          <button className="tool-btn" data-tour="tool-framing" onClick={() => setSheet('framing')}><Icon name="crop" /><span>範囲</span></button>
          <button className="tool-btn" data-tour="tool-fig-char" onClick={() => setSheet('fig-char')}><Icon name="user" /><span>キャラ</span></button>
          <button className="tool-btn" data-tour="tool-more" onClick={() => setSheet('more')}><Icon name="more" /><span>その他</span></button>
          <button className="tool-btn primary" data-tour="tool-done" onClick={() => setSelectedId(null)}><Icon name="check" /><span>完了</span></button>
        </div>
      </div>
    );
  } else if (selBub && selBub.shape === 'sfx') {
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">擬音</span>
          <span className="context-name">
            {selBub.locked ? '【ロック中】' : ''}「{selBub.dialogue?.trim() || '言葉なし'}」 ・ {SFX_STYLES.find((x) => x.id === (selBub.sfxStyle ?? 'bold'))?.name} ・ {where(selBub.panelId)}
          </span>
          <button className="icon-btn small trash-btn" data-tour="trash-sfx" aria-label="削除" onClick={removeSelected}>
            <Icon name="trash" size={20} />
          </button>
        </div>
        <div className="tool-row">
          <button className="tool-btn" data-tour="tool-sfx" onClick={() => setSheet('sfx')}><Icon name="sfx" /><span>言葉</span></button>
          <button className="tool-btn" data-tour="tool-more" onClick={() => setSheet('more')}><Icon name="more" /><span>その他</span></button>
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
          <button className="icon-btn small trash-btn" data-tour="trash-bubble" aria-label="削除" onClick={removeSelected}>
            <Icon name="trash" size={20} />
          </button>
        </div>
        <div className="tool-row">
          <button className="tool-btn" data-tour="tool-shape" onClick={() => setSheet('shape')}><Icon name="bubble" /><span>形</span></button>
          <button className="tool-btn" data-tour="tool-speaker" onClick={() => setSheet('speaker')}><Icon name="dialogue" /><span>セリフ</span></button>
          <button className="tool-btn" data-tour="tool-flip" onClick={() => store.update((d) => flipBubble(d, selBub.id))}><Icon name="flip" /><span>反転</span></button>
          <button className="tool-btn" data-tour="tool-more" onClick={() => setSheet('more')}><Icon name="more" /><span>その他</span></button>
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
          <button className="icon-btn small trash-btn" data-tour="trash-part" aria-label="削除" onClick={removeSelected}>
            <Icon name="trash" size={20} />
          </button>
        </div>
        <div className="tool-row">
          <button className="tool-btn" data-tour="tool-part-kind" onClick={() => setSheet('part-kind')}><Icon name="hand" /><span>種類</span></button>
          <button className="tool-btn" data-tour="tool-part-char" onClick={() => setSheet('part-char')}><Icon name="user" /><span>キャラ</span></button>
          <button className="tool-btn" data-tour="tool-flip" onClick={() => store.update((d) => updatePart(d, selPart.id, { flipX: !selPart.flipX }))}><Icon name="flip" /><span>反転</span></button>
          <button className="tool-btn" data-tour="tool-more" onClick={() => setSheet('more')}><Icon name="more" /><span>その他</span></button>
          <button className="tool-btn primary" data-tour="tool-done" onClick={() => setSelectedId(null)}><Icon name="check" /><span>完了</span></button>
        </div>
      </div>
    );
  } else {
    bottom = (
      <div className="tool-row">
        <button aria-label="人物を追加" data-tour="add-figure" className="tool-btn" onClick={() => setSheet('add-figure')}><span className="add-icon"><Icon name="user" /></span><span>人物</span></button>
        <button aria-label="パーツを追加" data-tour="add-part" className="tool-btn" onClick={() => setSheet('add-part')}><span className="add-icon"><Icon name="hand" /></span><span>パーツ</span></button>
        <button aria-label="吹き出しを追加" data-tour="add-bubble"
          className="tool-btn"
          onClick={() => {
            const c = placeAt();
            let id = '';
            store.update((d) => {
              id = addBubble(d, pageId, c);
            });
            setSelectedId(id);
            toastPlaced('吹き出し', id);
          }}
        >
          <span className="add-icon"><Icon name="bubble" /></span><span>吹き出し</span>
        </button>
        <button aria-label="擬音を追加" data-tour="add-sfx"
          className="tool-btn"
          onClick={() => {
            const c = placeAt();
            let id = '';
            store.update((d) => {
              id = addSfx(d, pageId, c);
            });
            setSelectedId(id);
            setSheet('sfx');
          }}
        >
          <span className="add-icon"><Icon name="sfx" /></span><span>擬音</span>
        </button>
        <button aria-label="コマを追加" data-tour="add-panel"
          className="tool-btn"
          onClick={() => {
            const c = center();
            let id = '';
            store.update((d) => {
              id = addPanel(d, pageId, c);
            });
            setSelectedId(id);
          }}
        >
          <span className="add-icon"><Icon name="panel" /></span><span>コマ</span>
        </button>
        <button className="tool-btn" data-tour="tool-page" onClick={() => setSheet('page')}><Icon name="layout" /><span>ページ</span></button>
      </div>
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
            P{pageNo(doc, pageId)}
            {!isGappy(doc) && <small>/{doc.pageOrder.length}</small>}
          </span>
          <button className="icon-btn small" data-tour="page-next-arrow" aria-label="次のページ" disabled={pageIndex >= doc.pageOrder.length - 1} onClick={() => goPage(1)}>
            <Icon name="right" size={20} />
          </button>
        </div>
        <button className="kenpin-btn" onClick={() => { setSelectedId(null); setSheet('kenpin'); }}>
          検品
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
        underlays={underlays.list}
        alignId={aligning ? underlay.id : null}
        onUnderlayOpen={() => setSheet('underlay')}
        onUnderlayMove={(rect) => changeUnderlay({ rect })}
      />

      <footer className="bottombar">{bottom}</footer>

      {/* ---------- 下敷き ---------- */}
      <input
        ref={underlayFile}
        type="file"
        accept="image/*"
        aria-label="下敷きの画像"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setUnderlayBusy(true);
          toast('下敷きを準備しています…');
          try {
            const target = replaceId.current;
            if (target) {
              await underlays.replace(target, f, (old, size) => rectAfterReplace(page, panelBoxes(), old, size));
              toast('画像を替えました');
              return;
            }
            const first = underlays.list.length === 0;
            const c = center();
            const id = await underlays.add(f, (size) => {
              if (focusExists && focusPanelId) return fitInBox(bbox(doc.panels[focusPanelId].points), size);
              if (first) return fitUnderlay(page, size);
              // 2枚目からは半分の大きさで、画面のまん中に置く（そのまま位置合わせへ）
              const w = page.width / 2, h = page.height / 2;
              return fitInBox({ x: c.x - w / 2, y: c.y - h / 2, w, h }, size);
            });
            if (!id) return;
            setUnderlayId(id);
            if (first) toast('下敷きを入れました。右上の「下敷き」で濃さや位置を変えられます');
            else {
              setSelectedId(null);
              setAlignMode(true);
              toast('下敷きを足しました。入れたいコマの上へ動かしてください');
            }
          } catch (err) {
            console.error('underlay failed', err);
            toast('この画像は下敷きにできませんでした。別の画像で試してください');
          } finally {
            setUnderlayBusy(false);
          }
        }}
      />
      {sheet === 'underlay' && underlay && (
        <UnderlaySheet
          list={underlays.list}
          current={underlay}
          busy={underlayBusy}
          onSelect={setUnderlayId}
          onAdd={() => pickUnderlay(null)}
          onHideAll={(hidden) => underlays.change(null, { hidden })}
          onChange={changeUnderlay}
          onAlign={() => {
            setSheet(null);
            setSelectedId(null);
            changeUnderlay({ hidden: false });
            setAlignMode(true);
          }}
          onCrop={() => setSheet('underlay-crop')}
          onReplace={() => pickUnderlay(underlay.id)}
          onRemove={() => setSheet('underlay-remove')}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'underlay-crop' && underlay && (
        <UnderlayCrop
          underlay={underlay}
          onDone={(crop) => {
            setSheet(null);
            // 範囲を変えていなければ、合わせた位置をそのまま保つ
            if (JSON.stringify(crop) === JSON.stringify(underlay.crop ?? FULL_CROP)) return;
            changeUnderlay({ crop, rect: rectAfterCrop(page, panelBoxes(), underlay, crop), hidden: false });
            toast('下敷きを切り取りました');
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'underlay-remove' && underlay && (
        <ConfirmSheet
          title={underlays.list.length > 1 ? `${underlays.list.indexOf(underlay) + 1}枚目の下敷きを消しますか？` : '下敷きを消しますか？'}
          message="下敷きの画像を消します。コマやパペットマンはそのまま残ります。下敷きは ↶ では戻せません（もう一度入れられます）。"
          okLabel="消す"
          danger
          onOk={() => {
            underlays.remove(underlay.id).then(() => toast('下敷きを消しました'), () => toast('消せませんでした。もう一度試してください'));
          }}
          onClose={() => setSheet(underlays.list.length > 1 ? 'underlay' : null)} // 残りがあれば、続けて選べるように戻る
        />
      )}

      {/* ---------- ページ ---------- */}
      {sheet === 'page' && (
        <Sheet title="ページ" onClose={() => setSheet(null)}>
          <div className="menu-list">
            <button className="menu-item" data-tour="page-template" onClick={() => setSheet('template')}><Icon name="layout" /> コマ割りテンプレート</button>
            <button className="menu-item" data-tour="page-aspect" onClick={() => setSheet('aspect')}><Icon name="ratio" /> ページの比率（今：{aspectById(page.aspectId).label}）</button>
            <button
              className="menu-item"
              disabled={underlayBusy}
              onClick={() => {
                if (underlay) return setSheet('underlay');
                pickUnderlay(null);
              }}
            >
              <Icon name="pages" /> {underlay ? '下敷きの設定' : '下敷きを入れる（元の漫画を薄く表示）'}
            </button>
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
          kindName={selPanel ? 'コマ' : selFig ? '人物' : selPart ? 'パーツ' : selBub?.shape === 'sfx' ? '擬音' : '吹き出し'}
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
          extra={
            selFig ? (
              <BodyTypePick value={selFig.body ?? null} onPick={(b) => store.update((d) => setBodyType(d, selFig.id, b))} />
            ) : selBub && selBub.shape !== 'sfx' ? (
              <BubblePlace
                doc={doc}
                b={selBub}
                labels={labels}
                onBridge={() => {
                  store.update((d) => bridgeBubble(d, selBub.id));
                  toast('どのコマにも属さない吹き出しにしました。2つのコマの間へ動かしてください');
                }}
                onOverflow={(v) => store.update((d) => setBubbleOverflow(d, selBub.id, v))}
                onOffscreen={(v) => store.update((d) => setOffscreen(d, selBub.id, v))}
                onLink={(to) => {
                  store.update((d) => {
                    if (to) linkBubble(d, selBub.id, to);
                    else {
                      linkBubble(d, selBub.id, null);
                      for (const o of Object.values(d.bubbles)) if (o.linkTo === selBub.id) delete o.linkTo;
                    }
                  });
                  toast(to ? '吹き出しをつなげました' : 'つなぎを外しました');
                }}
              />
            ) : undefined
          }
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
      {sheet === 'panel-bg' && selPanel && (
        <PanelBgSheet
          panel={selPanel}
          onBg={(bg) => {
            store.update((d) => setPanelBg(d, selPanel.id, bg));
            toast(bg ? `背景を「${panelBgName(bg)}」にしました` : '背景をふつうに戻しました');
          }}
          onFrame={(none) => store.update((d) => setPanelFrame(d, selPanel.id, none))}
          onClose={() => setSheet(null)}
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
      {sheet === 'kenpin' && <KenpinSheet onView={(v) => { setSheet(null); setKenpinView(v); }} onClose={() => setSheet(null)} />}
      {kenpinView && <KenpinView doc={doc} pageId={pageId} kind={kenpinView} onClose={() => setKenpinView(null)} />}
      {sheet === 'swap-panel' && selPanel && (
        <SwapPanelSheet
          doc={doc}
          panelId={selPanel.id}
          onClose={() => setSheet(null)}
          onPick={(other, name) => {
            let ok = false;
            store.update((d) => void (ok = swapPanels(d, selPanel.id, other)));
            setSheet(null);
            toast(ok ? `${name} と中身を入れ替えました（↶ で戻せます）` : '差し替えできませんでした（ロック中のコマがあります）');
          }}
        />
      )}
      {sheet === 'dup-panel' && selPanel && (
        <Sheet title="コマを複製" onClose={() => setSheet(null)}>
          <p className="hint">中の人物・パーツ・吹き出しも一緒に複製します。複製したコマは別々に編集できます。</p>
          <div className="menu-list">
            {doc.pageOrder.map((pid) => (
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
                    toast(`P${pageNo(doc, pid)} の同じ位置に複製しました`);
                  }
                }}
              >
                <Icon name="copy" /> {pid === pageId ? `このページ（P${pageNo(doc, pid)}）に複製` : `P${pageNo(doc, pid)} に複製`}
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
          targetIsOpenPanel={focusExists}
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
          targetIsOpenPanel={focusExists}
          onClose={() => setSheet(null)}
          onManage={() => openChars('add-part')}
          onAdd={(kind, cid) => {
            const c = placeAt();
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
          onTall={() => store.update((d) => makeTallBubble(d, selBub.id))}
          onVoice={(v) => store.update((d) => setVoice(d, selBub.id, v))}
        />
      )}
      {sheet === 'sfx' && selBub && (
        <SfxSheet
          key={selBub.id}
          b={selBub}
          onSave={(w) => store.update((d) => setDialogue(d, selBub.id, w))}
          onStyle={(st) => store.update((d) => updateBubble(d, selBub.id, { sfxStyle: st }))}
          onClose={() => setSheet(null)}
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
