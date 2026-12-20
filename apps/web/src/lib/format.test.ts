// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { fmtNum, fmtVnd } from './format.ts';

const plain = (s: string) => s.replace(/\s/g, ' ');

describe('Định dạng tiền', () => {
  it('không hiện -0 ₫ khi số tiền là -0 hoặc âm dưới nửa đồng', () => {
    expect(plain(fmtVnd(-0))).toBe('0 ₫');
    expect(plain(fmtVnd(-0.4))).toBe('0 ₫');
    expect(plain(fmtVnd(0 * -1))).toBe('0 ₫');
    expect(fmtNum(-0)).toBe('0');
  });
  it('số âm thật vẫn giữ dấu, số dương có dấu chấm ngăn nghìn', () => {
    expect(plain(fmtVnd(-20000))).toBe('-20.000 ₫');
    expect(plain(fmtVnd(70000))).toBe('70.000 ₫');
  });
});
