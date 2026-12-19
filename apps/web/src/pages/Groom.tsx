// SPDX-License-Identifier: GPL-3.0-or-later
// Lịch grooming theo ngày: cột theo công đoạn (đã đặt → đã nhận → tắm → sấy → cắt tỉa → kiểm tra → chờ giao → xong).
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarPlus, ChevronLeft, ChevronRight, DoorOpen } from 'lucide-react';
import { addDays, GROOM_FLOW, STATUS_LABELS, type OrderDto, type OrderStatus } from '@petcare/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtVnd, todayIso } from '../lib/format.ts';
import { useApp } from '../lib/store.ts';
import { hhmm, STATUS_COLOR } from '../lib/pet.ts';
import { Badge, Button, Input, Loading, PageHeader, cx } from '../components/ui.tsx';
import { OrderDetail } from '../components/OrderDetail.tsx';
import { GroomDialog } from '../components/GroomDialog.tsx';

export default function Groom() {
  const can = useApp((s) => s.can);
  const [day, setDay] = useState(todayIso());
  const q = useQuery({ queryKey: ['groom', day], queryFn: () => api.get<OrderDto[]>(`/groom?day=${day}`), refetchInterval: 30_000 });
  const [open, setOpen] = useState<string | null>(null);
  const [book, setBook] = useState<'book' | 'walkin' | null>(null);
  const cols: OrderStatus[] = [...GROOM_FLOW];
  const list = q.data ?? [];
  const cancelled = list.filter((o) => o.status === 'cancelled' || o.status === 'no_show');
  return (
    <div>
      <PageHeader
        title={t('Grooming')}
        subtitle={t('Tắm, sấy, cắt tỉa, vệ sinh tai, cắt móng. Bấm một phiếu để chuyển công đoạn, ghi phát sinh, sự cố, thu tiền.')}
        actions={
          can('groom.book') && (
            <>
              <Button data-tour="groom-walkin" variant="outline" onClick={() => setBook('walkin')}>
                <DoorOpen size={16} /> {t('Khách vào thẳng')}
              </Button>
              <Button data-tour="groom-book" onClick={() => setBook('book')}>
                <CalendarPlus size={16} /> {t('Đặt lịch')}
              </Button>
            </>
          )
        }
      />
      <div data-tour="groom-day" className="mb-3 flex items-center gap-2">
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
        <span className="text-sm text-slate-500">{fmtDate(day)}</span>
      </div>
      {!q.data ? (
        <Loading />
      ) : (
        <div data-tour="groom-board" className="grid gap-3 pb-2 md:grid-cols-4 min-[1800px]:grid-cols-8">
          {cols.map((c) => {
            const items = list.filter((o) => o.status === c);
            return (
              <div key={c} className="min-w-0 rounded-xl bg-slate-100 p-2">
                <div className="mb-2 flex items-center justify-between px-1 text-sm font-semibold">
                  <span>{t(STATUS_LABELS[c])}</span>
                  <Badge color={STATUS_COLOR[c]}>{items.length}</Badge>
                </div>
                <div className="space-y-2">
                  {items.map((o) => (
                    <GroomCard key={o.id} o={o} onClick={() => setOpen(o.id)} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {cancelled.length > 0 && (
        <div className="mt-3 text-sm text-slate-500">
          {t('Đã hủy, không đến')}:{' '}
          {cancelled.map((o) => (
            <button key={o.id} className="mr-2 underline" onClick={() => setOpen(o.id)}>
              {o.code} {o.petName}
            </button>
          ))}
        </div>
      )}
      {open && <OrderDetail id={open} onClose={() => setOpen(null)} />}
      {book && <GroomDialog walkIn={book === 'walkin'} onClose={() => setBook(null)} onSaved={(o) => setOpen(o.id)} />}
    </div>
  );
}

function GroomCard({ o, onClick }: { o: OrderDto; onClick: () => void }) {
  const pending = o.lines.some((l) => l.approval === 'pending');
  const incident = o.incidents.some((x) => !x.ackAt);
  return (
    <button onClick={onClick} className={cx('w-full rounded-lg border bg-white p-2 text-left text-sm shadow-sm hover:border-brand-400', o.biteWarning ? 'border-red-400' : 'border-slate-200')}>
      <div className="flex items-center justify-between">
        <span className="font-semibold">{o.petName}</span>
        <span className="text-xs text-slate-500">{hhmm(o.groom?.scheduledAt)}</span>
      </div>
      <div className="truncate text-xs text-slate-500">{o.lines.filter((l) => l.kind === 'service').map((l) => l.name).join(', ')}</div>
      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
        {o.groom?.groomerName ? <span className="text-slate-600">{o.groom.groomerName}</span> : <Badge color="amber">{t('Chưa phân thợ')}</Badge>}
        <span className="text-slate-400">· {o.groom?.size}</span>
        {o.biteWarning && (
          <Badge color="red">
            <AlertTriangle size={11} />
          </Badge>
        )}
        {pending && <Badge color="amber">{t('Chờ chủ')}</Badge>}
        {incident && <Badge color="red">{t('Sự cố')}</Badge>}
      </div>
      <div className="mt-1 text-right text-xs font-medium">{fmtVnd(o.total)}</div>
    </button>
  );
}
