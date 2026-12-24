import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { FlowChart } from '../../../components/FlowChart';
import { LoadState } from '../../../components/LoadState';
import { Button, Heading, Select, type Option } from '../../../components/ui';
import { useDay } from '../../../context/DayContext';
import { ReportTable } from '../../../features/reports/ReportTable';
import { useAction } from '../../../hooks/useAction';
import { download, get } from '../../../lib/api';
import { byMonth, type FlowRow } from '../../../lib/chart';
import { shortDate } from '../../../lib/format';
import { PRESETS, reportRange, REPORTS } from '../../../lib/reports';
import type { Report } from '../../../types';

export default function ReportsPage() {
  const { today } = useDay();
  const [params, setParams] = useSearchParams();
  const act = useAction();
  const key = REPORTS.find(([k]) => k === params.get('report'))?.[0] ?? 'profit';
  const { from, to, preset } = reportRange(params, today);
  const q = useQuery({ queryKey: ['report', key, from, to], queryFn: () => get<Report>(`/reports/${key}?from=${from}&to=${to}`), placeholderData: keepPreviousData });
  const set = (patch: Record<string, string | null>) => setParams((p) => { for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); } return p; });
  const setRange = (a: string, b: string) => set({ from: a, to: b, range: null });
  const save = (what: string) => act(() => download(`/export/${what}?from=${from}&to=${to}`), (name) => `ดาวน์โหลด ${name} แล้ว`);
  const r = q.data;
  return (
    <>
      <section className="gold p-3 sm:p-4 flex flex-col gap-3"><div className="flex flex-wrap gap-1.5">{PRESETS.map(([k, n]) => <Button key={k} small active={preset === k} onClick={() => set({ range: k, from: null, to: null })}>{n}</Button>)}</div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-label-lg">ตั้งแต่<input type="date" className="!w-[160px]" max={to} value={from} onChange={(e) => { const v = e.target.value; if (v) setRange(v, v > to ? v : to); }} /></label>
          <label className="inline-flex items-center gap-2 text-label-lg">ถึง<input type="date" className="!w-[160px]" min={from} value={to} onChange={(e) => { const v = e.target.value; if (v) setRange(v < from ? v : from, v); }} /></label>
          <Button variant="gold" icon="folder_zip" className="max-sm:w-full sm:ml-auto" onClick={() => save('all')}>Excel ทุกรายงาน</Button></div></section>
      <div className="sm:hidden"><Select aria-label="เลือกรายงาน" value={key} onChange={(e) => set({ report: e.target.value })} options={REPORTS.map(([k, n]): Option => [k, n])} /></div>
      <div className="hidden sm:flex flex-wrap gap-2" role="group" aria-label="เลือกรายงาน">{REPORTS.map(([k, n, icon]) => <Button key={k} icon={icon} active={key === k} onClick={() => set({ report: k })}>{n}</Button>)}</div>
      {!r ? <LoadState query={q} /> : <>
        {r.key === 'profit' && <ProfitChart rows={r.rows as unknown as FlowRow[]} />}
        <section className="card overflow-hidden"><div className="p-4 flex flex-wrap items-center justify-between gap-3"><Heading icon="table_view" title={r.title} sub={`${from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`} • ${r.rows.length.toLocaleString('en-US')} แถว`} /><Button variant="primary" icon="download" className="max-sm:w-full" onClick={() => save(r.key)}>ดาวน์โหลด Excel</Button></div>
          <ReportTable report={r} /></section></>}
    </>
  );
}

/** เกินหนึ่งเดือนรวมเป็นรายเดือน แท่งจะได้ไม่เล็กเกินไป */
function ProfitChart({ rows }: { rows: FlowRow[] }) {
  const daily = rows.length < 2 || Date.parse(rows.at(-1)!.day) - Date.parse(rows[0].day) <= 31 * 864e5;
  const shown = daily ? rows : byMonth(rows);
  return shown.length > 1 ? <FlowChart rows={shown} daily={daily} /> : null;
}
