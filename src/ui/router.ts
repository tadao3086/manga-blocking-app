// ============================================================
// 画面切り替え（URLの # 部分で管理）。
// ブラウザ履歴に残すので、iPhoneのスワイプやブラウザの「戻る」でも前の画面に戻れる。
// 各履歴に「どの画面から来たか」を記録し、再読み込み後も「←」が正しく戻れるようにする。
// ============================================================
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'guide' }
  | { name: 'project'; projectId: string }
  | { name: 'editor'; projectId: string; pageId: string }
  | { name: 'panel'; projectId: string; pageId: string; panelId: string }
  | { name: 'export'; projectId: string; pageId?: string }
  | { name: 'finish'; projectId: string; finishId?: string };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'guide') return { name: 'guide' };
  if (parts[0] === 'p' && parts[1] && parts[2] === 'finish') {
    return { name: 'finish', projectId: parts[1], finishId: parts[3] };
  }
  if (parts[0] === 'p' && parts[1] && parts[2] === 'export') {
    return { name: 'export', projectId: parts[1], pageId: parts[3] };
  }
  if (parts[0] === 'p' && parts[1]) {
    if (parts[2] === 'page' && parts[3] && parts[4] === 'panel' && parts[5])
      return { name: 'panel', projectId: parts[1], pageId: parts[3], panelId: parts[5] };
    if (parts[2] === 'page' && parts[3]) return { name: 'editor', projectId: parts[1], pageId: parts[3] };
    return { name: 'project', projectId: parts[1] };
  }
  return { name: 'home' };
}

export function routeToHash(r: Route): string {
  switch (r.name) {
    case 'home':
      return '#/';
    case 'guide':
      return '#/guide';
    case 'project':
      return `#/p/${r.projectId}`;
    case 'editor':
      return `#/p/${r.projectId}/page/${r.pageId}`;
    case 'panel':
      return `#/p/${r.projectId}/page/${r.pageId}/panel/${r.panelId}`;
    case 'export':
      return r.pageId ? `#/p/${r.projectId}/export/${r.pageId}` : `#/p/${r.projectId}/export`;
    case 'finish':
      return r.finishId ? `#/p/${r.projectId}/finish/${r.finishId}` : `#/p/${r.projectId}/finish`;
  }
}

const EVENT = 'app-route-change';

function currentHash() {
  return location.hash || '#/';
}
function emit() {
  window.dispatchEvent(new Event(EVENT));
}
function state(): { from?: string } {
  return (history.state as { from?: string } | null) ?? {};
}

export function navigate(r: Route, opts: { replace?: boolean } = {}) {
  const h = routeToHash(r);
  if (h === currentHash()) return;
  if (opts.replace) history.replaceState({ from: state().from }, '', h);
  else history.pushState({ from: currentHash() }, '', h);
  emit();
}

/** 「←」ボタン：来た画面が親なら履歴を戻る（スワイプと同じ動き）。違えば親画面へ置き換え */
export function goBack(parent: Route) {
  const h = routeToHash(parent);
  if (state().from === h) {
    history.back();
  } else {
    history.replaceState({}, '', h);
    emit();
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(currentHash()));
    window.addEventListener(EVENT, onChange);
    window.addEventListener('popstate', onChange);
    window.addEventListener('hashchange', onChange);
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener('popstate', onChange);
      window.removeEventListener('hashchange', onChange);
    };
  }, []);
  return route;
}
