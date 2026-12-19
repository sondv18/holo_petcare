// SPDX-License-Identifier: GPL-3.0-or-later
// Bán lẻ thức ăn, phụ kiện: chọn hàng, giảm giá (cần quyền + lý do), thu tiền, trừ kho (BR-40, BR-41).
import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Minus, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react';
import { PAY_METHOD_LABELS, PAY_METHODS, type CustomerDto, type OrderDto, type PayMethod } from '@petcare/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtVnd } from '../lib/format.ts';
import { newKey } from '../lib/live.ts';
import { printOrder } from '../lib/print.ts';
import { toast, useApp } from '../lib/store.ts';
import { useProducts } from '../lib/pet.ts';
import { Badge, Button, Card, Empty, Field, Input, Loading, PageHeader, Select } from '../components/ui.tsx';

export default function Sales() {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const products = useProducts();
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<{ productId: string; qty: number }[]>([]);
  const [phone, setPhone] = useState('');
  const [customer, setCustomer] = useState<CustomerDto | null>(null);
  const [discount, setDiscount] = useState('');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<PayMethod>('cash');
  const [busy, setBusy] = useState(false);
  const key = useRef(newKey());
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (products.data ?? []).filter((p) => p.active && (!s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || p.group.toLowerCase().includes(s)));
  }, [products.data, q]);
  const byId = new Map((products.data ?? []).map((p) => [p.id, p]));
  const subtotal = cart.reduce((s, l) => s + (byId.get(l.productId)?.price ?? 0) * l.qty, 0);
  const disc = Math.min(subtotal, Number(discount) || 0);
  const total = subtotal - disc;
  const add = (id: string, d: number) =>
    setCart((c) => {
      const cur = c.find((l) => l.productId === id);
      if (!cur) return d > 0 ? [...c, { productId: id, qty: d }] : c;
      return c.map((l) => (l.productId === id ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0);
    });
  const findCustomer = async () => {
    if (!phone.trim()) return setCustomer(null);
    const r = await api.get<CustomerDto[]>(`/customers?q=${encodeURIComponent(phone.trim())}`);
    setCustomer(r[0] ?? null);
    if (!r[0]) toast(t('Không tìm thấy khách'), 'error');
  };
  const pay = async () => {
    setBusy(true);
    try {
      const o = await api.post<OrderDto>('/retail', {
        clientKey: key.current,
        customerId: customer?.id ?? null,
        lines: cart,
        discount: disc,
        discountReason: reason,
        payments: [{ method, amount: total }],
      });
      toast(t('Đã bán {code}', { code: o.code }));
      key.current = newKey();
      setCart([]);
      setDiscount('');
      setReason('');
      setCustomer(null);
      setPhone('');
      void qc.invalidateQueries({ queryKey: ['products'] });
      void printOrder(o.id);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <PageHeader title={t('Bán hàng')} subtitle={t('Thức ăn, phụ kiện, sản phẩm chăm sóc. Bán xong tự trừ kho.')} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div data-tour="sales-products">
        <Card>
          <div className="relative mb-3">
            <Search size={16} className="absolute left-3 top-3 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Tìm tên hàng, mã, nhóm')} className="pl-9" />
          </div>
          {!products.data ? (
            <Loading />
          ) : !list.length ? (
            <Empty icon={<ShoppingBag size={32} />} title={t('Chưa có hàng')} />
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {list.map((p) => (
                <button
                  key={p.id}
                  disabled={p.stock <= 0}
                  onClick={() => add(p.id, 1)}
                  className="rounded-lg border border-slate-200 p-3 text-left hover:border-brand-400 disabled:opacity-50"
                >
                  <div className="line-clamp-2 text-sm font-medium">{p.name}</div>
                  <div className="mt-1 text-sm font-semibold text-brand-700">{fmtVnd(p.price)}</div>
                  <div className="text-xs text-slate-500">{p.stock > 0 ? t('Tồn {n} {u}', { n: p.stock, u: p.unit }) : t('Hết hàng')}</div>
                </button>
              ))}
            </div>
          )}
        </Card>
        </div>
        <div data-tour="sales-cart">
        <Card title={t('Đơn bán')}>
          {!cart.length ? (
            <div className="py-6 text-center text-sm text-slate-400">{t('Chọn hàng bên trái')}</div>
          ) : (
            <div className="space-y-2">
              {cart.map((l) => {
                const p = byId.get(l.productId);
                if (!p) return null;
                return (
                  <div key={l.productId} className="flex items-center gap-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{p.name}</div>
                      <div className="text-xs text-slate-500">{fmtVnd(p.price)}</div>
                    </div>
                    <Button size="xs" variant="ghost" onClick={() => add(p.id, -1)} aria-label={t('Bớt')}>
                      <Minus size={12} />
                    </Button>
                    <span className="w-6 text-center">{l.qty}</span>
                    <Button size="xs" variant="ghost" onClick={() => add(p.id, 1)} disabled={l.qty >= p.stock} aria-label={t('Thêm')}>
                      <Plus size={12} />
                    </Button>
                    <span className="w-24 text-right font-medium">{fmtVnd(p.price * l.qty)}</span>
                    <Button size="xs" variant="ghost" onClick={() => add(p.id, -l.qty)} aria-label={t('Xóa')}>
                      <Trash2 size={12} />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
            <Field label={t('Khách (không bắt buộc)')}>
              <div className="flex gap-2">
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => void findCustomer()} placeholder={t('Số điện thoại')} inputMode="tel" />
                {customer && <Badge color="green">{customer.name || customer.phone}</Badge>}
              </div>
            </Field>
            {can('order.price') && (
              <div className="grid grid-cols-2 gap-2">
                <Field label={t('Giảm giá')}>
                  <Input value={discount} inputMode="numeric" onChange={(e) => setDiscount(e.target.value.replace(/\D/g, ''))} />
                </Field>
                <Field label={t('Lý do giảm')}>
                  <Input value={reason} onChange={(e) => setReason(e.target.value)} />
                </Field>
              </div>
            )}
            <Field label={t('Hình thức thu')}>
              <Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
                {PAY_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(PAY_METHOD_LABELS[m])}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-center justify-between text-lg font-semibold">
              <span>{t('Tổng')}</span>
              <span>{fmtVnd(total)}</span>
            </div>
            <Button className="w-full" disabled={!cart.length} loading={busy} onClick={() => void pay()}>
              {t('Thu tiền và in')}
            </Button>
          </div>
        </Card>
        </div>
      </div>
    </div>
  );
}
