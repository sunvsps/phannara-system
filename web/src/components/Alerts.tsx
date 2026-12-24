import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNotice } from '../context/NoticeContext';
import { dueJobs, dueTexts, remoteText } from '../lib/alerts';
import { get } from '../lib/api';
import type { AlertRow, Day } from '../types';

/** เตือนเองโดยไม่ต้องกดอะไร ทำงานทุกหน้า: ถึงเวลาของลูกค้า และคนอื่นลงคิวหรือแก้คิว */
export function Alerts() {
  const { notify, clear } = useNotice();
  // วันนี้เสมอ ถึงหน้าจอจะเปิดดูวันอื่นอยู่
  const today = useQuery({ queryKey: ['day', null], queryFn: () => get<Day>('/day') }).data;
  const last = useRef<string | null>(null);
  const news = useQuery({ queryKey: ['alerts'], queryFn: () => get<{ last: string; rows: AlertRow[] }>(`/alerts${last.current == null ? '' : `?after=${last.current}`}`), gcTime: 0, retry: false }).data;

  // เรื่องที่ค้างอยู่ก่อนเปิดหน้าจอเห็นได้ในหน้าคิวแล้ว เตือนเฉพาะที่เพิ่งถึงเวลา
  const seen = useRef<Set<string> | null>(null), shown = useRef<string[]>([]);
  useEffect(() => {
    if (!today) return;
    const due = dueJobs(today), old = seen.current;
    seen.current = new Set([...(old ?? []), ...due.map((x) => x.key)]);
    // จัดการครบแล้ว (เช่น เก็บเงินแล้ว) เอาคำเตือนออกให้
    if (shown.current.length && !due.some((x) => shown.current.includes(x.key))) { shown.current = []; clear('due'); }
    const fresh = old ? due.filter((x) => !old.has(x.key)) : [];
    shown.current.push(...fresh.map((x) => x.key));
    for (const text of dueTexts(fresh)) notify(text, 'due');
  }, [today, notify, clear]);

  const day = today?.today;
  useEffect(() => {
    if (!news || !day) return;
    const from = last.current;
    last.current = from != null && from > news.last ? from : news.last; // id เรียงตามเวลา
    const text = from != null && remoteText(news.rows.filter((r) => r.id > from), day);
    if (text) notify(text, 'info');
  }, [news, day, notify]);
  return null;
}
