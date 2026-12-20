// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOUR_OPTIONS, joinHHMM, minuteOptions, splitHHMM } from './time24.ts';

describe('Ô chọn giờ 24h', () => {
  it('đủ 24 giờ 00..23, không có SA / CH', () => {
    expect(HOUR_OPTIONS).toHaveLength(24);
    expect(HOUR_OPTIONS[0]).toBe('00');
    expect(HOUR_OPTIONS[23]).toBe('23');
  });
  it('tách và ghép HH:MM (giữ đúng dạng gửi lên máy chủ)', () => {
    expect(splitHHMM('18:30')).toEqual({ h: 18, m: 30 });
    expect(splitHHMM('9:05')).toEqual({ h: 9, m: 5 });
    expect(splitHHMM('')).toEqual({ h: 0, m: 0 });
    expect(joinHHMM(7, 5)).toBe('07:05');
  });
  it('phút theo bước, giữ phút đang chọn lệch bước', () => {
    expect(minuteOptions(15)).toEqual(['00', '15', '30', '45']);
    expect(minuteOptions(15, 59)).toEqual(['00', '15', '30', '45', '59']);
    expect(minuteOptions(5)).toHaveLength(12);
  });
});

const BAD = /<(Input|input)\b[^>]*type="(datetime-local|time)"/;

describe('Không dùng ô giờ của trình duyệt (máy tiếng Việt hiện kiểu 12 giờ)', () => {
  it('giao diện không còn ô chọn giờ của trình duyệt', () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const bad: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.tsx') && BAD.test(readFileSync(p, 'utf8'))) bad.push(e.name);
      }
    };
    walk(root);
    expect(bad).toEqual([]);
  });
});
