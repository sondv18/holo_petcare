// SPDX-License-Identifier: GPL-3.0-or-later
// Tra cứu phiếu: tìm theo mã, tên thú, chủ nuôi, số điện thoại; lọc loại, trạng thái, ngày; xuất Excel (BR-42).
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, ReceiptText, Search } from 'lucide-react';
import { ORDER_KIND_LABELS, ORDER_KINDS, STATUS_LABELS, type OrderDto } from '@petcare/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtVnd, todayIso } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { STATUS_COLOR } from '../lib/pet.ts';
import { Badge, Button, Card, Empty, Input, Loading, PageHeader, Select } from '../components/ui.tsx';
import { OrderDetail } from '../components/OrderDetail.tsx';

export default function Orders() {
  const can = useApp((s) => s.can);
  const [f, setF] = useState({ q: '', kind: '', status: '', from: todayIso().slice(0, 8) + '01', to: todayIso() });
  const [dq, setDq] = useState(f);
  useEffect(() => {
    const h = setTimeout(() => setDq(f), 250);
    return () => clearTimeout(h);
  }, [f]);
  const qs = new URLSearchParams(dq).toString();
  const list = useQuery({ queryKey: ['orders', qs], queryFn: () => api.get<OrderDto[]>(`/orders?${qs}`) });
  const [open, setOpen] = useState<string | null>(null);
  const sum = (list.data ?? []).filter((o) => o.status === 'done').reduce((s, o) => s + o.total + o.forfeit - o.adjusted, 0);
  return (
    <div>
      <PageHeader
        title={t('Phiếu')}
        subtitle={t('Tra cứu mọi phiếu grooming, lưu trú và bán hàng.')}
        actions={
          can('report.view') && (
            <Button data-tour="orders-export" variant="outline" onClick={() => void download(`/orders/export?${qs}`, 'phieu.xlsx').catch((e) => toast(errMsg(e), 'error'))}>
              <FileSpreadsheet size={16} /> {t('Xuất Excel')}
            </Button>
          )
        }
      />
      <div data-tour="orders-filter" className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <Input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder={t('Mã phiếu, tên thú, chủ nuôi, điện thoại')} className="pl-9" />
        </div>
        <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className="w-36!">
          <option value="">{t('Mọi loại')}</option>
          {ORDER_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(ORDER_KIND_LABELS[k])}
            </option>
          ))}
        </Select>
        <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className="w-40!">
          <option value="">{t('Mọi trạng thái')}</option>
          <option value="open">{t('Đang mở')}</option>
          <option value="done">{t('Đã chốt')}</option>
          <option value="cancelled">{t('Đã hủy')}</option>
        </Select>
        <Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} className="w-40!" />
        <span className="text-slate-400">→</span>
        <Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className="w-40!" />
      </div>
      <div data-tour="orders-list">
      <Card>
        {!list.data ? (
          <Loading />
        ) : !list.data.length ? (
          <Empty icon={<ReceiptText size={32} />} title={t('Không có phiếu nào')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3">{t('Mã')}</th>
                  <th className="pr-3">{t('Loại')}</th>
                  <th className="pr-3">{t('Ngày')}</th>
                  <th className="pr-3">{t('Thú cưng')}</th>
                  <th className="pr-3">{t('Chủ nuôi')}</th>
                  <th className="pr-3">{t('Trạng thái')}</th>
                  <th className="pr-3 text-right">{t('Tổng')}</th>
                  <th className="pr-3 text-right">{t('Đã thu')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.data.map((o) => (
                  <tr key={o.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(o.id)}>
                    <td className="py-2 pr-3 font-mono text-xs">{o.code}</td>
                    <td className="pr-3">{t(ORDER_KIND_LABELS[o.kind])}</td>
                    <td className="pr-3 text-slate-500">{fmtDate(o.day)}</td>
                    <td className="pr-3 font-medium">{o.petName}</td>
                    <td className="pr-3">
                      {o.customerName} <span className="text-xs text-slate-400">{o.customerPhone}</span>
                    </td>
                    <td className="pr-3">
                      <Badge color={STATUS_COLOR[o.status]}>{t(STATUS_LABELS[o.status])}</Badge>
                    </td>
                    <td className="pr-3 text-right font-semibold">{fmtVnd(o.total)}</td>
                    <td className="pr-3 text-right">{fmtVnd(o.paid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 text-right text-sm text-slate-600">
              {t('{n} phiếu · doanh thu phiếu đã chốt {v}', { n: list.data.length, v: fmtVnd(sum) })}
            </div>
          </div>
        )}
      </Card>
      </div>
      {open && <OrderDetail id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
