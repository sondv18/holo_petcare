// SPDX-License-Identifier: GPL-3.0-or-later
// Hàng bán lẻ và kho: thêm/sửa hàng, nhập kho, kiểm kho (chênh lệch có ghi chú), lịch sử xuất nhập.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Plus } from 'lucide-react';
import type { ProductDto } from '@petcare/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDateTime, fmtVnd } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { useProducts } from '../lib/pet.ts';
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select, Toggle } from '../components/ui.tsx';

const STOCK_KIND: Record<string, string> = { in: 'Nhập kho', adjust: 'Kiểm kho', sale: 'Bán', return: 'Trả lại' };

export default function Products() {
  const can = useApp((s) => s.can);
  const products = useProducts();
  const [edit, setEdit] = useState<ProductDto | 'new' | null>(null);
  const [stock, setStock] = useState<ProductDto | null>(null);
  return (
    <div>
      <PageHeader
        title={t('Hàng và kho')}
        subtitle={t('Không bán quá số tồn. Kiểm kho ghi chênh lệch kèm lý do.')}
        actions={
          can('product.manage') && (
            <Button data-tour="products-add" onClick={() => setEdit('new')}>
              <Plus size={16} /> {t('Thêm hàng')}
            </Button>
          )
        }
      />
      <div data-tour="products-list">
      <Card>
        {!products.data ? (
          <Loading />
        ) : !products.data.length ? (
          <Empty icon={<Package size={32} />} title={t('Chưa có hàng')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3">{t('Tên hàng')}</th>
                  <th className="pr-3">{t('Mã')}</th>
                  <th className="pr-3">{t('Nhóm')}</th>
                  <th className="pr-3 text-right">{t('Giá bán')}</th>
                  <th className="pr-3 text-right">{t('Giá vốn')}</th>
                  <th className="pr-3 text-right">{t('Tồn')}</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.data.map((p) => (
                  <tr key={p.id} className={p.active ? '' : 'opacity-50'}>
                    <td className="py-2 pr-3 font-medium">{p.name}</td>
                    <td className="pr-3 font-mono text-xs">{p.sku}</td>
                    <td className="pr-3">{p.group}</td>
                    <td className="pr-3 text-right">{fmtVnd(p.price)}</td>
                    <td className="pr-3 text-right text-slate-500">{fmtVnd(p.cost)}</td>
                    <td className="pr-3 text-right">
                      {p.stock <= 0 ? <Badge color="red">{p.stock}</Badge> : p.stock <= 5 ? <Badge color="amber">{p.stock}</Badge> : p.stock} {p.unit}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {can('product.manage') && (
                        <>
                          <Button size="xs" variant="ghost" onClick={() => setStock(p)}>
                            {t('Kho')}
                          </Button>
                          <Button size="xs" variant="ghost" onClick={() => setEdit(p)}>
                            {t('Sửa')}
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      </div>
      {edit && <ProductDialog p={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {stock && <StockDialog p={stock} onClose={() => setStock(null)} />}
    </div>
  );
}

function ProductDialog({ p, onClose }: { p: ProductDto | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ name: p?.name ?? '', sku: p?.sku ?? '', group: p?.group ?? '', unit: p?.unit ?? t('cái'), price: String(p?.price ?? ''), cost: String(p?.cost ?? ''), active: p?.active ?? true });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const body = { ...f, price: Number(f.price) || 0, cost: Number(f.cost) || 0 };
      if (p) await api.put(`/products/${p.id}`, body);
      else await api.post('/products', body);
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast(t('Đã lưu'));
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const num = (v: string) => v.replace(/\D/g, '');
  return (
    <Modal
      open
      onClose={onClose}
      title={p ? p.name : t('Thêm hàng')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Hủy')}
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Tên hàng')} className="sm:col-span-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={t('Mã')}>
          <Input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} />
        </Field>
        <Field label={t('Nhóm')}>
          <Input value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} placeholder={t('Thức ăn, phụ kiện…')} />
        </Field>
        <Field label={t('Giá bán')}>
          <Input value={f.price} inputMode="numeric" onChange={(e) => setF({ ...f, price: num(e.target.value) })} />
        </Field>
        <Field label={t('Giá vốn')}>
          <Input value={f.cost} inputMode="numeric" onChange={(e) => setF({ ...f, cost: num(e.target.value) })} />
        </Field>
        <Field label={t('Đơn vị')}>
          <Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} />
        </Field>
        <div className="flex items-end pb-2">
          <Toggle checked={f.active} onChange={(x) => setF({ ...f, active: x })} label={t('Đang bán')} />
        </div>
      </div>
    </Modal>
  );
}

function StockDialog({ p, onClose }: { p: ProductDto; onClose: () => void }) {
  const qc = useQueryClient();
  const moves = useQuery({
    queryKey: ['products', 'moves', p.id],
    queryFn: () => api.get<{ kind: string; qty: number; note: string; at: number; by: string | null; orderCode: string | null }[]>(`/products/${p.id}/moves`),
  });
  const [f, setF] = useState({ kind: 'in' as 'in' | 'adjust', qty: '', note: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api.post('/stock', { productId: p.id, kind: f.kind, qty: Number(f.qty) || 0, note: f.note });
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast(t('Đã lưu'));
      setF({ ...f, qty: '', note: '' });
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const cur = qc.getQueryData<ProductDto[]>(['products'])?.find((x) => x.id === p.id)?.stock ?? p.stock;
  return (
    <Modal open onClose={onClose} wide title={`${p.name} · ${t('Tồn {n} {u}', { n: cur, u: p.unit })}`}>
      <div className="grid gap-2 sm:grid-cols-[10rem_8rem_minmax(0,1fr)_auto] sm:items-end">
        <Field label={t('Loại')}>
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as 'in' | 'adjust' })}>
            <option value="in">{t('Nhập kho')}</option>
            <option value="adjust">{t('Kiểm kho')}</option>
          </Select>
        </Field>
        <Field label={f.kind === 'in' ? t('Số lượng') : t('Chênh lệch (±)')}>
          <Input value={f.qty} inputMode="numeric" onChange={(e) => setF({ ...f, qty: e.target.value.replace(/[^\d-]/g, '') })} />
        </Field>
        <Field label={t('Ghi chú')}>
          <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
        <Button loading={busy} onClick={() => void save()}>
          {t('Lưu')}
        </Button>
      </div>
      <table className="mt-4 w-full text-sm">
        <tbody className="divide-y divide-slate-100">
          {(moves.data ?? []).map((m, i) => (
            <tr key={i}>
              <td className="py-1 pr-2 text-xs text-slate-500">{fmtDateTime(m.at)}</td>
              <td className="pr-2">{t(STOCK_KIND[m.kind] ?? m.kind)}</td>
              <td className={`pr-2 text-right font-medium ${m.qty < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{m.qty > 0 ? `+${m.qty}` : m.qty}</td>
              <td className="pr-2">{m.orderCode ?? m.note}</td>
              <td className="text-xs text-slate-500">{m.by}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
