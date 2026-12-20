// SPDX-License-Identifier: GPL-3.0-or-later
// Số phiên bản ghi tay trong launcher, bộ cài, hướng dẫn VPS không được vượt phiên bản trong package.json
// (khuôn gốc để lại 0.2.1 khi HOLO Petcare mới 0.1.x).
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const read = (p: string) => fs.readFileSync(new URL(p, root), 'utf8');
const pkg = JSON.parse(read('package.json')).version as string;
const num = (v: string) => v.split('.').map(Number);
const notAfter = (v: string, max: string) => {
  const a = num(v);
  const b = num(max);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d < 0;
  }
  return true;
};

describe('Số phiên bản ghi tay', () => {
  it('không có số phiên bản lớn hơn package.json trong launcher, bộ cài, hướng dẫn cài', () => {
    const files = ['launcher/app.manifest', 'installer/PetcareHoloAI.nsi', 'deploy/.env.example', 'docs/04-cai-dat-vps.md'];
    const bad: string[] = [];
    for (const f of files)
      for (const m of read(f).matchAll(/(?<![\d.])(\d+\.\d+\.\d+(?:\.\d+)?)(?![\d.])/g)) {
        if (!notAfter(m[1]!.split('.').slice(0, 3).join('.'), pkg)) bad.push(`${f}: ${m[1]}`);
      }
    expect(bad).toEqual([]);
  });
  it('hướng dẫn cài, bộ cài, launcher không còn tên ngành của khuôn gốc (quán, cắt tóc)', () => {
    const files = ['docs/04-cai-dat-vps.md', 'docs/README.md', 'deploy/.env.example', 'installer/PetcareHoloAI.nsi', 'launcher/PetcareHoloAI.cs', 'package.json'];
    const bad = files.flatMap((f) => [...read(f).matchAll(/của quán|chủ quán|cắt tóc/gi)].map((m) => `${f}: ${m[0]}`));
    expect(bad).toEqual([]);
  });
});
