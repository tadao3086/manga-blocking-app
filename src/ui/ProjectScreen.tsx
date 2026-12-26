import { useEffect, useState } from 'react';
import { getMeta, type MetaRecord } from '../storage/db';
import { BackupReminder, remindersFor } from './BackupReminder';
import { aspectById } from '../core/constants';
import { hasPageNos, pageNo, pageNos, setPageNo } from '../core/pageNo';
import { addPage, deletePage, duplicatePage, movePage } from '../core/ops';
import { PageThumb } from '../render/PageArt';
import { useProject, type ProjectStore } from '../state/projectStore';
import { exportProject } from './backup';
import { Icon } from './Icon';
import { NavBand } from './NavBand';
import { originOf } from '../core/mmbLink';
import { goBack, navigate } from './router';
import { ConfirmSheet, Sheet, TextInputSheet } from './Sheet';
import { AspectPicker, TemplatePicker } from './TemplatePicker';
import { HistoryButtons, SaveBadge } from './common';
import { CharacterManageSheet } from './ElementSheets';
import { DeviceSendSheet } from './DeviceTransfer';

type SheetState = null | { kind: 'chars' } | { kind: 'add' } | { kind: 'page'; pageId: string } | { kind: 'delete'; pageId: string } | { kind: 'pageno'; pageId: string } | { kind: 'menu' } | { kind: 'rename' } | { kind: 'device' };

