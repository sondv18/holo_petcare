// SPDX-License-Identifier: GPL-3.0-or-later
// Test nghiệp vụ theo mã quy tắc BR ở docs/02-dac-ta.md. Không phụ thuộc múi giờ máy: cửa hàng đặt múi giờ
// Asia/Ho_Chi_Minh, đồng hồ cố định.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { quoteService, sizeOf, stayDays, vaccineProblems, type OrderDto, type PetDto } from '@petcare/shared';
import { Client, makeApp, setupOwner, type TestApp } from './helpers.ts';

const H = 3_600_000;
const D = 24 * H;
// 10:00 sáng 16/12/2026 giờ Việt Nam
let clock = Date.parse('2026-12-16T03:00:00Z');
let n = 0;
const key = () => `test-key-${++n}-${Math.random().toString(36).slice(2)}`;

describe('HOLO Petcare: quy tắc nghiệp vụ', () => {
  let t: TestApp;
  let owner: Client;
  let cashier: Client;
  let groomer: Client;
  let groomer2: Client;
  let caretaker: Client;
  let svc: Record<string, string>;
  let staffA: string;
  let staffB: string;
  let kS: string;
  let kL: string;
  let kCat: string;
  let lucky: PetDto; // chó 8 kg, đủ tiêm
  let miu: PetDto; // mèo 4 kg, chưa tiêm
  let food: string;

  const groom = (c: Client, petId: string, at: number, serviceIds: string[], groomerId: string | null = null, extra: object = {}) =>
    c.ok<OrderDto>('POST', '/groom', { clientKey: key(), petId, scheduledAt: at, serviceIds, groomerId, ...extra });

  beforeAll(async () => {
    t = await makeApp(() => clock);
    owner = await setupOwner(t.app);
    await owner.ok('PUT', '/shop', { name: 'Pet Spa 68', timezone: 'Asia/Ho_Chi_Minh' });
    for (const [username, role] of [
      ['letan', 'cashier'],
      ['thoan', 'groomer'],
      ['thobinh', 'groomer'],
      ['chamsoc', 'caretaker'],
    ] as const)
      await owner.ok('POST', '/users', { username, fullName: username, role, password: 'matkhau123' });
    cashier = new Client(t.app);
    await cashier.login('letan', 'matkhau123');
    groomer = new Client(t.app);
    await groomer.login('thoan', 'matkhau123');
    groomer2 = new Client(t.app);
    await groomer2.login('thobinh', 'matkhau123');
    caretaker = new Client(t.app);
    await caretaker.login('chamsoc', 'matkhau123');
    const users = await owner.ok<{ id: string; username: string }[]>('GET', '/users');
    staffA = (await owner.ok('POST', '/staff', { name: 'Thợ An', userId: users.find((u) => u.username === 'thoan')!.id })).id;
    staffB = (await owner.ok('POST', '/staff', { name: 'Thợ Bình', userId: users.find((u) => u.username === 'thobinh')!.id })).id;
    svc = {};
    svc.bath = (
      await owner.ok('POST', '/services', {
        name: 'Tắm sấy',
        kind: 'groom',
        price: 150000,
        minutes: 45,
        commissionKind: 'percent',
        commissionValue: 20,
        prices: [
          { species: 'dog', size: 'S', price: 120000, minutes: 40 },
          { species: 'dog', size: 'M', price: 180000, minutes: 60 },
          { species: 'dog', size: 'L', price: 250000, minutes: 80 },
        ],
      })
    ).id;
    svc.trim = (await owner.ok('POST', '/services', { name: 'Cắt tỉa', kind: 'groom', price: 200000, minutes: 60, commissionKind: 'fixed', commissionValue: 30000 })).id;
    svc.ear = (await owner.ok('POST', '/services', { name: 'Vệ sinh tai', kind: 'addon', price: 50000, minutes: 10, coatSurcharge: false })).id;
    svc.nail = (await owner.ok('POST', '/services', { name: 'Cắt móng', kind: 'addon', price: 40000, minutes: 10, coatSurcharge: false })).id;
    kS = (await owner.ok('POST', '/kennels', { name: 'S1', size: 'S', species: 'any', dailyRate: 120000 })).id;
    kL = (await owner.ok('POST', '/kennels', { name: 'L1', size: 'L', species: 'dog', dailyRate: 200000 })).id;
    kCat = (await owner.ok('POST', '/kennels', { name: 'M1', size: 'M', species: 'cat', dailyRate: 100000 })).id;
    food = (await owner.ok('POST', '/products', { name: 'Hạt Royal 1kg', price: 250000, cost: 180000 })).id;
    await owner.ok('POST', '/stock', { productId: food, kind: 'in', qty: 5 });
    const c1 = await cashier.ok('POST', '/customers', { name: 'Chị Lan', phone: '0901 234 567' });
    lucky = await cashier.ok('POST', '/pets', { customerId: c1.id, name: 'Lucky', species: 'dog', breed: 'Poodle', weightG: 8000 });
    lucky = await cashier.ok('POST', `/pets/${lucky.id}/vaccinations`, { vaccine: 'Dại', givenDay: '2026-06-01', expiresDay: '2027-06-01' });
    lucky = await cashier.ok('POST', `/pets/${lucky.id}/vaccinations`, { vaccine: 'Đa giá', givenDay: '2026-06-01', expiresDay: '2027-06-01' });
    const c2 = await cashier.ok('POST', '/customers', { name: 'Anh Minh', phone: '0912000111' });
    miu = await cashier.ok('POST', '/pets', { customerId: c2.id, name: 'Miu', species: 'cat', weightG: 4000, longCoat: true });
  });
  afterAll(async () => {
    await t.app.close();
  });

  it('BR-01 BR-02: tìm chủ nuôi theo số điện thoại, tên chủ, tên thú; số điện thoại không trùng', async () => {
    expect((await cashier.ok('GET', '/customers?q=234567'))[0].name).toBe('Chị Lan');
    expect((await cashier.ok('GET', '/customers?q=lucky'))[0].name).toBe('Chị Lan');
    expect((await cashier.ok('GET', '/pets?q=0912000'))[0].name).toBe('Miu');
    expect((await cashier.req('POST', '/customers', { name: 'Trùng', phone: '0901234567' })).statusCode).toBe(409);
  });

  it('BR-03 BR-04 BR-05: hạng cân, giá theo loài + hạng cân, phụ thu lông dài', () => {
    expect(sizeOf(5000)).toBe('S');
    expect(sizeOf(5001)).toBe('M');
    expect(sizeOf(40000)).toBe('XXL');
    const sv = { price: 150000, minutes: 45, coatSurcharge: true, prices: [{ species: 'dog' as const, size: 'M' as const, price: 180000, minutes: 60 }] };
    expect(quoteService(sv, 'dog', 'M', false, 20)).toEqual({ price: 180000, minutes: 60 });
    expect(quoteService(sv, 'cat', 'M', false, 20)).toEqual({ price: 150000, minutes: 45 });
    expect(quoteService(sv, 'dog', 'M', true, 20)).toEqual({ price: 216000, minutes: 72 });
    expect(quoteService({ ...sv, coatSurcharge: false }, 'dog', 'M', true, 20).price).toBe(180000);
  });

  it('BR-06: thú dữ dễ cắn luôn bật cảnh báo cắn', async () => {
    const p = await cashier.ok<PetDto>('PUT', `/pets/${miu.id}`, { ...miu, temper: 'aggressive', biteWarning: false });
    expect(p.biteWarning).toBe(true);
    const o = await groom(cashier, miu.id, clock + 30 * D, [svc.bath!]);
    expect(o.biteWarning).toBe(true);
    await cashier.ok('POST', `/orders/${o.id}/cancel`, { reason: 'thử' });
  });

  it('BR-07: ngày hết hạn tiêm phải sau ngày tiêm', async () => {
    expect((await cashier.req('POST', `/pets/${miu.id}/vaccinations`, { vaccine: 'Dại', givenDay: '2026-06-01', expiresDay: '2026-05-01' })).statusCode).toBe(422);
  });

  it('BR-08 BR-09: thời lượng theo dịch vụ + hạng cân; một thợ không nhận hai lịch trùng giờ', async () => {
    const at = clock + 2 * D;
    const a = await groom(cashier, lucky.id, at, [svc.bath!, svc.ear!], staffA);
    expect(a.groom!.minutes).toBe(70); // tắm M 60 + tai 10
    expect(a.total).toBe(230000);
    const r = await cashier.req('POST', '/groom', { clientKey: key(), petId: miu.id, scheduledAt: at + 30 * 60_000, serviceIds: [svc.nail], groomerId: staffA });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('GROOMER_BUSY');
    // hết giờ của lịch trước thì nhận được
    const b = await groom(cashier, miu.id, at + 70 * 60_000, [svc.nail!], staffA);
    expect(b.status).toBe('booked');
    // thợ khác cùng giờ thì được
    await groom(cashier, miu.id, at, [svc.nail!], staffB);
  });

  it('BR-10 BR-11 BR-12 BR-15: nhận thú cân lại, công đoạn tuần tự, phải có thợ, thợ chỉ làm phiếu mình, giao khi chờ giao', async () => {
    let o = await groom(cashier, lucky.id, clock, [svc.bath!]);
    expect(o.total).toBe(180000);
    // chưa nhận thì không làm
    expect((await groomer.req('POST', `/groom/${o.id}/advance`, { from: 'booked' })).statusCode).toBe(409);
    o = await cashier.ok('POST', `/groom/${o.id}/checkin`, { weightG: 12000, intakeNote: 'Lông rối phần tai' });
    expect(o.groom!.size).toBe('L');
    expect(o.total).toBe(250000); // giá L
    expect((await cashier.ok<PetDto>('GET', `/pets/${lucky.id}`)).weightG).toBe(12000);
    // chưa phân thợ
    expect((await groomer.req('POST', `/groom/${o.id}/advance`, { from: 'checked_in' })).statusCode).toBe(422);
    o = await cashier.ok('PUT', `/groom/${o.id}`, { scheduledAt: clock, groomerId: staffA, serviceIds: [svc.bath], note: '' });
    // thợ khác không chuyển được phiếu của thợ An
    expect((await groomer2.req('POST', `/groom/${o.id}/advance`, { from: 'checked_in' })).statusCode).toBe(403);
    for (const s of ['checked_in', 'bathing', 'drying', 'trimming', 'checking']) o = await groomer.ok('POST', `/groom/${o.id}/advance`, { from: s });
    expect(o.status).toBe('ready');
    // bấm lại bước cũ (máy khác) không nhảy tiếp
    expect((await groomer.req('POST', `/groom/${o.id}/advance`, { from: 'checking' })).statusCode).toBe(409);
    // thợ không có quyền thu tiền
    expect((await groomer.req('POST', `/groom/${o.id}/deliver`, { clientKey: key() })).statusCode).toBe(403);
    o = await cashier.ok('POST', `/groom/${o.id}/deliver`, { clientKey: key(), method: 'cash' });
    expect(o.status).toBe('done');
    expect(o.paid).toBe(250000);
    expect(o.lines[0]!.commission).toBe(50000);
    await cashier.ok('PUT', `/pets/${lucky.id}`, { ...lucky, weightG: 8000 });
  });

  it('BR-13 BR-14: phát sinh sau khi nhận chờ chủ đồng ý; sự cố phải báo chủ trước khi giao', async () => {
    let o = await groom(cashier, lucky.id, clock + H, [svc.bath!], staffA, { walkIn: true });
    expect(o.status).toBe('checked_in');
    o = await groomer.ok('POST', `/orders/${o.id}/lines`, { clientKey: key(), kind: 'service', refId: svc.trim, qty: 1 });
    const extra = o.lines.find((l) => l.refId === svc.trim)!;
    expect(extra.approval).toBe('pending');
    expect(o.total).toBe(180000); // chưa tính phát sinh
    o = await groomer.ok('POST', `/orders/${o.id}/incidents`, { clientKey: key(), note: 'Xước nhẹ ở chân khi cắt móng' });
    for (const s of ['checked_in', 'bathing', 'drying', 'trimming', 'checking']) o = await groomer.ok('POST', `/groom/${o.id}/advance`, { from: s });
    let r = await cashier.req('POST', `/groom/${o.id}/deliver`, { clientKey: key() });
    expect(r.json().code).toBe('PENDING_EXTRA');
    o = await cashier.ok('POST', `/orders/${o.id}/lines/${extra.id}/approve`, { approve: true, note: 'Chị Lan đồng ý qua điện thoại' });
    expect(o.total).toBe(380000);
    r = await cashier.req('POST', `/groom/${o.id}/deliver`, { clientKey: key() });
    expect(r.json().code).toBe('INCIDENT_OPEN');
    o = await cashier.ok('POST', `/orders/${o.id}/incidents/${o.incidents[0]!.id}/ack`, { note: 'Đã gọi báo chị Lan, chị đồng ý' });
    o = await cashier.ok('POST', `/groom/${o.id}/deliver`, { clientKey: key() });
    expect(o.status).toBe('done');
  });

  it('BR-20 BR-21 BR-26: chuồng không trùng ngày, đúng loài, vừa cỡ; một thú không ở hai chuồng', async () => {
    const big = await cashier.ok<PetDto>('POST', '/pets', { customerId: lucky.customerId, name: 'Bull', species: 'dog', weightG: 25000 });
    expect((await cashier.req('POST', '/stays', { clientKey: key(), petId: big.id, kennelId: kL, startDay: '2026-12-20', endDay: '2026-12-22' })).statusCode).toBe(422); // XL không vừa L
    expect((await cashier.req('POST', '/stays', { clientKey: key(), petId: lucky.id, kennelId: kCat, startDay: '2026-12-20', endDay: '2026-12-22' })).statusCode).toBe(422); // chuồng mèo
    const a = await cashier.ok<OrderDto>('POST', '/stays', { clientKey: key(), petId: lucky.id, kennelId: kL, startDay: '2026-12-20', endDay: '2026-12-23' });
    expect(a.total).toBe(600000);
    const other = await cashier.ok<PetDto>('POST', '/pets', { customerId: lucky.customerId, name: 'Kem', species: 'dog', weightG: 3000 });
    let r = await cashier.req('POST', '/stays', { clientKey: key(), petId: other.id, kennelId: kL, startDay: '2026-12-22', endDay: '2026-12-24' });
    expect(r.json().code).toBe('KENNEL_BOOKED');
    // ngày trả của phiếu trước = ngày nhận của phiếu sau thì được
    await cashier.ok('POST', '/stays', { clientKey: key(), petId: other.id, kennelId: kL, startDay: '2026-12-23', endDay: '2026-12-24' });
    r = await cashier.req('POST', '/stays', { clientKey: key(), petId: lucky.id, kennelId: kS, startDay: '2026-12-21', endDay: '2026-12-22' });
    expect(r.json().code).toBe('PET_BOOKED');
    const free = await cashier.ok<string[]>('GET', `/stays/free-kennels?petId=${other.id}&start=2026-12-20&end=2026-12-21`);
    expect(free).toEqual([kS]);
    await cashier.ok('POST', `/orders/${a.id}/cancel`, { reason: 'thử' });
  });

  it('BR-23 BR-24 BR-25 BR-27 BR-28: chặn nhận nếu thiếu tiêm; tính theo ngày thực ở; nhật ký, thuốc theo chỉ dẫn', async () => {
    expect(vaccineProblems([{ vaccine: 'dai', expiresDay: '2027-01-01' }], ['Dại', 'Đa giá'], '2026-12-20')).toEqual([{ vaccine: 'Đa giá', kind: 'missing', expiresDay: null }]);
    expect(stayDays('2026-12-16', '2026-12-16')).toBe(1);
    // Mèo Miu chưa tiêm: đặt được nhưng không nhận được
    const m = await cashier.ok<OrderDto>('POST', '/stays', { clientKey: key(), petId: miu.id, kennelId: kCat, startDay: '2026-12-16', endDay: '2026-12-18' });
    const r = await cashier.req('POST', `/stays/${m.id}/checkin`);
    expect(r.json().code).toBe('VACCINE');
    // Tiêm còn hạn nhưng hết trước ngày trả cũng chặn
    await cashier.ok('POST', `/pets/${miu.id}/vaccinations`, { vaccine: 'Dại', givenDay: '2025-12-01', expiresDay: '2026-12-31' });
    await cashier.ok('POST', `/pets/${miu.id}/vaccinations`, { vaccine: 'Đa giá', givenDay: '2025-12-17', expiresDay: '2026-12-17' });
    expect((await cashier.req('POST', `/stays/${m.id}/checkin`)).json().code).toBe('VACCINE');
    await cashier.ok('POST', `/pets/${miu.id}/vaccinations`, { vaccine: 'Đa giá', givenDay: '2026-12-15', expiresDay: '2027-12-15' });
    // nhật ký chưa ghi được khi chưa nhận
    expect((await caretaker.req('POST', `/stays/${m.id}/logs`, { clientKey: key(), kind: 'meal', note: 'ăn' })).statusCode).toBe(409);
    let o = await cashier.ok<OrderDto>('POST', `/stays/${m.id}/checkin`);
    expect(o.status).toBe('checked_in');
    // thuốc: nhân viên chăm sóc không tự thêm thuốc; chỉ ghi đã cho uống thuốc trong chỉ dẫn
    expect((await caretaker.req('POST', `/stays/${m.id}/meds`, { name: 'Kháng sinh', dose: '1/2 viên', schedule: '8h', source: 'Đơn BS Hòa' })).statusCode).toBe(403);
    const meds = await cashier.ok('POST', `/stays/${m.id}/meds`, { name: 'Kháng sinh', dose: '1/2 viên', schedule: '8h, 20h', source: 'Đơn thú y BS Hòa 14/12' });
    expect((await caretaker.req('POST', `/stays/${m.id}/logs`, { clientKey: key(), kind: 'med', medId: null })).statusCode).toBe(422);
    const k1 = key();
    await caretaker.ok('POST', `/stays/${m.id}/logs`, { clientKey: k1, kind: 'med', medId: meds[0].id });
    await caretaker.ok('POST', `/stays/${m.id}/logs`, { clientKey: k1, kind: 'med', medId: meds[0].id }); // gửi lại: không ghi đôi (BR-41)
    await caretaker.ok('POST', `/stays/${m.id}/logs`, { clientKey: key(), kind: 'meal', note: 'Ăn hết pate' });
    const logs = await caretaker.ok('GET', `/stays/${m.id}/logs`);
    expect(logs).toHaveLength(2);
    expect((await caretaker.ok('GET', `/stays/${m.id}/report`)).text).toContain('Ăn hết pate');
    // trả sớm sau 1 đêm: tính 1 ngày thay vì 2
    clock += D;
    o = await cashier.ok('POST', `/stays/${m.id}/checkout`, { clientKey: key(), method: 'transfer' });
    expect(o.status).toBe('done');
    expect(o.lines.find((l) => l.kind === 'boarding')!.qty).toBe(1);
    expect(o.total).toBe(100000);
    clock -= D;
  });

  it('BR-22: đổi chuồng cần lý do và chuồng mới phải trống', async () => {
    const kS2 = (await owner.ok('POST', '/kennels', { name: 'L2', size: 'L', species: 'any', dailyRate: 200000 })).id;
    const o = await cashier.ok<OrderDto>('POST', '/stays', { clientKey: key(), petId: lucky.id, kennelId: kL, startDay: '2026-12-16', endDay: '2026-12-18' });
    expect((await cashier.req('POST', `/stays/${o.id}/kennel`, { kennelId: kS2, reason: '' })).statusCode).toBe(422);
    const x = await cashier.ok<OrderDto>('POST', `/stays/${o.id}/kennel`, { kennelId: kS2, reason: 'Chuồng L1 hỏng khóa' });
    expect(x.stay!.kennelName).toBe('L2');
    await cashier.ok('POST', `/orders/${o.id}/cancel`, { reason: 'thử' });
  });

  it('BR-30 BR-31 BR-32 BR-34: giảm giá cần quyền và lý do; cọc; chốt hoàn phần dư; hủy giữ hoặc hoàn cọc', async () => {
    let o = await cashier.ok<OrderDto>('POST', '/stays', { clientKey: key(), petId: lucky.id, kennelId: kL, startDay: '2026-12-25', endDay: '2026-12-27' });
    expect((await cashier.req('POST', `/orders/${o.id}/discount`, { discount: 10000, reason: 'khách quen' })).statusCode).toBe(403);
    expect((await owner.req('POST', `/orders/${o.id}/discount`, { discount: 10000, reason: '' })).statusCode).toBe(422);
    o = await owner.ok('POST', `/orders/${o.id}/discount`, { discount: 50000, reason: 'Khách quen' });
    expect(o.total).toBe(350000);
    o = await cashier.ok('POST', `/orders/${o.id}/pay`, { clientKey: key(), kind: 'deposit', amount: 100000 });
    expect(o.paid).toBe(100000);
    expect((await cashier.req('POST', `/orders/${o.id}/pay`, { clientKey: key(), kind: 'refund', amount: 200000 })).statusCode).toBe(422);
    // hủy giữ cọc: cần quyền hủy? phiếu còn đặt thì lễ tân hủy được
    o = await cashier.ok('POST', `/orders/${o.id}/cancel`, { reason: 'Khách đổi kế hoạch', refund: false });
    expect(o.status).toBe('cancelled');
    expect(o.forfeit).toBe(100000);
    // hủy hoàn cọc
    let p = await cashier.ok<OrderDto>('POST', '/stays', { clientKey: key(), petId: lucky.id, kennelId: kL, startDay: '2026-12-25', endDay: '2026-12-27' });
    p = await cashier.ok('POST', `/orders/${p.id}/pay`, { clientKey: key(), kind: 'deposit', amount: 150000 });
    p = await cashier.ok('POST', `/orders/${p.id}/cancel`, { reason: 'Khách bận', refund: true });
    expect(p.paid).toBe(0);
    expect(p.forfeit).toBe(0);
    // chốt có cọc lớn hơn tổng: hoàn phần dư
    let g = await groom(cashier, miu.id, clock + 3 * H, [svc.nail!], staffB, { walkIn: true });
    g = await cashier.ok('POST', `/orders/${g.id}/pay`, { clientKey: key(), kind: 'deposit', amount: 100000 });
    for (const s of ['checked_in', 'bathing', 'drying', 'trimming', 'checking']) g = await groomer2.ok('POST', `/groom/${g.id}/advance`, { from: s });
    g = await cashier.ok('POST', `/groom/${g.id}/deliver`, { clientKey: key() });
    expect(g.paid).toBe(40000);
    expect(g.payments.at(-1)!.kind).toBe('refund');
  });

  it('BR-35 BR-36: phiếu đã chốt không sửa; điều chỉnh bằng chứng từ trả lại liên kết phiếu gốc', async () => {
    const done = (await owner.ok<OrderDto[]>('GET', '/orders?kind=groom&status=done'))[0]!;
    expect((await owner.req('POST', `/orders/${done.id}/discount`, { discount: 1000, reason: 'x' })).json().code).toBe('CLOSED');
    expect((await owner.req('POST', `/orders/${done.id}/cancel`, { reason: 'x' })).json().code).toBe('CLOSED');
    expect((await cashier.req('POST', `/orders/${done.id}/adjust`, { clientKey: key(), amount: 10000, reason: 'x' })).statusCode).toBe(403);
    expect((await owner.req('POST', `/orders/${done.id}/adjust`, { clientKey: key(), amount: done.total + 1, reason: 'x' })).statusCode).toBe(422);
    const k = key();
    let a = await owner.ok<OrderDto>('POST', `/orders/${done.id}/adjust`, { clientKey: k, amount: 20000, reason: 'Cắt móng chưa kỹ, trả lại' });
    a = await owner.ok<OrderDto>('POST', `/orders/${done.id}/adjust`, { clientKey: k, amount: 20000, reason: 'Cắt móng chưa kỹ, trả lại' });
    expect(a.adjustments).toHaveLength(1);
    expect(a.adjusted).toBe(20000);
    expect(a.status).toBe('done');
  });

  it('BR-40 BR-41: bán hàng trừ kho, không bán quá tồn; gửi lại cùng mã không tạo phiếu thứ hai', async () => {
    const k = key();
    const body = { clientKey: k, lines: [{ productId: food, qty: 2 }], payments: [{ method: 'cash', amount: 500000 }] };
    const a = await cashier.ok<OrderDto>('POST', '/retail', body);
    const b = await cashier.ok<OrderDto>('POST', '/retail', body);
    expect(b.id).toBe(a.id);
    expect((await cashier.ok<{ id: string; stock: number }[]>('GET', '/products')).find((p) => p.id === food)!.stock).toBe(3);
    const r = await cashier.req('POST', '/retail', { clientKey: key(), lines: [{ productId: food, qty: 4 }], payments: [{ method: 'cash', amount: 1000000 }] });
    expect(r.json().code).toBe('OUT_OF_STOCK');
    expect((await cashier.req('POST', '/retail', { clientKey: key(), lines: [{ productId: food, qty: 1 }], payments: [{ method: 'cash', amount: 1 }] })).statusCode).toBe(422);
    // hàng bán kèm trên phiếu grooming trừ kho khi giao
    let g = await groom(cashier, lucky.id, clock + 4 * H, [svc.nail!], staffA);
    g = await cashier.ok('POST', `/orders/${g.id}/lines`, { clientKey: key(), kind: 'product', refId: food, qty: 1 });
    expect(g.lines.find((l) => l.kind === 'product')!.approval).toBe('none');
    await cashier.ok('POST', `/groom/${g.id}/checkin`, {});
    for (const s of ['checked_in', 'bathing', 'drying', 'trimming', 'checking']) g = await groomer.ok('POST', `/groom/${g.id}/advance`, { from: s });
    await cashier.ok('POST', `/groom/${g.id}/deliver`, { clientKey: key() });
    expect((await cashier.ok<{ id: string; stock: number }[]>('GET', '/products')).find((p) => p.id === food)!.stock).toBe(2);
    // kiểm kho cần lý do, không âm
    expect((await owner.req('POST', '/stock', { productId: food, kind: 'adjust', qty: -1 })).statusCode).toBe(422);
    expect((await owner.req('POST', '/stock', { productId: food, kind: 'adjust', qty: -5, note: 'kiểm' })).json().code).toBe('OUT_OF_STOCK');
  });

  it('BR-42 BR-43 BR-44: tìm kiếm, lọc, xuất Excel; phân quyền; nhật ký thao tác có người, lý do', async () => {
    const list = await cashier.ok<OrderDto[]>('GET', '/orders?q=lucky&kind=groom');
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((o) => o.petName === 'Lucky' && o.kind === 'groom')).toBe(true);
    expect((await cashier.ok<OrderDto[]>('GET', '/orders?q=0912000111')).every((o) => o.customerPhone === '0912000111')).toBe(true);
    expect((await cashier.req('GET', '/orders/export')).statusCode).toBe(403);
    const x = await owner.req('GET', '/orders/export?kind=stay');
    expect(x.statusCode).toBe(200);
    expect(x.headers['content-type']).toContain('spreadsheetml');
    expect((await caretaker.req('POST', '/groom', { clientKey: key(), petId: lucky.id, scheduledAt: clock, serviceIds: [svc.bath] })).statusCode).toBe(403);
    expect((await groomer.req('GET', '/reports?from=2026-12-01&to=2026-12-31')).statusCode).toBe(403);
    expect((await cashier.req('POST', '/kennels', { name: 'X', size: 'S', dailyRate: 1 })).statusCode).toBe(403);
    const audit = t.ctx.db.all<{ action: string; meta_json: string; user_id: string }>("SELECT action, meta_json, user_id FROM audit_log WHERE action IN ('order.cancel','order.discount','order.adjust')");
    expect(audit.some((a) => a.action === 'order.adjust' && a.meta_json.includes('Cắt móng chưa kỹ'))).toBe(true);
    expect(audit.every((a) => a.user_id)).toBe(true);
  });

  it('BR-45: nhắc lịch: grooming sắp tới, nhận chuồng hôm nay, tiêm phòng sắp hết hạn', async () => {
    await cashier.ok('POST', '/stays', { clientKey: key(), petId: lucky.id, kennelId: kS, startDay: '2026-12-16', endDay: '2026-12-17' }).catch(() => undefined);
    const today = await cashier.ok('GET', '/today');
    const kinds = new Set(today.reminders.map((r: { kind: string }) => r.kind));
    expect(kinds.has('groom_soon')).toBe(true);
    expect(kinds.has('vaccine')).toBe(true); // Dại của Miu hết hạn 31/12
  });

  it('BR-50 BR-52 BR-53: hoa hồng khóa trên phiếu đã chốt; bảng tiền công; chốt kỳ thì không điều chỉnh', async () => {
    const p = await owner.ok('GET', '/payroll?from=2026-12-01&to=2026-12-31');
    const an = p.rows.find((r: { staffId: string }) => r.staffId === staffA);
    expect(an.jobs).toBe(3);
    // 250k×20% + 180k×20% + 30k (cắt tỉa cố định) + 40k×0 (cắt móng không hoa hồng)
    expect(an.commission).toBe(50000 + 36000 + 30000);
    const g = await groomer.ok('GET', '/payroll?from=2026-12-01&to=2026-12-31');
    expect(g.rows).toHaveLength(1);
    await owner.ok('POST', '/payroll/periods', { from: '2026-12-01', to: '2026-12-15' });
    expect((await owner.req('POST', '/payroll/items', { staffId: staffA, day: '2026-12-10', kind: 'bonus', amount: 1000 })).json().code).toBe('PERIOD_CLOSED');
  });

  it('BR-55 BR-56 BR-60 BR-61: sổ quỹ theo ngày thu, kiểm két, doanh thu theo ngày chốt, công suất chuồng', async () => {
    const book = await owner.ok('GET', '/cash?day=2026-12-16');
    expect(book.orderCash).toBeGreaterThan(0);
    const c = await owner.ok('POST', '/cash/count', { day: '2026-12-16', counted: book.expected - 5000, note: 'thiếu 5k' });
    expect(c.count.diff).toBe(-5000);
    const r = await owner.ok('GET', '/reports?from=2026-12-01&to=2026-12-31');
    expect(r.forfeit).toBe(100000);
    expect(r.adjusted).toBe(20000);
    expect(r.revenue).toBe(r.byKind.groom.revenue + r.byKind.stay.revenue + r.byKind.retail.revenue + r.forfeit - r.adjusted);
    expect(r.kennel.usedNights).toBeGreaterThanOrEqual(1);
    expect(r.kennel.capacityNights).toBe(4 * 31);
    const x = await owner.req('GET', '/reports/export?from=2026-12-01&to=2026-12-31');
    expect(x.statusCode).toBe(200);
  });
});
