// ============================================================
// 「次の一歩」：作品の中身を見て、今どこまで進んだかと、次にやることを1つだけ決める。
// 画面に依存しない（テストできるように）。保存データの形は変えない。
// 「このままでOK」で飛ばしたものは skips（`手順:ID` の集まり）で受け取る。
// ============================================================
import { panelLabels, readingOrder } from './labels';
import { pageNo } from './pageNo';
import type { ProjectDoc } from './types';

export type StepKey = 'chars' | 'panels' | 'figures' | 'who' | 'bubbles' | 'export';

export const STEPS: { key: StepKey; label: string }[] = [
  { key: 'chars', label: 'キャラ登録' },
  { key: 'panels', label: 'コマ割り' },
  { key: 'figures', label: '人物を置く' },
  { key: 'who', label: '誰かを決める' },
  { key: 'bubbles', label: '吹き出し' },
  { key: 'export', label: '書き出し' },
];

/** ボタンを押したときの行き先 */
export type NavAction =
  | { kind: 'chars'; pageId: string }
  | { kind: 'template'; pageId: string }
  | { kind: 'add-figure'; pageId: string; panelId: string }
  | { kind: 'fig-char'; pageId: string; panelId: string | null; figureId: string }
  | { kind: 'page'; pageId: string }
  | { kind: 'export' };

export interface NextStep {
  /** STEPS の何番目か（0から） */
  index: number;
  step: StepKey;
  /** 次にやること（1行） */
  title: string;
  /** ボタンの文字と行き先 */
  button: string;
  action: NavAction;
  /** 「このままでOK」で飛ばせるときの印（`手順:ID`） */
  skipKey?: string;
  skipLabel?: string;
}

export function nextStep(doc: ProjectDoc, opts: { preferPageId?: string | null; skips?: Set<string> } = {}): NextStep {
  const skips = opts.skips ?? new Set<string>();
  const pages = doc.pageOrder.filter((id) => doc.pages[id]);
  // いま開いているページを先に調べる（同じ手順の中で）
  const ordered = opts.preferPageId && pages.includes(opts.preferPageId) ? [opts.preferPageId, ...pages.filter((p) => p !== opts.preferPageId)] : pages;
  const pno = (pageId: string) => `P${pageNo(doc, pageId)}`;
  const first = pages[0];
  const make = (step: StepKey, rest: Omit<NextStep, 'index' | 'step'>): NextStep => ({ index: STEPS.findIndex((s) => s.key === step), step, ...rest });

  // ① キャラ登録
  if (doc.characters.length === 0 && !skips.has('chars:all') && first) {
    return make('chars', {
      title: 'キャラを登録しましょう（A・Bの記号で、誰がどこにいるかChatGPTに伝わります）',
      button: '登録する',
      action: { kind: 'chars', pageId: opts.preferPageId && pages.includes(opts.preferPageId) ? opts.preferPageId : first },
      skipKey: 'chars:all',
      skipLabel: 'キャラなしで進む',
    });
  }

  // ② コマ割り（コマが1つ以下のページ）
  for (const pid of ordered) {
    const page = doc.pages[pid];
    if (page.panelIds.length <= 1 && !skips.has(`panels:${pid}`)) {
      return make('panels', {
        title: `${pno(pid)}のコマを割りましょう`,
        button: 'テンプレートを開く',
        action: { kind: 'template', pageId: pid },
        skipKey: `panels:${pid}`,
        skipLabel: '1コマのままでOK',
      });
    }
  }

  // ③ 人物を置く（人物もパーツもいないコマ）
  for (const pid of ordered) {
    // 「このページは人物なしでOK」で、ページごと飛ばしたもの（1.30.3〜。前の版の1コマずつのものも有効）
    if (skips.has(`figures-page:${pid}`)) continue;
    const page = doc.pages[pid];
    const panels = page.panelIds.map((id) => doc.panels[id]).filter(Boolean);
    const labels = panelLabels(panels);
    for (const panelId of readingOrder(panels)) {
      if (skips.has(`figures:${panelId}`)) continue;
      const has =
        Object.values(doc.figures).some((f) => f.pageId === pid && f.panelId === panelId) ||
        Object.values(doc.parts).some((p) => p.pageId === pid && p.panelId === panelId);
      if (!has) {
        const label = labels.get(panelId) ?? 'コマ';
        return make('figures', {
          title: `${pno(pid)}の${label}に、まだ人物がいません`,
          button: `${label}へ`,
          action: { kind: 'add-figure', pageId: pid, panelId },
          skipKey: `figures-page:${pid}`,
          skipLabel: 'このページは人物なしでOK',
        });
      }
    }
  }

  // ④ 誰かを決める（キャラが決まっていない人物）
  if (doc.characters.length > 0) {
    for (const pid of ordered) {
      const page = doc.pages[pid];
      const panels = page.panelIds.map((id) => doc.panels[id]).filter(Boolean);
      const labels = panelLabels(panels);
      const fig = page.layerOrder.map((id) => doc.figures[id]).find((f) => f && f.characterId === null && !skips.has(`who:${f.id}`));
      if (fig) {
        const where = fig.panelId ? labels.get(fig.panelId) ?? 'コマ' : 'コマの外';
        return make('who', {
          title: `${pno(pid)}の${where}の人物が、誰か決まっていません`,
          button: '決める',
          action: { kind: 'fig-char', pageId: pid, panelId: fig.panelId, figureId: fig.id },
          skipKey: `who:${fig.id}`,
          skipLabel: '決めなくてOK',
        });
      }
    }
  }

  // ⑤ 吹き出し（吹き出しがないページ。セリフのないページもあるので飛ばせる）
  for (const pid of ordered) {
    if (skips.has(`bubbles:${pid}`)) continue;
    const has = Object.values(doc.bubbles).some((b) => b.pageId === pid && b.shape !== 'sfx');
    if (!has) {
      return make('bubbles', {
        title: `${pno(pid)}に吹き出しがありません。セリフのあるコマに置きましょう`,
        button: `${pno(pid)}へ`,
        action: { kind: 'page', pageId: pid },
        skipKey: `bubbles:${pid}`,
        skipLabel: 'セリフなし',
      });
    }
  }

  // ⑥ 書き出し
  return make('export', {
    title: '全部のページがそろいました。書き出して、ChatGPTやMANGA MASTER BASEへ渡しましょう',
    button: '書き出しへ',
    action: { kind: 'export' },
  });
}
