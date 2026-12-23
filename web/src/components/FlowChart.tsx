import { useLayoutEffect, useRef, useState } from 'react';
import { useDay } from '../context/DayContext';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { niceMax, toPoints, type FlowRow, type Point } from '../lib/chart';
import { baht, sum } from '../lib/format';
import { Heading } from './ui';

const INCOME = '#137C52', OUTGO = '#C27A1E';
const HEIGHT = 230, LEFT = 44, FOOT = 24, TOP = 14, PLOT = HEIGHT - FOOT - TOP;

/** กราฟแท่งเงินเข้าเทียบเงินออก rows เรียงเก่าไปใหม่ */
export function FlowChart({ rows, daily, className = '' }: { rows: FlowRow[]; daily: boolean; className?: string }) {
  const { today } = useDay();
  const phone = !useMediaQuery('(min-width: 640px)');
  const [active, setActive] = useState<number | null>(null);
  const points = toPoints(rows, daily, today);
  const width = phone ? 380 : 760, step = (width - LEFT) / points.length, bar = Math.max(2, Math.min(20, (step - Math.min(8, step / 3)) / 2));
  const max = niceMax(Math.max(1, ...points.flatMap((p) => [p.income, p.outgo])));
  const every = Math.ceil(points.length / (phone ? 6 : 15));
  const y = (v: number) => TOP + PLOT * (1 - v / max);
  const path = (x: number, v: number) => { const h = PLOT * v / max, r = Math.min(4, h, bar / 2); return `M${x} ${HEIGHT - FOOT}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`; };
  const legend = (color: string, name: string) => <span className="inline-flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm" style={{ background: color }} />{name}</span>;
  return (
    <section className={`card p-4 flex flex-col gap-3 ${className}`}><Heading icon="bar_chart" title="เงินเข้า เงินออก" sub={daily ? 'รายวัน' : 'รายเดือน'} />
      <div className="flex flex-wrap items-center justify-between gap-2"><span>ร้านเหลือช่วงนี้ <b className="num !text-[20px]">{baht(sum(points, (p) => p.income - p.outgo))}</b></span><span className="flex gap-4 text-label-lg">{legend(INCOME, 'เงินเข้า')}{legend(OUTGO, 'เงินออก')}</span></div>
      <div className="chart relative" onPointerLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} className="block w-full h-auto" role="group" aria-label="กราฟเงินเข้าและเงินออก">
          {[0, max / 2, max].map((v) => <g key={v}><line x1={LEFT} x2={width} y1={y(v)} y2={y(v)} stroke="#E6D9C4" /><text x={LEFT - 6} y={y(v) + 4} textAnchor="end">{v >= 1000 ? `${v / 1000}k` : v}</text></g>)}
          {points.map((p, i) => {
            const center = LEFT + step * (i + 0.5);
            return <g key={i}>{p.income > 0 && <path fill={INCOME} d={path(center - bar - 1, p.income)} />}{p.outgo > 0 && <path fill={OUTGO} d={path(center + 1, p.outgo)} />}
              {(points.length - 1 - i) % every === 0 && <text x={center} y={HEIGHT - 6} textAnchor="middle">{p.label}</text>}
              <rect className="hit" tabIndex={0} role="img" x={LEFT + step * i} y={0} width={step} height={HEIGHT - FOOT} aria-label={`${p.label} เงินเข้า ${baht(p.income)} เงินออก ${baht(p.outgo)} เหลือ ${baht(p.income - p.outgo)}`} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} /></g>;
          })}
        </svg>
        {active != null && points[active] && <Tooltip point={points[active]} at={(LEFT + step * (active + 0.5)) / width} />}
      </div><p className="mut">เงินออก = ค่ามือหมอนวด + รายจ่ายร้าน</p></section>
  );
}

/** at = ตำแหน่งแนวนอนของแท่ง 0–1 กล่องไม่ล้นขอบกราฟ */
function Tooltip({ point: p, at }: { point: Point; at: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(0);
  useLayoutEffect(() => { const el = ref.current!, room = el.parentElement!.clientWidth; setLeft(Math.max(0, Math.min(room - el.offsetWidth, room * at - el.offsetWidth / 2))); }, [at, p]);
  return <div ref={ref} className="tip" style={{ left }}><b>{p.label}</b><br />เงินเข้า {baht(p.income)}<br />เงินออก {baht(p.outgo)}<br />เหลือ {baht(p.income - p.outgo)}</div>;
}
