import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LoadState } from '../components/LoadState';
import { get } from '../lib/api';
import type { Day } from '../types';

const Context = createContext<Day | null>(null);

/** ข้อมูลของวันที่กำลังดู วันที่อยู่ใน URL (?day=) จึงรีเฟรชหรือส่งลิงก์ได้ */
export function DayProvider({ children }: { children: ReactNode }) {
  const [params] = useSearchParams();
  const day = params.get('day');
  const q = useQuery({ queryKey: ['day', day], queryFn: () => get<Day>(`/day${day ? `?day=${encodeURIComponent(day)}` : ''}`), placeholderData: keepPreviousData });
  return q.data ? <Context value={q.data}>{children}</Context> : <LoadState query={q} />;
}
export const useDay = () => useContext(Context)!;
/** เปลี่ยนวันโดยเก็บค่าอื่นใน URL ไว้ null = กลับมาวันนี้ */
export function useSetDay() {
  const [, setParams] = useSearchParams();
  return (day: string | null) => setParams((p) => { if (day) p.set('day', day); else p.delete('day'); return p; });
}
