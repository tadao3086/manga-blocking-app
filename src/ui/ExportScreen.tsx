// ============================================================
// 書き出し画面（作画AI用の資料。ChatGPT Image 2.6／Nano Banana 3 を選べる。1.20.0〜）
// 3-A：画像ネームPNG（ページ全体＋コマごと） 3-B：補助情報シート・共通作画指示文　（ZIPは 3-C）
// ============================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { panelLabels, readingOrder } from '../core/labels';
import { COMMON_INSTRUCTIONS, DRAW_AIS, INSTRUCTIONS_FILE, NB3_FIX_TEMPLATE, charactersOnPages, instructionsFor, notesFileName, pageNotes, pasteText, templateFileName, textNameTemplate, type DrawAI } from '../core/notes';
import { polygonArea } from '../core/geometry';
import { TemplateCard } from './GuideScreen';
import { blobToDataUrl, exportFullPage, exportPageImages, EXPORT_LONG_SIDE, pageFileName, panelFileName, panelShortIds, type ExportImage } from '../export/pngExport';
import { buildMmbReturn, mmbReturnFileName, splitByPage } from '../core/mmbReturn';
import { loadLink, loadOrigins, mmbSend } from '../core/mmbLink';
import { shareOrDownload } from '../export/share';
import { useProject, type ProjectStore } from '../state/projectStore';
import { Icon } from './Icon';
import { PUPPETS } from '../core/puppets';
import { TutorialBand } from './TutorialBand';
import { signal } from './lessonSignals';
import { goBack, navigate, type Route } from './router';

