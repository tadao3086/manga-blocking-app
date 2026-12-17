import { describe, expect, it } from 'vitest';
import { fitInBox, rectAfterCrop, rectAfterReplace, adjustCrop, croppedSize, FULL_CROP, MIN_CROP, fitUnderlay, moveUnderlay, scaleUnderlay, shrinkSize, tintPixels, underlayScale } from '../underlay';

const page = { width: 1000, height: 1778 };

describe('下敷き', () => {
  it('縦横比を変えずに、ページのまん中に収める', () => {
    const tall = fitUnderlay(page, { width: 941, height: 1672 });
    expect(tall.w).toBeCloseTo(1000, 0);
    expect(tall.w / tall.h).toBeCloseTo(941 / 1672, 5);
    const b5 = fitUnderlay(page, { width: 1000, height: 1414 });
    expect(b5).toEqual({ x: 0, y: 182, w: 1000, h: 1414 });
  });
  it('大きい画像だけ縮める', () => {
    expect(shrinkSize({ width: 3000, height: 4000 })).toEqual({ width: 1800, height: 2400 });
    expect(shrinkSize({ width: 600, height: 800 })).toEqual({ width: 600, height: 800 });
  });
  it('指定した点を動かさずに拡大し、0.05〜4倍に収める', () => {
    const r = fitUnderlay(page, { width: 1000, height: 1414 });
    const at = { x: 500, y: 889 };
    const twice = scaleUnderlay(page, r, 2, at);
    expect(underlayScale(page, twice)).toBeCloseTo(2);
    expect(twice.x + twice.w / 2).toBeCloseTo(500);
    expect(underlayScale(page, scaleUnderlay(page, r, 100, at))).toBeCloseTo(4);
    expect(underlayScale(page, scaleUnderlay(page, r, 0.001, at))).toBeCloseTo(0.05);
  });
  it('動かしても、ページの外へ見失わない', () => {
    const r = fitUnderlay(page, { width: 1000, height: 1414 });
    expect(moveUnderlay(page, r, 99999, -99999)).toMatchObject({ x: 920, y: 80 - 1414 });
  });
  it('切り取り：はしを動かしても画像の外へ出ず、つぶれない', () => {
    const c = adjustCrop(FULL_CROP, 'nw', 0.2, 0.1);
    expect(c).toEqual({ x: 0.2, y: 0.1, w: 0.8, h: 0.9 });
    expect(adjustCrop(c, 'nw', -9, -9)).toEqual(FULL_CROP);
    expect(adjustCrop(c, 'e', -9, 5).w).toBeCloseTo(MIN_CROP);
    expect(adjustCrop(c, 'e', -9, 5).h).toBe(0.9); // 横のつまみでは高さは変わらない
    expect(adjustCrop(c, 'move', -9, 9)).toMatchObject({ x: 0, w: 0.8, h: 0.9 });
  });
  it('切り取ったあとの縦横比で、ページに収める（見開きの片側）', () => {
    const half = croppedSize({ width: 2000, height: 1414, crop: { x: 0.5, y: 0, w: 0.5, h: 1 } });
    expect(fitUnderlay(page, half)).toEqual({ x: 0, y: 182, w: 1000, h: 1414 });
    expect(croppedSize({ width: 2000, height: 1414 })).toEqual({ width: 2000, height: 1414 });
  });
  it('コマに合わせた下敷きは、切り取り・差し替えのあともそのコマに収まる', () => {
    const panel = { x: 50, y: 50, w: 400, h: 300 };
    const u = { width: 800, height: 800, rect: fitInBox(panel, { width: 800, height: 800 }), opacity: 1, hidden: false };
    expect(u.rect).toEqual({ x: 100, y: 50, w: 300, h: 300 });
    expect(rectAfterCrop(page, [panel], u, { x: 0, y: 0, w: 1, h: 0.5 })).toEqual({ x: 50, y: 100, w: 400, h: 200 });
    expect(rectAfterReplace(page, [panel], u, { width: 400, height: 300 })).toEqual(panel);
  });
  it('横長のコマに合わせた下敷きを、ページ大と取り違えない', () => {
    const wide = { x: 13, y: 1312, w: 974, h: 450 };
    const size = { width: 913, height: 419 };
    const u = { ...size, rect: fitInBox(wide, size), opacity: 1, hidden: false };
    expect(rectAfterReplace(page, [wide], u, { width: 974, height: 450 })).toEqual(wide);
  });
  it('自由に置いた下敷きは、切り取っても絵の位置が動かない。ページ大のものはページに合わせ直す', () => {
    const u = { width: 800, height: 800, rect: { x: 300, y: 600, w: 200, h: 200 }, opacity: 1, hidden: false };
    expect(rectAfterCrop(page, [], u, { x: 0.5, y: 0, w: 0.5, h: 1 })).toEqual({ x: 400, y: 600, w: 100, h: 200 });
    const big = { ...u, rect: { x: 20, y: 400, w: 1000, h: 1000 } };
    expect(rectAfterCrop(page, [], big, { x: 0, y: 0, w: 1, h: 0.5 })).toEqual({ x: 0, y: 639, w: 1000, h: 500 });
  });
  it('白は透明、黒は青い線になる', () => {
    const px = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 0]);
    tintPixels(px);
    expect([px[3], px[7], px[11]]).toEqual([0, 255, 0]);
    expect([...px.slice(4, 7)]).toEqual([20, 120, 235]);
  });
});
