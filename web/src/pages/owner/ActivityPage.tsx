import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { LoadState } from '../../components/LoadState';
import { Button, Empty, Heading, Icon, Select, type Option } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { describe, iconOf, isSensitive } from '../../features/activity/describe';
import { get, query } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { Audit, AuditRow } from '../../types';

const PAGE = 100;
const KINDS = [['', 'ทั้งหมด'], ['money', 'เรื่องเงิน'], ['queue', 'คิว'], ['admin', 'ข้อมูลร้าน'], ['auth', 'เข้าออกระบบ']];
const thaiDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
const thaiTime = (iso: string) => new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });

export default function ActivityPage() {
  const [params, setParams] = useSearchParams();
  // ใช้ชื่อ date เพราะ day เป็นวันที่ของทั้งแอป
  const filter = { kind: params.get('kind') ?? '', user: params.get('user') ?? '', day: params.get('date') ?? '' };
  const set = (key: string, value: string) => setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; });
  const q = useInfiniteQuery({
    queryKey: ['audit', filter], initialPageParam: '', queryFn: ({ pageParam }) => get<Audit>(`/audit?${query({ ...filter, before: pageParam || null })}`),
    getNextPageParam: (last) => (last.rows.length === PAGE ? last.rows.at(-1)!.id : undefined), placeholderData: keepPreviousData, refetchInterval: (s) => ((s.state.data?.pages.length ?? 0) > 1 ? false : 15_000),
  });
  if (!q.data) return <LoadState query={q} />;
  const rows = q.data.pages.flatMap((p) => p.rows);
  return (
    <>
      <Heading icon="history" title="ประวัติการทำงาน" sub="ทุกการลงคิว เก็บเงิน แก้ยอด และปิดยอด พร้อมชื่อคนทำและเวลา ลบหรือแก้ไม่ได้" />
      <div className="gold p-3 flex flex-wrap items-center gap-2"><div className="flex flex-wrap gap-1.5">{KINDS.map(([k, n]) => <Button key={k} small active={filter.kind === k} onClick={() => set('kind', k)}>{n}</Button>)}</div>
        <div className="flex gap-2 max-sm:w-full sm:ml-auto"><Select aria-label="คนทำ" className="!w-auto min-w-0 flex-1" value={filter.user} onChange={(e) => set('user', e.target.value)} options={[['', 'ทุกคน'], ...q.data.pages[0].users.map((u): Option => [u.id, u.name])]} /><input type="date" aria-label="วันที่ในประวัติ" className="!w-[172px] max-sm:!w-[150px] shrink-0" value={filter.day} onChange={(e) => set('date', e.target.value)} /></div></div>
      <section className="card overflow-hidden">{rows.length ? rows.map((r, i) => {
        const day = thaiDay(r.at);
        return <div key={r.id}>{(i === 0 || day !== thaiDay(rows[i - 1].at)) && <h3 className="px-4 py-2 bg-surface-container text-label-lg text-primary border-y border-outline-variant">{formatDate(day)}</h3>}<ActivityRow row={r} /></div>;
      }) : <Empty>ไม่มีรายการ</Empty>}</section>
      {q.hasNextPage && <div className="text-center"><Button icon="expand_more" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>ดูเก่ากว่านี้</Button></div>}
    </>
  );
}

function ActivityRow({ row: r }: { row: AuditRow }) {
  const [title, detail] = describe(r, useDay());
  const warn = isSensitive(r.action);
  return (
    <div className={`px-4 py-3 grid grid-cols-[auto_1fr_auto] gap-3 items-start border-b border-outline-variant ${warn ? 'bg-[#FBE9E7]/60' : ''}`}><span className={`w-9 h-9 rounded-full inline-flex items-center justify-center ${warn ? 'bg-error text-white' : 'bg-secondary-container text-secondary'}`}><Icon name={iconOf(r.action)} /></span>
      <div className="min-w-0"><div className="text-body-lg break-words">{title}</div>{detail && <div className="mut">{detail}</div>}</div><div className="text-right shrink-0"><div className="text-label-lg text-primary">{r.user || 'ระบบ'}</div><div className="num text-on-surface-variant">{thaiTime(r.at)}</div></div></div>
  );
}
