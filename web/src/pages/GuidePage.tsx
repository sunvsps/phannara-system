import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import Markdown from 'react-markdown';
import { NavLink } from 'react-router-dom';
import remarkGfm from 'remark-gfm';
import owner from '../../../docs/how-to-owner.md?raw';
import reception from '../../../docs/how-to-reception.md?raw';
import { Icon } from '../components/ui';
import { useIsOwner } from '../context/SessionContext';
import { get } from '../lib/api';
import type { Role, Support } from '../types';

const IMAGES = import.meta.glob<string>('../../../docs/guide/*.jpg', { eager: true, query: '?url', import: 'default' });

interface Topic { title: string; body: string }
interface Section extends Topic { id: string; no: string; more: Topic[] }
const cut = (text: string): Topic => { const end = `${text}\n`.indexOf('\n'); return { title: text.slice(0, end).trim(), body: text.slice(end) }; };

/** ## = หัวข้อ, ### = เรื่องย่อยที่พับไว้, หลังเครื่องหมาย "นานๆ ใช้ที" = หัวข้อที่พับไว้ทั้งข้อ */
function parse(text: string) {
  const [daily, rare = ''] = text.replace(/^# .*$/m, '').split(/^<!-- นานๆ ใช้ที -->$/m);
  const sections = (part: string) => part.split(/^## /m).slice(1).map((s): Section => {
    const [main, ...more] = s.split(/^### /m), { title, body } = cut(main), [, no, name] = /^(\d+)\. (.*)$/.exec(title)!;
    return { id: `s${no}`, no, title: name, body, more: more.map(cut) };
  });
  return { intro: daily.split(/^## /m)[0], daily: sections(daily), rare: sections(rare) };
}
const GUIDES: Record<Role, ReturnType<typeof parse>> = { owner: parse(owner), reception: parse(reception) };

const Text = ({ children }: { children: string }) => (
  <div className="guide"><Markdown remarkPlugins={[remarkGfm]} urlTransform={(url) => url /* เนื้อหาเป็นไฟล์ของเราเอง ค่าเดิมตัดลิงก์ tel: ทิ้ง */} components={{
    table: ({ children: rows }) => <div className="rounded border border-outline-variant overflow-x-auto"><table>{rows}</table></div>,
    img: ({ src, alt }) => <img src={IMAGES[`../../../docs/${src}`]} alt={alt} loading="lazy" />,
  }}>{children}</Markdown></div>
);
const Summary = ({ children }: { children: string }) => <summary className="fold min-h-[48px] px-4 py-2 flex items-center justify-between gap-3 cursor-pointer text-title-md text-primary"><span>{children}</span><Icon name="expand_more" className="text-secondary" /></summary>;

/** เปิดหัวข้อที่พับอยู่ก่อน แล้วเลื่อนไป */
function reveal(id: string) {
  const el = document.getElementById(id);
  if (el instanceof HTMLDetailsElement) el.open = true;
  el?.scrollIntoView();
}

/** คู่มือการใช้งาน เนื้อหาอยู่ใน docs/how-to-*.md ภาพอยู่ใน docs/guide */
export default function GuidePage({ guide }: { guide: Role }) {
  const isOwner = useIsOwner();
  const { intro, daily, rare } = GUIDES[guide];
  const support = useQuery({ queryKey: ['support'], queryFn: () => get<{ support: Support | null }>('/support'), staleTime: Infinity }).data?.support;
  const contact = support ? `${support.name} [${support.phone}](tel:${support.phone.replace(/[^\d+]/g, '')})` : 'ถามเบอร์ผู้ดูแลระบบจากเจ้าของร้าน';
  useEffect(() => { if (location.hash) reveal(location.hash.slice(1)); }, [guide]); // หน้านี้โหลดทีหลัง ลิงก์ที่มี #หัวข้อ จึงต้องเลื่อนไปเอง
  const links = (list: Section[], big: boolean) => <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{list.map((s) => (
    <a key={s.id} href={`#${s.id}`} onClick={() => reveal(s.id)} className={`flex items-center gap-2.5 rounded border px-3 py-2 text-label-lg ${big ? 'min-h-[64px] bg-secondary-container text-on-secondary-container border-shining-gold' : 'min-h-[48px] bg-surface border-outline-variant'}`}><span className="font-mono text-secondary">{s.no}</span><span className="min-w-0">{s.title}</span></a>))}</div>;
  const content = (s: Section) => <><Text>{s.body.replace('{{ผู้ดูแลระบบ}}', contact)}</Text>{s.more.map((m) => <details key={m.title} className="rounded border border-outline-variant bg-surface-container-low"><Summary>{m.title}</Summary><div className="px-4 pb-4"><Text>{m.body}</Text></div></details>)}
    <a href="#toc" onClick={() => reveal('toc')} className="self-start inline-flex items-center gap-1 min-h-[44px] text-label-lg text-secondary"><Icon name="arrow_upward" />กลับไปเลือกหัวข้อ</a></>;
  return (
    <div className="flex flex-col gap-4 w-full max-w-[760px] mx-auto">
      {isOwner && <nav aria-label="เลือกคู่มือ" className="flex flex-wrap gap-2">{([['owner', 'คู่มือเจ้าของร้าน'], ['reception', 'คู่มือ Reception']] as const).map(([k, n]) => <NavLink key={k} to={`/how-to-${k}`} className={({ isActive }) => `btn ${isActive ? 'on' : ''}`}>{n}</NavLink>)}</nav>}
      <nav id="toc" aria-label="สารบัญ" className="gold p-4 flex flex-col gap-3 scroll-mt-4"><Text>{intro}</Text><h2 className="h2">ทำทุกวัน</h2>{links(daily, true)}<h2 className="h2">นานๆ ใช้ที</h2>{links(rare, false)}</nav>
      {daily.map((s) => <section key={s.id} id={s.id} aria-labelledby={`${s.id}-t`} className="card p-4 sm:p-5 flex flex-col gap-3 scroll-mt-4"><h2 id={`${s.id}-t`} className="text-headline-md text-primary">{s.no}. {s.title}</h2>{content(s)}</section>)}
      <h2 className="h2 pt-2">นานๆ ใช้ที กดเพื่อเปิดอ่าน</h2>
      {rare.map((s) => <details key={`${guide}-${s.id}`} id={s.id} className="card scroll-mt-4"><Summary>{`${s.no}. ${s.title}`}</Summary><div className="px-4 pb-3 flex flex-col gap-3">{content(s)}</div></details>)}
    </div>
  );
}
