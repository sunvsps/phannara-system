import { useQuery } from '@tanstack/react-query';
import { useDebounced } from '../hooks/useDebounced';
import { get, query } from '../lib/api';
import type { Customer, CustomerList } from '../types';
import { CourseTag, Icon } from './ui';

/** ลูกค้าเดิมที่ชื่อหรือเบอร์ใกล้เคียงกับที่กำลังพิมพ์ */
export function CustomerSuggest({ text, onPick, limit = 4 }: { text: string; onPick: (c: Customer) => void; limit?: number }) {
  const q = useDebounced(text.trim());
  const { data } = useQuery({ queryKey: ['suggest', q], queryFn: () => get<CustomerList>(`/customers?${query({ q })}`), enabled: q.length >= 2, refetchInterval: false });
  if (q !== text.trim() || q.length < 2) return null;
  return <div className="flex flex-col gap-1">{data?.customers.slice(0, limit).map((c) => <button key={c.id} type="button" onClick={() => onPick(c)} className="opt text-left !min-h-[44px]"><Icon name="person" className="text-secondary" /><span className="min-w-0 flex-1 truncate">{c.name} <span className="mut">{[c.phone, c.tier].filter(Boolean).join(' • ')}</span></span><CourseTag courses={c.courses} /></button>)}</div>;
}