export function ProjectScreen({ store, toast }: { store: ProjectStore; toast: (t: string) => void }) {
  const { doc } = useProject(store);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [meta, setMeta] = useState<MetaRecord | undefined>(undefined);
  const [metaTick, setMetaTick] = useState(0);
  useEffect(() => {
    void getMeta(doc.id).then(setMeta);
  }, [doc.id, metaTick]);
  const lastAspect = doc.pages[doc.pageOrder[doc.pageOrder.length - 1]]?.aspectId ?? '9:16';
  const [addAspect, setAddAspect] = useState(lastAspect);

  const openPage = (pageId: string) => navigate({ name: 'editor', projectId: doc.id, pageId });

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" aria-label="作品一覧へ戻る" onClick={() => goBack({ name: 'home' })}>
          <Icon name="back" />
        </button>
        <button className="topbar-title as-button" onClick={() => setSheet({ kind: 'rename' })}>
          <span className="title-text">{doc.name}</span>
        </button>
        <HistoryButtons store={store} />
        <SaveBadge store={store} />
        <button className="icon-btn" data-tour="project-menu" aria-label="作品メニュー" onClick={() => setSheet({ kind: 'menu' })}>
          <Icon name="more" />
        </button>
      </header>

      <main className="scroll-area">
        <NavBand doc={doc} toast={toast} where="editor" />
        {(() => {
          // MANGA MASTER BASE の話から来た作品なら、どの話かと、検収・採用の場所を案内する（リンクでは開かない）
          const o = originOf(doc);
          if (!o?.workTitle) return null;
          return (
            <p className="flow-origin">
              この作品は MANGA MASTER BASE の「{o.workTitle}{o.episodeNumber ? ` 第${o.episodeNumber}話` : ''}」から来ました。描いてもらった原稿の検収・採用は、ホーム画面の「M.M.BASE」でこの話を開いて行います。
            </p>
          );
        })()}
        <BackupReminder
          items={remindersFor([doc], new Map(meta ? [[doc.id, meta]] : []))}
          toast={toast}
          onChanged={() => setMetaTick((n) => n + 1)}
        />
        <div className="page-grid">
          {doc.pageOrder.map((pid) => {
            const page = doc.pages[pid];
            return (
              <div key={pid} className="page-card">
                <button className="page-open" data-tour="page-open" onClick={() => openPage(pid)} aria-label={`${pageNo(doc, pid)}ページ目を編集`}>
                  <PageThumb doc={doc} page={page} className="page-thumb" />
                </button>
                <div className="page-card-foot">
                  <span className="page-no">P{pageNo(doc, pid)}</span>
                  <span className="page-aspect">{aspectById(page.aspectId).label}</span>
                  <button className="icon-btn small" data-tour="page-menu" aria-label="ページメニュー" onClick={() => setSheet({ kind: 'page', pageId: pid })}>
                    <Icon name="more" size={20} />
                  </button>
                </div>
              </div>
            );
          })}
          <button
            className="page-card page-add"
            data-tour="page-add"
            onClick={() => {
              setAddAspect(lastAspect);
              setSheet({ kind: 'add' });
            }}
          >
            <Icon name="plus" size={30} />
            <span>ページを追加</span>
          </button>
        </div>
        {/* 書き出しを「…」の奥だけにしない（1.30.3〜） */}
        <button
          className="btn btn-primary wide export-main"
          data-tour="project-export-main"
          onClick={() => navigate({ name: 'export', projectId: doc.id })}
        >
          <Icon name="upload" /> 書き出し（作画AI用の画像ネーム）
        </button>
        {/* 完成ページの仕上げ直し（1.40.0）：描いたマンガのコマに、別に描いたコマの画像をはめ込む */}
        <button
          className="btn wide finish-entry"
          data-tour="project-finish"
          onClick={() => navigate({ name: 'finish', projectId: doc.id })}
        >
          <Icon name="photo" /> 完成ページの仕上げ直し
        </button>
      </main>

      {sheet?.kind === 'add' && (
        <Sheet title="ページを追加" onClose={() => setSheet(null)}>
          <h3 className="sheet-sub">ページの比率</h3>
          <AspectPicker value={addAspect} onPick={setAddAspect} />
          <h3 className="sheet-sub">コマ割りテンプレート（あとから自由に編集できます）</h3>
          <TemplatePicker
            aspectId={addAspect}
            onPick={(tid) => {
              store.update((d) => void addPage(d, addAspect, tid));
              setSheet(null);
              toast(`P${pageNos(store.current).at(-1)} を追加しました`);
            }}
          />
        </Sheet>
      )}

      {sheet?.kind === 'page' && (() => {
        const idx = doc.pageOrder.indexOf(sheet.pageId);
        const no = pageNo(doc, sheet.pageId);
        return (
          <Sheet title={`P${no} のメニュー`} onClose={() => setSheet(null)}>
            <div className="menu-list">
              <button className="menu-item" onClick={() => { setSheet(null); openPage(sheet.pageId); }}>
                <Icon name="edit" /> 編集する
              </button>
              <button
                data-tour="page-dup" className="menu-item"
                onClick={() => {
                  store.update((d) => void duplicatePage(d, sheet.pageId));
                  setSheet(null);
                  toast(`P${no} を複製しました（すぐ後ろに追加）`);
                }}
              >
                <Icon name="copy" /> 複製する
              </button>
              <button
                className="menu-item"
                disabled={idx === 0}
                onClick={() => {
                  store.update((d) => movePage(d, sheet.pageId, -1));
                  setSheet(null);
                }}
              >
                <Icon name="left" /> 1つ前へ移動
              </button>
              <button
                data-tour="page-next" className="menu-item"
                disabled={idx === doc.pageOrder.length - 1}
                onClick={() => {
                  store.update((d) => movePage(d, sheet.pageId, 1));
                  setSheet(null);
                }}
              >
                <Icon name="right" /> 1つ後ろへ移動
              </button>
              {(hasPageNos(doc) || originOf(doc)) && (
                <button className="menu-item" onClick={() => setSheet({ kind: 'pageno', pageId: sheet.pageId })}>
                  <Icon name="edit" /> ページ番号を変える
                </button>
              )}
              <button
                data-tour="page-delete" className="menu-item danger"
                disabled={doc.pageOrder.length <= 1}
                onClick={() => setSheet({ kind: 'delete', pageId: sheet.pageId })}
              >
                <Icon name="trash" /> 削除する
              </button>
            </div>
            {doc.pageOrder.length <= 1 && <p className="hint">最後の1ページは削除できません。</p>}
          </Sheet>
        );
      })()}

      {sheet?.kind === 'delete' && (
        <ConfirmSheet
          title="ページを削除"
          message={<>P{pageNo(doc, sheet.pageId)} を削除します。（直後なら「↶ 取り消し」で戻せます）</>}
          okLabel="削除する"
          danger
          onClose={() => setSheet(null)}
          onOk={() => {
            store.update((d) => deletePage(d, sheet.pageId));
            toast('ページを削除しました');
          }}
        />
      )}

      {sheet?.kind === 'pageno' && (
        <TextInputSheet
          title="ページ番号を変える"
          initial={String(pageNo(doc, sheet.pageId))}
          note="MANGA MASTER BASE の話の、何ページ目かを入れてください。送り返すときも、この番号のページに入ります。"
          okLabel="変える"
          numeric
          onClose={() => setSheet(null)}
          onOk={(v) => {
            const n = Number(v.normalize('NFKC'));
            if (!Number.isInteger(n) || n < 1 || n > 999) return toast('1から999までの数を入れてください');
            if (n === pageNo(doc, sheet.pageId)) return;
            let ok = false;
            store.update((d) => void (ok = setPageNo(d, sheet.pageId, n)));
            toast(ok ? `P${n} に変えました（↶ で戻せます）` : `P${n} は、ほかのページが使っています`);
          }}
        />
      )}

      {sheet?.kind === 'menu' && (
        <Sheet title="作品メニュー" onClose={() => setSheet(null)}>
          <div className="menu-list">
            <button
              data-tour="project-export" className="menu-item"
              onClick={() => {
                setSheet(null);
                navigate({ name: 'export', projectId: doc.id });
              }}
            >
              <Icon name="upload" /> 書き出し（作画AI用の画像ネーム）
            </button>
            <button
              className="menu-item"
              onClick={async () => {
                setSheet(null);
                await store.flush();
                const r = await exportProject(store.current);
                if (r !== 'cancelled') toast('バックアップを書き出しました');
                setMetaTick((n) => n + 1);
              }}
            >
              <Icon name="download" /> バックアップを書き出す（編集用ファイル）
            </button>
            <button className="menu-item" onClick={() => setSheet({ kind: 'device' })}>
              <Icon name="upload" /> ほかの端末へ送る（iPhone・Mac）
            </button>
            <button className="menu-item" onClick={() => setSheet({ kind: 'chars' })}>
              <Icon name="user" /> キャラ登録（この作品）
            </button>
            <button className="menu-item" onClick={() => setSheet({ kind: 'rename' })}>
              <Icon name="edit" /> 作品名を変更
            </button>
          </div>
          <p className="hint">
            バックアップは、この作品を後で読み込み直せる編集用ファイルです（漫画用の画像ではありません）。iPhoneでは共有メニューから「ファイルに保存」を選んでください。
          </p>
        </Sheet>
      )}

      {sheet?.kind === 'device' && (
        <DeviceSendSheet
          doc={doc}
          toast={toast}
          onClose={() => setSheet(null)}
          beforeSend={async () => {
            await store.flush();
            return store.current;
          }}
        />
      )}

      {sheet?.kind === 'chars' && <CharacterManageSheet store={store} toast={toast} onClose={() => setSheet(null)} />}

      {sheet?.kind === 'rename' && (
        <TextInputSheet
          title="作品名を変更"
          initial={doc.name}
          okLabel="変更"
          onClose={() => setSheet(null)}
          onOk={(name) => store.update((d) => void (d.name = name))}
        />
      )}
    </div>
  );
}
