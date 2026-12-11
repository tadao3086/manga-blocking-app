// マンガづくりの流れ（1.22.0）：3アプリで同じ5段
import { describe, expect, it } from 'vitest';
import { FLOW_STEPS } from '../../ui/FlowBar';

describe('マンガづくりの流れ', () => {
  it('5段で、③が MANGA BLOCKING、④は外のAI（ホーム画面のアプリが無い）', () => {
    expect(FLOW_STEPS.map((s) => s.name)).toEqual(['キャラ', '話・文字', '画像ネーム', '作画', '検収・採用']);
    expect(FLOW_STEPS[2].home).toBe('M.BLOCKING');
    expect(FLOW_STEPS[3].home).toBeNull();
    expect(FLOW_STEPS[1].home).toBe('M.M.BASE');
  });
});
