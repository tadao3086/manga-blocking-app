// ほかの端末との送り・受け取りのテスト（架空のデータのみ）
import { describe, expect, it } from 'vitest';
import { b64ToText, groupDeviceItems, guessDeviceName, parsePayload, splitParts, textToB64, type DeviceItem } from '../deviceTransfer';
import { createProject, addPage } from '../ops';
import { migrateProject } from '../migrate';

describe('ほかの端末との送り・受け取り', () => {
  it('日本語を含む作品ファイルを、文字にして分けても、1つに戻すと同じになる', () => {
    const doc = createProject('架空のネーム・テスト');
    addPage(doc, '9:16', doc.pages[doc.pageOrder[0]]?.templateId ?? 'single');
    const payload = { app: 'manga-name-tool', kind: 'blocking-project', project: doc, origin: { workId: 'w_x', workTitle: '架空', episodeNumber: 1 } };
    const parts = splitParts(textToB64(JSON.stringify(payload)), 100);
    expect(parts.length).toBeGreaterThan(3);
    const back = parsePayload(parts.join(''));
    expect(back.origin?.workTitle).toBe('架空');
    expect(migrateProject(back.project).name).toBe('架空のネーム・テスト');
    expect(b64ToText(textToB64('うさ耳の子🐰'))).toBe('うさ耳の子🐰');
  });
  it('かけらが足りない・別のアプリのものは断る', () => {
    const t = textToB64(JSON.stringify({ app: 'manga-name-tool', kind: 'blocking-project', project: createProject('x') }));
    expect(() => parsePayload(t.slice(8))).toThrow();
    expect(() => parsePayload(textToB64(JSON.stringify({ app: 'other', project: {} })))).toThrow();
  });
  it('端末の呼び名', () => {
    expect(guessDeviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe('iPhone');
    expect(guessDeviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('Mac');
  });
  it('かけらを作品ごとにまとめ、自分が送ったもの・そろっていないものが分かる', () => {
    const it2 = (id: string, part: number, device: string, batch = 'snd_a'): DeviceItem => ({
      id,
      title: '架空',
      meta: { kind: 'blocking-project', projectName: '架空', batch, part, parts: 2, device, deviceName: 'iPhone' },
      size: 5,
      createdAt: '2026-12-09T00:00:00Z',
    });
    const g = groupDeviceItems([it2('b2', 2, 'dev_a'), it2('b1', 1, 'dev_a'), it2('c1', 1, 'dev_b', 'snd_b'), { ...it2('x', 1, 'dev_a', 'snd_x'), meta: { kind: 'name-project' } }], 'dev_b');
    expect(g).toHaveLength(2);
    const a = g.find((x) => x.batch === 'snd_a')!;
    expect(a.ids).toEqual(['b1', 'b2']);
    expect(a.complete).toBe(true);
    expect(a.mine).toBe(false);
    expect(g.find((x) => x.batch === 'snd_b')!.mine).toBe(true);
    expect(g.find((x) => x.batch === 'snd_b')!.complete).toBe(false);
  });
});
