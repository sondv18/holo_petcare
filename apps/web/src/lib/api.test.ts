// SPDX-License-Identifier: GPL-3.0-or-later
// download()/api đã tự thêm tiền tố /api/v1: đường dẫn truyền vào không được lặp lại tiền tố
// (nút Xuất Excel ở màn Phiếu từng gọi /api/v1/api/v1/orders/export nên không tải được).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = (d: string): string[] =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /\.tsx?$/.test(e.name) && !e.name.endsWith('.test.ts') ? [path.join(d, e.name)] : []));

describe('Gọi API từ giao diện', () => {
  it('download() và api.* không truyền đường dẫn có sẵn /api/v1', () => {
    const bad: string[] = [];
    for (const f of files(src)) {
      const s = fs.readFileSync(f, 'utf8');
      for (const m of s.matchAll(/\b(?:download|api\.(?:get|post|put|del|delete|patch))\(\s*[`'"]\/api\/v1/g)) bad.push(`${path.relative(src, f)}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });
});
