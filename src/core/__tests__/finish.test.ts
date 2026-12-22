import { describe, expect, it } from 'vitest';
import { bbox } from '../geometry';
import {
  borderPx, containRect, coverRect, DEFAULT_BORDER, dragShape, fillRange, finishFileName, limitSize, movePiece,
  newPiece, newRangePoints, pieceShape, rangeUnder, recropPiece, scalePiece,
} from '../finish';

const page = { width: 1000, height: 1500 };
const img = { id: 'i', width: 800, height: 400 };
const range = { id: 'r', points: [{ x: 100, y: 200 }, { x: 500, y: 200 }, { x: 500, y: 600 }, { x: 100, y: 600 }] };

describe('完成ページの仕上げ直し（1.40.0）', () => {
  it('大きすぎる画像だけ、長辺4096pxに縮める', () => {
    expect(limitSize({ width: 8192, height: 4096 })).toEqual({ width: 4096, height: 2048 });
    expect(limitSize({ width: 1024, height: 1536 })).toEqual({ width: 1024, height: 1536 });
  });
  it('埋める・全体が入る', () => {
    const box = { x: 0, y: 0, w: 400, h: 400 };
    const c = coverRect(box, img);
    expect(c.h).toBeCloseTo(400);
    expect(c.w).toBeCloseTo(800);
    const n = containRect(box, img);
    expect(n.w).toBeCloseTo(400);
    expect(n.h).toBeCloseTo(200);
    expect(n.y).toBeCloseTo(100);
  });
  it('●で角、◆で辺を動かす。ページの外・つぶれ・裏返しにはしない', () => {
    const pts = [{ x: 100, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 400 }, { x: 100, y: 400 }];
    expect(dragShape(page, pts, [1], 40, 30)![1]).toEqual({ x: 540, y: 130 });
    expect(dragShape(page, pts, [1, 2], 50, 30)!.map((p) => p.x)).toEqual([100, 550, 550, 100]);
    expect(dragShape(page, pts, [0], -999, -999)![0]).toEqual({ x: 0, y: 0 });
    expect(dragShape(page, pts, [1, 2], -395, 0)).toBeNull();
    expect(dragShape(page, pts, [1, 2], -600, 0)).toBeNull();
  });
  it('乗せたコマは、消した所のまん中に全体が入る。消した所が無ければページのまん中', () => {
    const b = bbox(pieceShape(newPiece(page, 'p', img, undefined, range)));
    expect(b).toMatchObject({ x: 100, y: 300, w: 400, h: 200 });
    const c = bbox(pieceShape(newPiece(page, 'p', img, undefined)));
    expect(c.x + c.w / 2).toBeCloseTo(500);
    expect(c.y + c.h / 2).toBeCloseTo(750);
  });
  it('大きさを変えても、指定した点は動かない。小さすぎ・大きすぎにはしない', () => {
    const f = newPiece(page, 'p', img, undefined, range);
    const b = bbox(pieceShape(scalePiece(page, f, 2, { x: 100, y: 300 })));
    expect(b).toMatchObject({ x: 100, y: 300, w: 800, h: 400 });
    expect(bbox(pieceShape(scalePiece(page, f, 0.00001))).h).toBeCloseTo(30);
    expect(bbox(pieceShape(scalePiece(page, f, 9999))).w).toBeCloseTo(4000);
  });
  it('自由に動かせるが、ページの外へは出しきらない', () => {
    const f = newPiece(page, 'p', img, undefined, range);
    expect(bbox(pieceShape(movePiece(page, f, 50, -20)))).toMatchObject({ x: 150, y: 280 });
    const b = bbox(pieceShape(movePiece(page, f, 99999, -99999)));
    expect(b.x).toBeLessThan(page.width);
    expect(b.y + b.h).toBeGreaterThan(0);
  });
  it('切り取り直しても、まん中は動かない', () => {
    const f = newPiece(page, 'p', img, undefined, range);
    const crop = [{ x: 200, y: 100 }, { x: 600, y: 100 }, { x: 600, y: 300 }, { x: 200, y: 300 }];
    const b = bbox(pieceShape(recropPiece(f, crop)));
    expect(b.x + b.w / 2).toBeCloseTo(300);
    expect(b.y + b.h / 2).toBeCloseTo(400);
    expect(recropPiece(f, crop).crop).toEqual(crop);
  });
  it('ぴったり：斜めの消した所でも、すき間なく同じ形になる', () => {
    const slant = { id: 's', points: [{ x: 100, y: 200 }, { x: 500, y: 260 }, { x: 460, y: 600 }, { x: 100, y: 560 }] };
    const f = fillRange(newPiece(page, 'p', img, undefined, slant), slant);
    pieceShape(f).forEach((p, i) => {
      expect(p.x).toBeCloseTo(slant.points[i].x);
      expect(p.y).toBeCloseTo(slant.points[i].y);
    });
  });
  it('重なっている消した所を選ぶ', () => {
    const far = { id: 'far', points: newRangePoints(page).map((p) => ({ x: p.x, y: p.y + 400 })) };
    const f = newPiece(page, 'p', img, undefined, range);
    expect(rangeUnder([far, range], f)?.id).toBe('r');
    expect(rangeUnder([], f)).toBeUndefined();
  });
  it('枠線の太さとファイル名', () => {
    expect(borderPx(page, DEFAULT_BORDER)).toBeCloseTo(4);
    expect(borderPx(page, { on: true, width: 1 })).toBeCloseTo(20);
    expect(finishFileName('作る側へ / 第1話', 0)).toBe('作る側へ_第1話_仕上げ1.png');
  });
});
