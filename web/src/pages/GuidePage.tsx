import { useEffect } from 'react';
import Markdown from 'react-markdown';
import { NavLink } from 'react-router-dom';
import remarkGfm from 'remark-gfm';
import owner from '../../../docs/how-to-owner.md?raw';
import reception from '../../../docs/how-to-reception.md?raw';
import { useIsOwner } from '../context/SessionContext';
import { useMediaQuery } from '../hooks/useMediaQuery';
import type { Role } from '../types';

/** หนึ่งหัวข้อ (##) ต่อหนึ่งการ์ด ส่วนก่อนหัวข้อแรกคือสรุปย่อ */
function split(text: string) {
  const [intro, ...rest] = text.replace(/^# .*$/m, '').replace(/^---$/gm, '').split(/^## /m);
  return { intro, sections: rest.map((s, i) => { const end = s.indexOf('\n'); return { id: `s${i + 1}`, title: s.slice(0, end).trim(), body: s.slice(end) }; }) };
}
const GUIDES: Record<Role, ReturnType<typeof split>> = { owner: split(owner), reception: split(reception) };

const Text = ({ children }: { children: string }) => (
  <div className="guide"><Markdown remarkPlugins={[remarkGfm]} urlTransform={(url) => url /* เนื้อหาเป็นไฟล์ของเราเอง ค่าเดิมตัดลิงก์ tel: ทิ้ง */} components={{ table: ({ children: rows }) => <div className="rounded border border-outline-variant overflow-x-auto"><table>{rows}</table></div> }}>{children}</Markdown></div>
);

/** คู่มือการใช้งาน เนื้อหาอยู่ใน docs/how-to-*.md */
export default function GuidePage({ guide }: { guide: Role }) {
  const isOwner = useIsOwner();
  const { intro, sections } = GUIDES[guide];
  const wide = useMediaQuery('(min-width: 1024px)'); // จอแคบพับสารบัญไว้ ให้เห็นสรุปงานหลักก่อน
  // หน้านี้โหลดทีหลัง ลิงก์ที่มี #หัวข้อ จึงต้องเลื่อนไปเอง
  useEffect(() => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, [guide]);
  const contents = <ol className="flex flex-col">{sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="flex items-center min-h-[44px] px-2 rounded text-label-lg text-secondary hover:bg-surface-container">{s.title}</a></li>)}</ol>;
  return (
    <>
      {isOwner && <nav aria-label="เลือกคู่มือ" className="flex flex-wrap gap-2">{([['owner', 'คู่มือเจ้าของร้าน'], ['reception', 'คู่มือ Reception']] as const).map(([k, n]) => <NavLink key={k} to={`/how-to-${k}`} className={({ isActive }) => `btn ${isActive ? 'on' : ''}`}>{n}</NavLink>)}</nav>}
      <div className="grid lg:grid-cols-[280px_minmax(0,1fr)] gap-4 lg:gap-6 items-start">
        <nav aria-label="สารบัญ" className="card lg:sticky lg:top-4 lg:max-h-[calc(100dvh-32px)] lg:overflow-y-auto">{wide
          ? <div className="p-3"><h2 className="h2 px-2 pb-1">สารบัญ</h2>{contents}</div>
          : <details><summary className="px-4 py-3 text-title-md text-primary cursor-pointer">สารบัญ {sections.length} หัวข้อ</summary><div className="px-2 pb-2 sm:[&>ol]:grid sm:[&>ol]:grid-cols-2">{contents}</div></details>}</nav>
        <div className="flex flex-col gap-4 min-w-0 max-w-[800px]">
          <section className="gold p-4 sm:p-5"><Text>{intro}</Text></section>
          {sections.map((s) => <section key={s.id} id={s.id} aria-labelledby={`${s.id}-t`} className="card p-4 sm:p-5 flex flex-col gap-3 scroll-mt-4"><h2 id={`${s.id}-t`} className="font-headline text-headline-md text-primary">{s.title}</h2><Text>{s.body}</Text></section>)}
        </div>
      </div>
    </>
  );
}