export function ExportScreen({
  store,
  pageId,
  back,
  toast,
}: {
  store: ProjectStore;
  pageId?: string;
  back: Route;
  toast: (t: string) => void;
}) {
  const { doc } = useProject(store);
  const [target, setTarget] = useState<string | 'all'>(pageId && doc.pages[pageId] ? pageId : 'all');
  // どの作画AIに渡すか（端末ごとに覚えておく。読めなければ ChatGPT）
  const [drawAI, setDrawAIState] = useState<DrawAI>(() => {
    try {
      return localStorage.getItem('mnt-draw-ai') === 'nb3' ? 'nb3' : 'chatgpt';
    } catch {
      return 'chatgpt';
    }
  });
  const setDrawAI = (v: DrawAI) => {
    setDrawAIState(v);
    try {
      localStorage.setItem('mnt-draw-ai', v);
    } catch {
      /* 保存できなくても、この画面では切り替わる */
    }
  };
  const ai = DRAW_AIS.find((x) => x.id === drawAI)!;
  const [images, setImages] = useState<ExportImage[] | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const urls = useRef<string[]>([]);
  // 添付する画像（ファイル名）と、参照画像の渡し方
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [refMode, setRefMode] = useState<'each' | 'sheet'>('each');
  const [sending, setSending] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const link = loadLink();
  const origin = loadOrigins()[doc.id];

  const pages = target === 'all' ? doc.pageOrder : [target];

  // 画像を作り直す（対象や内容が変わったら）
  const generate = async () => {
    setImages(null);
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
    const all: ExportImage[] = [];
    try {
      for (let i = 0; i < pages.length; i++) {
        const pid = pages[i];
        const no = doc.pageOrder.indexOf(pid) + 1;
        const imgs = await exportPageImages(doc, pid, (d, t) => setProgress(`P${no} を作成中… ${d}/${t}`));
        all.push(...imgs);
      }
      setImages(all);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  // チュートリアル：書き出し画面を開いた
  useEffect(() => {
    signal('export');
  }, []);

  useEffect(() => {
    void generate();
    return () => urls.current.forEach((u) => URL.revokeObjectURL(u));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, doc]);

  const urlOf = useMemo(() => {
    const m = new Map<ExportImage, string>();
    for (const img of images ?? []) {
      const u = URL.createObjectURL(img.blob);
      urls.current.push(u);
      m.set(img, u);
    }
    return m;
  }, [images]);

  // コマの位置ラベル（読み順で並べる）
  const info = useMemo(() => {
    const m = new Map<string, { label: string; order: number }>();
    for (const pid of doc.pageOrder) {
      const page = doc.pages[pid];
      const panels = page.panelIds.map((id) => doc.panels[id]);
      const labels = panelLabels(panels);
      readingOrder(panels).forEach((id, i) => m.set(id, { label: labels.get(id) ?? 'コマ', order: i }));
    }
    return m;
  }, [doc]);

  const sorted = (images ?? []).slice().sort((a, b) => {
    if (a.pageId !== b.pageId) return doc.pageOrder.indexOf(a.pageId) - doc.pageOrder.indexOf(b.pageId);
    if (a.kind !== b.kind) return a.kind === 'page' ? -1 : 1;
    return (info.get(a.panelId!)?.order ?? 0) - (info.get(b.panelId!)?.order ?? 0);
  });

  // 1回で添付できる数：ChatGPT は10個（暫定：作者の確認による）、Nano Banana 3 は14枚まで（Google のおすすめの上限）
  const ATTACH_LIMIT = drawAI === 'nb3' ? 14 : 10;
  // 参照画像は、書き出すページに出てくるキャラだけ（出てこないキャラで添付の枠を使わない）
  const refChars = useMemo(() => charactersOnPages(doc, pages), [doc, target]); // eslint-disable-line react-hooks/exhaustive-deps
  const leftOut = doc.characters.filter((c) => !refChars.includes(c));
  const refCount = refChars.length === 0 ? 0 : refMode === 'each' ? refChars.length : 1;

  // 最初の選び方：ページ全体は必ず。残りの枠に、小さい（細かい）コマから入れる
  useEffect(() => {
    if (!images) return;
    const next = new Set(images.filter((i) => i.kind === 'page').map((i) => i.fileName));
    const room = ATTACH_LIMIT - refCount - next.size;
    images
      .filter((i) => i.kind === 'panel')
      .sort((a, b) => polygonArea(doc.panels[a.panelId!].points) - polygonArea(doc.panels[b.panelId!].points))
      .slice(0, Math.max(0, room))
      .forEach((i) => next.add(i.fileName));
    setPicked(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images, refMode, drawAI]);

  const pickedList = sorted.filter((i) => picked.has(i.fileName));
  const total = pickedList.length + refCount;
  const toggle = (fn: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(fn)) n.delete(fn);
      else n.add(fn);
      return n;
    });

  const save = async (list: ExportImage[]) => {
    const files = list.map((i) => new File([i.blob], i.fileName, { type: 'image/png' }));
    const r = await shareOrDownload(files, doc.name);
    if (r === 'downloaded') toast(`${files.length}枚を保存しました`);
  };

  // 補助情報シート（ページごと）
  const notes = useMemo(
    () =>
      pages.map((pid) => {
        const idx = doc.pageOrder.indexOf(pid);
        const shorts = panelShortIds(doc.pages[pid]);
        const panels = new Map([...shorts].map(([id, sh]) => [id, panelFileName(idx, sh)]));
        return { pageId: pid, fileName: notesFileName(idx), text: pageNotes(doc, pid, { page: pageFileName(idx), panels }) };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc, target],
  );
  const textFile = (name: string, text: string) => new File([text], name, { type: 'text/plain;charset=utf-8' });
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what}をコピーしました`);
    } catch {
      toast('コピーできませんでした。下の「保存」を使ってください');
    }
  };
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" aria-label="戻る" onClick={() => goBack(back)}>
          <Icon name="back" />
        </button>
        <div className="topbar-title">
          <span className="title-text">書き出し</span>
        </div>
        <button className="btn btn-small" onClick={() => navigate({ name: 'guide' })}>
          <Icon name="info" size={18} /> 書き方
        </button>
      </header>
      <main className="scroll-area">
        <TutorialBand doc={doc} toast={toast} where="editor" />
        <div className="draw-ai-pick">
          <div className="draw-ai-label">どのAIに描いてもらう？</div>
          <div className="draw-ai-choices">
            {DRAW_AIS.map((x) => (
              <button key={x.id} data-tour={`draw-ai-${x.id}`} className={`draw-ai-choice ${drawAI === x.id ? 'active' : ''}`} onClick={() => setDrawAI(x.id)}>
                <strong>{x.name}</strong>
                <span>{x.sub}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="chip-list">
          <button className={`chip ${target === 'all' ? 'active' : ''}`} onClick={() => setTarget('all')}>
            すべてのページ
          </button>
          {doc.pageOrder.map((pid, i) => (
            <button key={pid} className={`chip ${target === pid ? 'active' : ''}`} onClick={() => setTarget(pid)}>
              P{i + 1}
            </button>
          ))}
        </div>

        <p className="hint">
          {ai.sub}への渡し方：文章（共通作画指示文・補助情報シート・テキストネーム）は<b>貼り付け</b>、画像（画像ネーム・キャラクター参照画像）は<b>添付</b>します。
          画像ネームは白黒・長い辺 {EXPORT_LONG_SIDE}px で、人物ID・話者・カメラの印・選択枠などは入りません。
        </p>

        <h3 className="export-head">MANGA MASTER BASE へ送る</h3>
        {(() => {
          // 全ページの「ページ全体の画像ネーム」と「ChatGPTに貼る文章」を作る
          const build = async () => {
            const imgs: { pageId: string; fileName: string; dataUrl: string }[] = [];
            for (let i = 0; i < doc.pageOrder.length; i++) {
              setSending(`P${i + 1} を作成中… ${i + 1}/${doc.pageOrder.length}`);
              const im = await exportFullPage(doc, doc.pageOrder[i]);
              imgs.push({ pageId: im.pageId, fileName: im.fileName, dataUrl: await blobToDataUrl(im.blob) });
            }
            return buildMmbReturn(doc, imgs);
          };
          const saveFile = async () => {
            try {
              const data = await build();
              const name = mmbReturnFileName(doc);
              const r = await shareOrDownload([new File([JSON.stringify(data)], name, { type: 'application/json' })], name);
              if (r === 'downloaded') toast('MANGA MASTER BASE へ送るファイルを保存しました');
            } catch (e) {
              toast(`ファイルを作れませんでした：${(e as Error).message}`);
            } finally {
              setSending(null);
            }
          };
          if (!link)
            return (
              <>
                <p className="hint">
                  全ページ（{doc.pageOrder.length}ページ）の「ページ全体の画像ネーム」と「ChatGPTに貼る文章」を、1つのファイルにまとめます。
                  iPhoneでは共有メニューから「ファイルに保存」を選び、MANGA MASTER BASE の話の画面で「MANGA BLOCKINGから取り込む」を押して選んでください。
                  自分専用の MANGA MASTER BASE（しっかりコース）とつないでいる人は、ボタン1つで送れます。
                </p>
                <button className="btn btn-primary wide" disabled={!!sending} onClick={() => void saveFile()}>
                  <Icon name="download" size={18} /> MANGA MASTER BASE へ送るファイルを作る
                </button>
              </>
            );
          return (
            <>
              <div className="mmb-send">
                <p className="mmb-send-to">
                  送り先：
                  <b>{origin?.episodeNumber ? `${origin.workTitle ?? '作品'} 第${origin.episodeNumber}話` : 'MANGA MASTER BASE で選びます'}</b>
                </p>
                <p className="hint">全ページ（{doc.pageOrder.length}ページ）の画像ネームと「ChatGPTに貼る文章」を送ります。MANGA MASTER BASE の話の画面に「届きました」と出るので、見て取り込んでください。</p>
                <button
                  className="btn btn-primary wide"
                  disabled={!!sending}
                  onClick={async () => {
                    let at = 0;
                    try {
                      const parts = splitByPage(await build());
                      const batch = `snd_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
                      for (const part of parts) {
                        at = part.pages[0].page;
                        setSending(`P${at} を送っています… ${at}/${parts.length}`);
                        await mmbSend(link, {
                          title: `${doc.name} ${at}p`,
                          meta: { kind: 'name-return', ...(origin ?? {}), page: at, pageCount: parts.length, batch, projectName: doc.name },
                          body: JSON.stringify(part),
                        });
                      }
                      setSent(true);
                      toast(`MANGA MASTER BASE へ ${parts.length}ページ送りました`);
                    } catch (e) {
                      toast(`${at ? `P${at} で止まりました：` : ''}${(e as Error).message} もう一度「送る」を押してください。`);
                    } finally {
                      setSending(null);
                    }
                  }}
                >
                  <Icon name="upload" size={18} /> MANGA MASTER BASE へ送る
                </button>
                {sent && <p className="mmb-sent">✓ 送りました。MANGA MASTER BASE を開くと「届きました」と出ます。</p>}
              </div>
              <button className="btn wide mmb-file-btn" disabled={!!sending} onClick={() => void saveFile()}>
                <Icon name="download" size={18} /> ファイルで作る（つながらないとき）
              </button>
            </>
          );
        })()}
        {sending && <div className="export-progress">{sending}</div>}

        <h3 className="export-head">テキストネームのひな形</h3>
        <p className="hint">コピーしてメモなどに貼り、表情・しぐさとセリフを埋めます。埋めたものを{ai.sub}に渡します（このひな形自体は書き出しに入りません）。</p>
        {pages.map((pid) => {
          const idx = doc.pageOrder.indexOf(pid);
          const text = textNameTemplate(doc, pid);
          const fn = templateFileName(idx);
          return (
            <details key={pid} className="text-card" open={pages.length === 1}>
              <summary>
                P{idx + 1}　<small>{fn}</small>
              </summary>
              <TemplateCard text={text} toast={toast} onSave={() => void shareOrDownload([textFile(fn, text)], fn)} />
            </details>
          );
        })}

        {progress && <div className="export-progress">{progress}</div>}

        {images && (
          <>
            <h3 className="export-head">{ai.paste}に貼る文章</h3>
            <p className="hint">共通作画指示文と補助情報シートをまとめた文章です。コピーしてメッセージ欄に貼り、その後ろに埋めたテキストネームを貼り足してください。</p>
            {(() => {
              // 貼る文章には、添付する（チェックした）画像のファイル名だけを書く
              const text = pasteText(
                instructionsFor(drawAI),
                pages.map((pid) => {
                  const idx = doc.pageOrder.indexOf(pid);
                  const shorts = panelShortIds(doc.pages[pid]);
                  const panels = new Map([...shorts].map(([id, sh]) => [id, panelFileName(idx, sh)] as const).filter(([, fn]) => picked.has(fn)));
                  return pageNotes(doc, pid, { page: pageFileName(idx), panels });
                }),
              );
              return (
                <div className="text-card">
                  <pre className="text-preview">{text}</pre>
                  <div className="text-actions">
                    <button className="btn btn-small btn-primary" onClick={() => void copy(text, '貼る文章')}>コピー</button>
                  </div>
                </div>
              );
            })()}

            {drawAI === 'nb3' && (
              <>
                <h3 className="export-head">一部だけ直したいとき（コピー用）</h3>
                <p className="hint">Nano Banana 3 は、指定したところだけを直すのが得意です。仕上がりを見て直したいところがあれば、〇〇を書き換えて送ってください。</p>
                <div className="text-card">
                  <pre className="text-preview">{NB3_FIX_TEMPLATE}</pre>
                  <div className="text-actions">
                    <button className="btn btn-small btn-primary" onClick={() => void copy(NB3_FIX_TEMPLATE, '直し方の文')}>コピー</button>
                  </div>
                </div>
              </>
            )}

            <h3 className="export-head">添付する画像</h3>
            {refChars.length > 0 && (
              <div className="chip-list">
                <span className="hint">参照画像：</span>
                <button className={`chip ${refMode === 'each' ? 'active' : ''}`} onClick={() => setRefMode('each')}>キャラごと（{refChars.length}枚）</button>
                <button className={`chip ${refMode === 'sheet' ? 'active' : ''}`} onClick={() => setRefMode('sheet')}>キャラ表1枚</button>
              </div>
            )}
            <div className={`attach-count ${total > ATTACH_LIMIT ? 'over' : ''}`} role="status">
              <span>
                添付 <strong>{total}</strong> / {ATTACH_LIMIT}個
              </span>
              <small>
                画像ネーム{pickedList.length}枚＋参照画像{refCount}枚
                {total > ATTACH_LIMIT ? `　→ ${ATTACH_LIMIT}個を超えています。チェックを外してください` : ''}
              </small>
            </div>
            {doc.characters.length > 0 && refChars.length === 0 && (
              <p className="hint">人物やアップにキャラが決まっていないので、参照画像は入れません。人物を選んでキャラを決めると、そのキャラの参照画像が数に入ります。</p>
            )}
            {refChars.length > 0 && leftOut.length > 0 && (
              <p className="hint">書き出すページに出てこない {leftOut.map((c) => `「${c.name}」`).join('')} の参照画像は入れません（数にも入れていません）。</p>
            )}
            {PUPPETS.filter((p) => refChars.some((c) => c.name === p.name)).map((p) => {
              const c = refChars.find((x) => x.name === p.name)!;
              return (
                <div key={p.id} className="puppet-export">
                  <img src={p.sheet} alt="" />
                  <span>
                    {c.label}：{p.name}の参照画像（設定画）
                    <br />
                    <a className="btn btn-small" href={p.sheet} download={`ref-${c.label} ${p.name}.jpg`}>
                      設定画を保存
                    </a>
                  </span>
                </div>
              );
            })}
            <p className="hint">ページ全体の画像は必ず入れます。コマごとの画像は予備なので、細かいコマを優先して選んであります。参照画像は最初に添付し、ファイル名は「ref-A」のようにキャラIDで始めてください。</p>
            <button className="btn btn-primary wide" disabled={pickedList.length === 0} onClick={() => void save(pickedList)}>
              <Icon name="download" size={18} /> 選んだ画像{pickedList.length}枚を書き出す（保存・共有）
            </button>
            <div className="export-grid">
              {sorted.map((img) => {
                const pageNo = doc.pageOrder.indexOf(img.pageId) + 1;
                const name = img.kind === 'page' ? `P${pageNo} ページ全体` : `P${pageNo} ${info.get(img.panelId!)?.label ?? 'コマ'}`;
                const on = picked.has(img.fileName);
                return (
                  <div key={img.fileName} className={`export-card ${on ? 'picked' : ''}`}>
                    <label className="export-check">
                      <input type="checkbox" checked={on} onChange={() => toggle(img.fileName)} aria-label={`${name}を添付する`} />
                    </label>
                    <div className="export-thumb" onClick={() => toggle(img.fileName)}>
                      <img src={urlOf.get(img)} alt={name} />
                    </div>
                    <div className="export-meta">
                      <strong>{name}</strong>
                      <small>{img.fileName}</small>
                    </div>
                    <button className="btn btn-small" onClick={() => void save([img])}>
                      保存
                    </button>
                  </div>
                );
              })}
            </div>

            <h3 className="export-head">文章を別々に見る・保存する</h3>
            <h3 className="export-head">共通作画指示文</h3>
            <div className="text-card">
              <pre className="text-preview">{COMMON_INSTRUCTIONS}</pre>
              <div className="text-actions">
                <button className="btn btn-small btn-primary" onClick={() => void copy(COMMON_INSTRUCTIONS, '共通作画指示文')}>コピー</button>
                <button className="btn btn-small" onClick={() => void shareOrDownload([textFile(INSTRUCTIONS_FILE, COMMON_INSTRUCTIONS)], INSTRUCTIONS_FILE)}>保存</button>
              </div>
            </div>

            <h3 className="export-head">補助情報シート</h3>
            {notes.map((n) => (
              <details key={n.pageId} className="text-card" open={notes.length === 1}>
                <summary>
                  P{doc.pageOrder.indexOf(n.pageId) + 1}　<small>{n.fileName}</small>
                </summary>
                <pre className="text-preview">{n.text}</pre>
                <div className="text-actions">
                  <button className="btn btn-small btn-primary" onClick={() => void copy(n.text, '補助情報シート')}>コピー</button>
                  <button className="btn btn-small" onClick={() => void shareOrDownload([textFile(n.fileName, n.text)], n.fileName)}>保存</button>
                </div>
              </details>
            ))}

          </>
        )}
      </main>
    </div>
  );
}
