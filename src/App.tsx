import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';

// 書き出し画面は必要なときだけ読み込む（編集画面を軽く保つ）
const ExportScreen = lazy(() => import('./ui/ExportScreen').then((m) => ({ default: m.ExportScreen })));
import { ProjectStore } from './state/projectStore';
import { loadProject, requestPersistence } from './storage/db';
import { startCloud, syncIfWaiting, useCloud } from './state/cloud';
import { openProject, setOpenProject } from './state/openProject';
import { EditorScreen } from './ui/EditorScreen';
import { FinishScreen } from './ui/FinishScreen';

import { GuideScreen } from './ui/GuideScreen';
import { HomeScreen } from './ui/HomeScreen';
import { ProjectScreen } from './ui/ProjectScreen';
import { navigate, useRoute } from './ui/router';
import { Toast } from './ui/Sheet';
import { applyUpdate, getPwaState, subscribePwa, type PwaState } from './pwa';
import { APP_VERSION } from './core/constants';

export default function App() {
  const route = useRoute();
  const [store, setStore] = useState<ProjectStore | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const toast = useCallback((t: string) => {
    setToastText(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastText(null), 2600);
  }, []);

  useEffect(() => {
    void requestPersistence();
    // 新しい版に切り替えた直後なら知らせる
    try {
      if (sessionStorage.getItem('mnt-updated')) {
        sessionStorage.removeItem('mnt-updated');
        toast(`新しい版（${APP_VERSION}）にしました`);
      }
    } catch {
      /* 使えない環境では知らせない */
    }
  }, [toast]);

  // ---- 新しい版の切り替え：安全な画面（ホーム・作品・ガイド）では自動、編集中はバーで知らせる ----
  const [pwa, setPwa] = useState<PwaState>(getPwaState());
  useEffect(() => subscribePwa(setPwa), []);
  const storeRef = useRef(store);
  storeRef.current = store;
  const doUpdate = useCallback(() => {
    void applyUpdate(async () => {
      await storeRef.current?.flush(); // 先に保存
      try {
        sessionStorage.setItem('mnt-updated', '1');
      } catch {
        /* なし */
      }
    });
  }, []);
  const safeScreen = route.name === 'home' || route.name === 'project' || route.name === 'guide';
  useEffect(() => {
    if (!pwa.updateReady || !safeScreen) return;
    // 同じ版で何度も読み込み直さないように（うまく切り替わらないときはバーに任せる）
    const key = `mnt-tried-${pwa.latest?.build ?? 'x'}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      return;
    }
    doUpdate();
  }, [pwa.updateReady, pwa.latest, safeScreen, doUpdate]);

  // 画面に必要な作品を読み込む／作品一覧に戻ったら保存して閉じる
  // ガイドを開いている間は、開いていた作品をそのまま持っておく（戻ったときに読み込み直さない）
  const projectId = route.name === 'home' ? null : route.name === 'guide' ? (store?.current.id ?? null) : route.projectId;
  useEffect(() => {
    let cancelled = false;
    if (!projectId) {
      if (store) void store.flush().then(() => !cancelled && setStore(null));
      return;
    }
    if (store?.current.id === projectId) return;
    void (async () => {
      if (store) await store.flush();
      const doc = await loadProject(projectId);
      if (cancelled) return;
      if (!doc) {
        toast('作品が見つかりませんでした');
        navigate({ name: 'home' }, { replace: true });
        return;
      }
      setStore(new ProjectStore(doc));
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // アプリを閉じる・裏に回すときは、待たずにすぐ保存
  useEffect(() => {
    if (!store) return;
    const flush = () => void store.flush();
    const onVis = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [store]);

  // ---- クラウド保存（1.41.0）：編集の途中・シートを開いている・文字を入力している間は、ほかの端末の変更を取り込まない ----
  useEffect(() => {
    setOpenProject(store);
    return () => setOpenProject(null);
  }, [store]);
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => {
    startCloud(() => {
      const r = routeRef.current;
      if (r.name === 'finish' && r.finishId) return false;
      // つなぐ画面（クラウド保存の状態が出ている）だけは、開いたままでも取り込む
      if ((document.querySelector('.sheet-backdrop') && !document.querySelector('.cloud-panel')) || document.activeElement?.matches('input, textarea')) return false;
      const s = openProject();
      return !s || (s.isClean && (r.name === 'project' || s.idleMs > 8000));
    });
  }, []);
  useEffect(() => syncIfWaiting(), [route]);
  const { applied } = useCloud();
  // 取り込んだものが、いまの画面に関わるときだけ、画面を作り直す
  const [cloudTick, setCloudTick] = useState(0);
  useEffect(() => {
    if (!applied.n) return;
    const s = openProject();
    if (s?.removed) {
      toast(`「${s.current.name}」は、ほかの端末で削除されました`);
      navigate({ name: 'home' }, { replace: true });
      return;
    }
    const r = routeRef.current;
    const id = 'projectId' in r ? r.projectId : null;
    if (id && !applied.keys.some((k) => k === `projects/${id}` || k.includes(`/${id}/`) || k.startsWith('finish'))) return;
    if ((r.name === 'editor' || r.name === 'panel') && s && !s.current.pages[r.pageId]) navigate({ name: 'project', projectId: r.projectId }, { replace: true });
    if (id) toast('ほかの端末の変更を取り込みました');
    setCloudTick((n) => n + 1);
  }, [applied, toast]);

  let content: React.ReactNode;
  if (route.name === 'home') {
    content = <HomeScreen toast={toast} />;
  } else if (route.name === 'guide') {
    content = <GuideScreen toast={toast} />;
  } else if (!store || store.current.id !== route.projectId) {
    content = <div className="screen loading">読み込み中…</div>;
  } else if (route.name === 'project') {
    content = <ProjectScreen store={store} toast={toast} />;
  } else if (route.name === 'export') {
    content = (
      <Suspense fallback={<div className="screen loading">読み込み中…</div>}>
      <ExportScreen
        store={store}
        pageId={route.pageId}
        back={route.pageId ? { name: 'editor', projectId: route.projectId, pageId: route.pageId } : { name: 'project', projectId: route.projectId }}
        toast={toast}
      />
      </Suspense>
    );
  } else if (route.name === 'finish') {
    content = <FinishScreen key={`${route.finishId ?? 'list'}-${cloudTick}`} store={store} finishId={route.finishId} toast={toast} />;
  } else if ((route.name === 'panel' || route.name === 'editor') && !store.current.pages[route.pageId]) {
    content = <div className="screen loading">読み込み中…</div>;
  } else if (route.name === 'panel') {
    content = <EditorScreen key={`${route.pageId}-${route.panelId}-${cloudTick}`} store={store} pageId={route.pageId} focusPanelId={route.panelId} toast={toast} />;
  } else {
    content = <EditorScreen key={`${route.pageId}-${cloudTick}`} store={store} pageId={route.pageId} toast={toast} />;
  }

  return (
    <>
      {content}
      {pwa.updateReady && (
        <div className="update-bar" role="status">
          <span>新しい版があります{pwa.latest ? `（${pwa.latest.version}）` : ''}</span>
          <button className="btn btn-small btn-primary" onClick={doUpdate}>
            更新
          </button>
        </div>
      )}
      <Toast text={toastText} />
    </>
  );
}
