// SPDX-License-Identifier: GPL-3.0-or-later
// Tạo dữ liệu mẫu cho máy thử (KHÔNG dùng cho cửa hàng thật): tài khoản, nhân viên, bảng giá theo loài và hạng cân,
// chuồng, hàng bán, chủ nuôi và thú cưng (có thú chưa tiêm, thú dữ), lịch grooming ở đủ công đoạn, thú đang lưu trú
// có nhật ký và thuốc, một đơn bán lẻ. Máy chủ phải đang chạy và chưa thiết lập lần đầu.
//   node scripts/demo.mjs http://127.0.0.1:48210 [file-ghi-tai-khoan]
// Mật khẩu sinh ngẫu nhiên, chỉ ghi vào file (mặc định .devdata/test-credentials.txt), không in ra màn hình;
// PC_DEMO_OWNER_PASSWORD đặt sẵn mật khẩu chủ cửa hàng khi thử trên trình duyệt.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';

const [base = 'http://127.0.0.1:48210', outFile = '.devdata/test-credentials.txt'] = process.argv.slice(2);
const pw = () => randomBytes(9).toString('base64url');
const key = () => randomUUID();

class Client {
  cookie = '';
  csrf = '';
  async login(username, password) {
    const r = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password }) });
    if (!r.ok) throw new Error(`login ${username}: ${r.status} ${await r.text()}`);
    this.cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
    this.csrf = (await r.json()).csrfToken;
    return this;
  }
  async ok(method, url, body) {
    const r = await fetch(`${base}/api/v1${url}`, {
      method,
      headers: { cookie: this.cookie, 'x-csrf-token': this.csrf, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${await r.text()}`);
    return r.json();
  }
}

const st = await (await fetch(`${base}/api/v1/setup/status`)).json();
if (st.setup) {
  console.error('Máy chủ đã thiết lập rồi; dữ liệu mẫu chỉ chạy trên thư mục dữ liệu trống.');
  process.exit(1);
}
const acc = { owner: process.env.PC_DEMO_OWNER_PASSWORD || pw(), quanly: pw(), letan: pw(), tho_an: pw(), tho_binh: pw(), chamsoc: pw() };
const r = await fetch(`${base}/api/v1/setup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fullName: 'Chủ cửa hàng', username: 'owner', password: acc.owner }) });
if (!r.ok) throw new Error(`setup ${r.status} ${await r.text()}`);
fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
fs.writeFileSync(outFile, `Tài khoản dữ liệu mẫu HOLO Petcare (${base}) - chỉ dùng thử\n` + Object.entries(acc).map(([u, p]) => `${u}\t${p}`).join('\n') + '\n');

const TZ = 'Asia/Ho_Chi_Minh';
const owner = await new Client().login('owner', acc.owner);
await owner.ok('PUT', '/shop', {
  name: 'Pet Spa & Hotel 68',
  address: '68 Nguyễn Văn Linh, Q.7, TP.HCM',
  phone: '0909 686 868',
  timezone: TZ,
  paperWidth: '80',
  autoPrint: false,
  receiptFooter: 'Cảm ơn quý khách, hẹn gặp lại!',
});

// Ngày và giờ theo múi giờ cửa hàng (không theo múi giờ máy chạy script)
const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const addDays = (d, n) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const at = (h, m = 0) => Date.parse(`${today}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+07:00`);

const users = {};
for (const [u, fullName, role] of [
  ['quanly', 'Trần Quản Lý', 'manager'],
  ['letan', 'Lê Lễ Tân', 'cashier'],
  ['tho_an', 'Nguyễn Văn An', 'groomer'],
  ['tho_binh', 'Phạm Thị Bình', 'groomer'],
  ['chamsoc', 'Võ Chăm Sóc', 'caretaker'],
])
  users[u] = (await owner.ok('POST', '/users', { username: u, fullName, role, password: acc[u] })).id;
const staff = {};
staff.an = (await owner.ok('POST', '/staff', { name: 'An', phone: '0901 111 222', userId: users.tho_an, isGroomer: true })).id;
staff.binh = (await owner.ok('POST', '/staff', { name: 'Bình', phone: '0901 333 444', userId: users.tho_binh, isGroomer: true })).id;
await owner.ok('POST', '/staff', { name: 'Lễ Tân', userId: users.letan, isGroomer: false });
await owner.ok('POST', '/staff', { name: 'Chăm Sóc', userId: users.chamsoc, isGroomer: false });

const grid = (base, mins, step = 1.35) =>
  ['dog', 'cat'].flatMap((species) =>
    ['S', 'M', 'L', 'XL', 'XXL']
      .filter((s) => species === 'dog' || s === 'S' || s === 'M')
      .map((size, i) => ({ species, size, price: Math.round((base * step ** i) / 10000) * 10000, minutes: Math.round(mins * (1 + 0.3 * i)) })),
  );
