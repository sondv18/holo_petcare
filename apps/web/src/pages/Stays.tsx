// SPDX-License-Identifier: GPL-3.0-or-later
// Lưu trú: sơ đồ chuồng theo ngày (đang ở, đặt trước, trống), danh sách đang lưu trú / sắp đến, đặt chuồng.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BedDouble, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, STATUS_LABELS, type KennelBoardDto, type OrderDto } from '@petcare/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtVnd, todayIso } from '../lib/format.ts';
import { useApp } from '../lib/store.ts';
import { STATUS_COLOR } from '../lib/pet.ts';
import { Badge, Button, Card, Input, Loading, PageHeader, cx } from '../components/ui.tsx';
import { OrderDetail } from '../components/OrderDetail.tsx';
import { StayDialog } from '../components/StayDialog.tsx';

export default function Stays() {
  const can = useApp((s) => s.can);
  const [day, setDay] = useState(todayIso());
  const board = useQuery({ queryKey: ['kennel-board', day], queryFn: () => api.get<KennelBoardDto>(`/kennel-board?day=${day}`), refetchInterval: 30_000 });
  const list = useQuery({ queryKey: ['stays'], queryFn: () => api.get<OrderDto[]>('/stays'), refetchInterval: 30_000 });
  const [open, setOpen] = useState<string | null>(null);
  const [book, setBook] = useState<{ kennelId?: string } | null>(null);
  const b = board.data;
  return (
    <div>
      <PageHeader
        title={t('Lưu trú')}
        subtitle={b ? t('Đang dùng {u}/{n} chuồng ngày {d}', { u: b.occupancy.used, n: b.occupancy.total, d: fmtDate(day) }) : undefined}
        actions={
          can('stay.manage') && (
            <Button data-tour="stays-book" onClick={() => setBook({})}>
              <BedDouble size={16} /> {t('Đặt chuồng')}
            </Button>
          )
        }
      />
      <div className="mb-3 flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => setDay(addDays(day, -1))} aria-label={t('Hôm trước')}>
          <ChevronLeft size={16} />
        </Button>
        <Input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="w-44!" />
        <Button variant="ghost" size="sm" onClick={() => setDay(addDays(day, 1))} aria-label={t('Hôm sau')}>
          <ChevronRight size={16} />
        </Button>
        {day !== todayIso() && (
          <Button variant="ghost" size="sm" onClick={() => setDay(todayIso())}>
            {t('Hôm nay')}
          </Button>
        )}
      </div>
      {!b ? (
        <Loading />
      ) : (
        <div data-tour="stays-board" className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
          {b.kennels
            .filter((k) => k.active)
            .map((k) => {
              const c = k.current;
              return (
                <button
                  key={k.id}
                  onClick={() => (c ? setOpen(c.orderId) : can('stay.manage') && setBook({ kennelId: k.id }))}
                  className={cx(
                    'min-h-28 rounded-xl border p-3 text-left',
                    !c && 'border-dashed border-slate-300 bg-white hover:border-brand-400',
                    c?.status === 'checked_in' && (c.overdue ? 'border-red-400 bg-red-50' : 'border-emerald-300 bg-emerald-50'),
                    c?.status === 'booked' && 'border-sky-300 bg-sky-50',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{k.name}</span>
                    <Badge color="slate">{k.size}</Badge>
                  </div>
                  {c ? (
                    <div className="mt-1 text-sm">
                      <div className="flex items-center gap-1 font-medium">
                        {c.biteWarning && <AlertTriangle size={14} className="text-red-600" />}
                        {c.petName}
                      </div>
                      <div className="text-xs text-slate-600">
                        {fmtDate(c.startDay)} → {fmtDate(c.endDay)}
                      </div>
                      <div className="text-xs">{c.overdue ? <span className="text-red-700">{t('Quá ngày trả')}</span> : t(STATUS_LABELS[c.status])}</div>
                    </div>
                  ) : (
                    <div className="mt-1 text-xs text-slate-400">
                      {t('Trống')} · {fmtVnd(k.dailyRate)}/{t('ngày')}
                    </div>
                  )}
                  {k.upcoming.length > 0 && (
                    <div className="mt-1 truncate text-[11px] text-slate-500">
                      {t('Sắp tới')}: {k.upcoming.map((u) => `${u.petName} ${fmtDate(u.startDay)}`).join(', ')}
                    </div>
                  )}
                </button>
              );
            })}
        </div>
      )}
      <div data-tour="stays-list">
      <Card title={t('Đang lưu trú và đặt trước')} className="mt-4">
        {!list.data ? (
          <Loading />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3">{t('Mã phiếu')}</th>
                  <th className="pr-3">{t('Thú cưng')}</th>
                  <th className="pr-3">{t('Chủ nuôi')}</th>
                  <th className="pr-3">{t('Chuồng')}</th>
                  <th className="pr-3">{t('Ngày ở')}</th>
                  <th className="pr-3">{t('Trạng thái')}</th>
                  <th className="pr-3 text-right">{t('Còn phải thu')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.data.map((o) => (
                  <tr key={o.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(o.id)}>
                    <td className="py-2 pr-3 font-mono text-xs">{o.code}</td>
                    <td className="pr-3 font-medium">
                      {o.biteWarning && <AlertTriangle size={12} className="mr-1 inline text-red-600" />}
                      {o.petName}
                    </td>
                    <td className="pr-3">
                      {o.customerName} <span className="text-xs text-slate-500">{o.customerPhone}</span>
                    </td>
                    <td className="pr-3">{o.stay?.kennelName}</td>
                    <td className="pr-3">
                      {fmtDate(o.stay?.startDay)} → {fmtDate(o.stay?.endDay)}
                    </td>
                    <td className="pr-3">
                      <Badge color={STATUS_COLOR[o.status]}>{t(STATUS_LABELS[o.status])}</Badge>
                    </td>
                    <td className="pr-3 text-right">{fmtVnd(o.due)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      </div>
      {open && <OrderDetail id={open} onClose={() => setOpen(null)} />}
      {book && <StayDialog kennelId={book.kennelId} start={day >= todayIso() ? day : undefined} onClose={() => setBook(null)} onSaved={(o) => setOpen(o.id)} />}
    </div>
  );
}
