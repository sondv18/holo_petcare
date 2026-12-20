// SPDX-License-Identifier: GPL-3.0-or-later
// Tiện ích giao diện thú cưng: truy vấn dùng chung, màu trạng thái, nén ảnh, định dạng cân nặng, giờ.
import { useQuery } from '@tanstack/react-query';
import type { KennelDto, OrderDto, OrderStatus, PetDto, Policy, ProductDto, ServiceDto, StaffDto } from '@petcare/shared';
import { api } from './api.ts';
import { loc } from './format.ts';

export const useServices = () => useQuery({ queryKey: ['services'], queryFn: () => api.get<ServiceDto[]>('/services') });
export const useStaff = () => useQuery({ queryKey: ['staff'], queryFn: () => api.get<StaffDto[]>('/staff') });
export const useKennels = () => useQuery({ queryKey: ['kennels'], queryFn: () => api.get<KennelDto[]>('/kennels') });
export const useProducts = () => useQuery({ queryKey: ['products'], queryFn: () => api.get<ProductDto[]>('/products') });
export const usePolicy = () => useQuery({ queryKey: ['policy'], queryFn: () => api.get<Policy>('/policy') });
export const usePet = (id: string | null | undefined) => useQuery({ queryKey: ['pet', id], queryFn: () => api.get<PetDto>(`/pets/${id}`), enabled: !!id });
export const useOrder = (id: string | null | undefined) =>
  useQuery({ queryKey: ['order', id], queryFn: () => api.get<OrderDto>(`/orders/${id}`), enabled: !!id, refetchInterval: 30_000 });

export const STATUS_COLOR: Record<OrderStatus, string> = {
  booked: 'slate',
  checked_in: 'sky',
  bathing: 'blue',
  drying: 'teal',
  trimming: 'violet',
  checking: 'amber',
  ready: 'emerald',
  done: 'brand',
  cancelled: 'red',
  no_show: 'red',
};

export const kg = (g: number) => `${(g / 1000).toLocaleString(loc(), { maximumFractionDigits: 1 })} kg`;
export const hhmm = (ms: number | null | undefined) => (ms ? new Date(ms).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', hour12: false }) : '');

/** Giờ địa phương của trình duyệt, dạng YYYY-MM-DDTHH:MM (giá trị của DateTimeInput). */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromLocalInput = (v: string) => new Date(v).getTime();

/** Nén ảnh chụp ở trình duyệt: cạnh dài tối đa 1280px, JPEG; ảnh dưới ~780 KB. */
export async function compressImage(file: File, maxSide = 1280, quality = 0.72): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error('Không đọc được ảnh'));
      i.src = url;
    });
    const k = Math.min(1, maxSide / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    let q = quality;
    let out = c.toDataURL('image/jpeg', q);
    while (out.length > 780_000 && q > 0.3) {
      q -= 0.1;
      out = c.toDataURL('image/jpeg', q);
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const photoUrl = (id: string) => `/api/v1/photos/${id}`;