const svc = {};
for (const [k, name, kind, price, minutes, extra] of [
  ['bath', 'Tắm sấy', 'groom', 150000, 45, { prices: grid(120000, 40), commissionKind: 'percent', commissionValue: 20 }],
  ['trim', 'Cắt tỉa tạo kiểu', 'groom', 250000, 60, { prices: grid(200000, 50), commissionKind: 'percent', commissionValue: 25 }],
  ['combo', 'Combo tắm + cắt tỉa', 'groom', 350000, 90, { prices: grid(300000, 80), commissionKind: 'percent', commissionValue: 25 }],
  ['ear', 'Vệ sinh tai', 'addon', 50000, 10, { coatSurcharge: false }],
  ['nail', 'Cắt móng', 'addon', 40000, 10, { coatSurcharge: false }],
  ['tick', 'Tắm trị ve', 'addon', 120000, 20, {}],
])
  svc[k] = (await owner.ok('POST', '/services', { name, kind, price, minutes, ...extra })).id;

const ken = {};
for (const [k, name, size, species, dailyRate] of [
  ['s1', 'S1', 'S', 'any', 120000],
  ['s2', 'S2', 'S', 'any', 120000],
  ['m1', 'M1', 'M', 'dog', 160000],
  ['m2', 'M2', 'M', 'dog', 160000],
  ['l1', 'L1', 'L', 'dog', 220000],
  ['xl1', 'XL1', 'XL', 'dog', 280000],
  ['c1', 'Mèo 1', 'M', 'cat', 110000],
  ['c2', 'Mèo 2', 'M', 'cat', 110000],
])
  ken[k] = (await owner.ok('POST', '/kennels', { name, size, species, dailyRate })).id;

const prod = {};
for (const [k, name, group, unit, price, cost, qty] of [
  ['royal', 'Hạt Royal Canin Mini Adult 2kg', 'Thức ăn', 'túi', 420000, 330000, 12],
  ['pate', 'Pate Whiskas cá ngừ 85g', 'Thức ăn', 'gói', 18000, 12000, 60],
  ['sand', 'Cát vệ sinh mèo 10L', 'Vệ sinh', 'bao', 150000, 105000, 8],
  ['collar', 'Vòng cổ phản quang size M', 'Phụ kiện', 'cái', 85000, 45000, 15],
  ['shampoo', 'Sữa tắm SOS 530ml', 'Chăm sóc', 'chai', 135000, 90000, 3],
  ['toy', 'Đồ chơi gặm xương cao su', 'Phụ kiện', 'cái', 55000, 25000, 0],
]) {
  prod[k] = (await owner.ok('POST', '/products', { name, group, unit, price, cost })).id;
  if (qty) await owner.ok('POST', '/stock', { productId: prod[k], kind: 'in', qty, note: 'Nhập đầu kỳ' });
}

const desk = await new Client().login('letan', acc.letan);
const vacc = async (petId, list) => {
  for (const [vaccine, given, expires] of list) await desk.ok('POST', `/pets/${petId}/vaccinations`, { vaccine, givenDay: given, expiresDay: expires });
};
const ok = [
  ['Dại', addDays(today, -120), addDays(today, 245)],
  ['Đa giá', addDays(today, -120), addDays(today, 245)],
];
const pets = {};
const owners = [
  ['Chị Lan', '0901 234 567', [['lucky', 'Lucky', 'dog', 'Poodle', 8200, { color: 'Nâu đỏ' }, ok]]],
  ['Anh Minh', '0912 000 111', [['miu', 'Miu', 'cat', 'Mèo Anh lông dài', 4100, { longCoat: true, temper: 'shy' }, []]]],
  ['Chị Hoa', '0933 456 789', [
    ['milo', 'Milo', 'dog', 'Corgi', 12500, { allergies: 'Dị ứng sữa tắm có mùi hương' }, ok],
    ['bong', 'Bông', 'dog', 'Phốc sóc', 3200, { longCoat: true }, [['Dại', addDays(today, -400), addDays(today, 12)], ['Đa giá', addDays(today, -400), addDays(today, 20)]]],
  ]],
  ['Anh Tuấn', '0988 777 666', [['rex', 'Rex', 'dog', 'Becgie', 32000, { temper: 'aggressive', healthNote: 'Từng bị viêm tai' }, ok]]],
  ['Chị Thảo', '0977 111 222', [['mochi', 'Mochi', 'cat', 'Mèo ta', 3800, { neutered: true }, [['Dại', addDays(today, -90), addDays(today, 275)], ['Đa giá', addDays(today, -90), addDays(today, 275)]]]]],
  ['Anh Phúc', '0966 555 444', [['kem', 'Kem', 'dog', 'Golden', 28000, { longCoat: true, careNote: 'Ăn 2 bữa, hạt riêng do chủ gửi' }, ok]]],
];
for (const [name, phone, list] of owners) {
  const c = await desk.ok('POST', '/customers', { name, phone });
  for (const [k, pn, species, breed, weightG, extra, vs] of list) {
    pets[k] = (await desk.ok('POST', '/pets', { customerId: c.id, name: pn, species, breed, weightG, ...extra })).id;
    await vacc(pets[k], vs);
  }
}

