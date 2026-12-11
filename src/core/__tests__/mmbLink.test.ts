import { describe, expect, it } from 'vitest';
import { parseLinkPaste } from '../mmbLink';

describe('MANGA MASTER BASE の連携コードを読む', () => {
  const code = 'mmbl_' + 'a'.repeat(43);
  it('住所とコードを取り出す（前後の空白・改行はあってもよい）', () => {
    expect(parseLinkPaste(`  https://mmb.example.workers.dev/link/${code}\n`)).toEqual({ base: 'https://mmb.example.workers.dev', code });
  });
  it('連携コードでない文は断る', () => {
    expect(parseLinkPaste('こんにちは')).toBeNull();
    expect(parseLinkPaste(`http://mmb.example.workers.dev/link/${code}`)).toBeNull(); // 鍵の無い http は使わない
    expect(parseLinkPaste(`https://mmb.example.workers.dev/mcp/${code}`)).toBeNull();
    expect(parseLinkPaste(`https://mmb.example.workers.dev/link/mmb_${'a'.repeat(43)}`)).toBeNull();
  });
  it('手元の確認用（localhost）はよい', () => {
    expect(parseLinkPaste(`http://localhost:8787/link/${code}`)?.base).toBe('http://localhost:8787');
  });
});