// Grooming hôm nay ở đủ công đoạn
const book = (petId, h, m, serviceIds, groomerId, extra = {}) => desk.ok('POST', '/groom', { clientKey: key(), petId, scheduledAt: at(h, m), serviceIds, groomerId, ...extra });
const advance = async (o, n) => {
  let cur = await owner.ok('GET', `/orders/${o.id}`);
  for (let i = 0; i < n; i++) cur = await owner.ok('POST', `/groom/${o.id}/advance`, { from: cur.status });
  return cur;
};
const g1 = await book(pets.lucky, 8, 30, [svc.combo, svc.nail], staff.an);
await desk.ok('POST', `/groom/${g1.id}/checkin`, { weightG: 8400, intakeNote: 'Lông hơi rối ở tai' });
await desk.ok('POST', `/orders/${g1.id}/pay`, { clientKey: key(), kind: 'deposit', method: 'cash', amount: 100000 });
await advance(g1, 5);
await desk.ok('POST', `/groom/${g1.id}/deliver`, { clientKey: key(), method: 'transfer' });

const g2 = await book(pets.milo, 9, 0, [svc.bath, svc.ear], staff.binh);
await desk.ok('POST', `/groom/${g2.id}/checkin`, { weightG: 12800, intakeNote: '' });
await advance(g2, 2);
await desk.ok('POST', `/orders/${g2.id}/lines`, { clientKey: key(), kind: 'service', refId: svc.tick });

const g3 = await book(pets.rex, 10, 0, [svc.bath], staff.an);
await desk.ok('POST', `/groom/${g3.id}/checkin`, { weightG: 0, intakeNote: 'Đeo rọ mõm, chủ ở lại hỗ trợ' });
await desk.ok('POST', `/orders/${g3.id}/incidents`, { clientKey: key(), note: 'Trầy nhẹ ở chân trước khi cắt móng' });

await book(pets.miu, 14, 0, [svc.bath], staff.binh);
await book(pets.bong, 15, 30, [svc.trim], null);
await book(pets.kem, 16, 30, [svc.combo], staff.an);

// Lưu trú: hai thú đang ở, một đặt trước
const s1 = await desk.ok('POST', '/stays', { clientKey: key(), petId: pets.kem, kennelId: ken.xl1, startDay: today, endDay: addDays(today, 3), feeding: 'Sáng 7h, chiều 17h, hạt chủ gửi' });
await desk.ok('POST', `/orders/${s1.id}/pay`, { clientKey: key(), kind: 'deposit', method: 'transfer', amount: 300000 });
await desk.ok('POST', `/stays/${s1.id}/checkin`);
const med = await desk.ok('POST', `/stays/${s1.id}/meds`, { name: 'Thuốc nhỏ tai Otomax', dose: '3 giọt mỗi bên', schedule: '8h, 20h', source: 'Đơn thú y Phòng khám ABC' });
const care = await new Client().login('chamsoc', acc.chamsoc);
await care.ok('POST', `/stays/${s1.id}/logs`, { clientKey: key(), kind: 'meal', note: 'Ăn hết khẩu phần' });
await care.ok('POST', `/stays/${s1.id}/logs`, { clientKey: key(), kind: 'med', medId: (Array.isArray(med) ? med[0] : med).id ?? null, note: 'Đã nhỏ tai buổi sáng' });
await care.ok('POST', `/stays/${s1.id}/logs`, { clientKey: key(), kind: 'walk', note: 'Dắt đi dạo 15 phút' });

const s2 = await desk.ok('POST', '/stays', { clientKey: key(), petId: pets.mochi, kennelId: ken.c1, startDay: today, endDay: addDays(today, 2), feeding: 'Pate buổi tối' });
await desk.ok('POST', `/stays/${s2.id}/checkin`);
await care.ok('POST', `/stays/${s2.id}/logs`, { clientKey: key(), kind: 'potty', note: 'Đi vệ sinh bình thường' });

await desk.ok('POST', '/stays', { clientKey: key(), petId: pets.lucky, kennelId: ken.m1, startDay: addDays(today, 2), endDay: addDays(today, 5), feeding: '' });

// Bán lẻ
const c = (await desk.ok('GET', '/customers?q=0901234567'))[0];
await desk.ok('POST', '/retail', { clientKey: key(), customerId: c?.id ?? null, lines: [{ productId: prod.royal, qty: 1 }, { productId: prod.pate, qty: 4 }], payments: [{ method: 'cash', amount: 420000 + 4 * 18000 }] });

console.log(`Đã tạo dữ liệu mẫu. Tài khoản và mật khẩu ghi trong ${outFile}`);
