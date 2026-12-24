import { LoadState } from '../components/LoadState';
import { Button, Empty, Heading, Pill, SearchBox } from '../components/ui';
import { useDialog } from '../context/DialogContext';
import { useIsOwner } from '../context/SessionContext';
import { CourseCard } from '../features/courses/CourseCard';
import { CourseSaleDialog, useCourses } from '../features/courses/CourseSaleDialog';
import { PromotionDialog } from '../features/courses/PromotionDialog';
import { useAction } from '../hooks/useAction';
import { useSearchText } from '../hooks/useSearchText';
import { api } from '../lib/api';
import { KIND_LABEL } from '../lib/constants';
import { time, timestamp } from '../lib/format';
import type { CourseLog, Promotion } from '../types';

/** เจ้าของร้านจัดการได้ Reception ดูได้อย่างเดียว */
export default function CoursesPage() {
  const owner = useIsOwner();
  const q = useCourses();
  const { open } = useDialog();
  const [search, setSearch] = useSearchText();
  if (!q.data) return <LoadState query={q} />;
  const { courses, promotions, log } = q.data;
  const found = courses.filter((k) => `${k.customer} ${k.phone} ${k.package}`.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="grid lg:grid-cols-12 gap-4 lg:gap-6 items-start">
      <div className="lg:col-span-7 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><Heading icon="card_membership" title={`${owner ? 'จัดการ' : ''}คอร์สสมาชิก • ${owner ? 'Course Management' : 'Member Courses'}`} sub={`${courses.length} คอร์ส`} />{owner ? <Button variant="primary" icon="add_card" onClick={() => open(<CourseSaleDialog />)}>ขายคอร์สใหม่</Button> : <p className="mut">ดูได้อย่างเดียว ถ้าต้องแก้ ให้เจ้าของร้านแก้</p>}</div>
        <SearchBox value={search} onChange={setSearch} placeholder="ค้นหาชื่อ เบอร์ หรือคอร์ส" />
        <div className="flex flex-col gap-3">{found.length ? found.map((k) => <CourseCard key={k.id} course={k} />) : <div className="card"><Empty>{search ? 'ไม่พบคอร์สที่ค้นหา' : owner ? 'ยังไม่มีคอร์ส ขายคอร์สแรกได้จากปุ่มด้านบน' : 'ยังไม่มีคอร์ส'}</Empty></div>}</div></div>
      <div className="lg:col-span-5 flex flex-col gap-4">
        <section className="gold p-4 flex flex-col gap-3"><div className="flex items-center justify-between gap-2"><Heading icon="sell" title="โปรโมชั่น & คูปองร้าน" />{owner && <Button small icon="add" onClick={() => open(<PromotionDialog />)}>เพิ่ม</Button>}</div>{promotions.map((p) => <PromotionCard key={p.id} promotion={p} />)}</section>
        <UsageLog log={log} /></div>
    </div>
  );
}

const ruleOf = (p: Promotion) => [p.pct && `ลด ${p.pct}%`, p.from_min != null && `เวลา ${time(p.from_min)}–${time(p.to_min!)}`, p.kinds?.map((k) => KIND_LABEL[k]).join(', '), p.tier && `เฉพาะ ${p.tier}`].filter(Boolean).join(' • ');
function PromotionCard({ promotion: p }: { promotion: Promotion }) {
  const { open } = useDialog();
  const act = useAction();
  const owner = useIsOwner();
  const rule = ruleOf(p);
  return (
    <div className={`card p-3 flex flex-col gap-2 ${p.active ? '' : 'bg-surface-container-low'}`}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="text-label-lg text-primary">{p.name}</h3><p className="text-body-md text-on-surface-variant">{p.detail}</p>{rule && <p className="mut mt-1">{rule}</p>}</div><Pill tone={p.active ? 'in' : 'off'}>{p.active ? 'เปิดใช้งาน' : 'ปิดชั่วคราว'}</Pill></div>
      {owner && <div className="flex gap-2"><Button small aria-label={`${p.active ? 'ปิดชั่วคราว' : 'เปิดใช้งาน'} ${p.name}`} onClick={() => act(() => api('PUT', `/promotions/${p.id}/active`, { active: !p.active }), `${p.active ? 'ปิดโปรโมชั่นแล้ว' : 'เปิดโปรโมชั่นแล้ว'}\n${p.name}`)}>{p.active ? 'ปิดชั่วคราว' : 'เปิดใช้งาน'}</Button>{p.type === 'discount' && <Button small icon="edit" aria-label={`แก้ไข ${p.name}`} onClick={() => open(<PromotionDialog promotion={p} />)}>แก้ไข</Button>}</div>}</div>
  );
}

const UsageLog = ({ log }: { log: CourseLog[] }) => (
  <section className="card overflow-hidden"><div className="p-4"><Heading icon="history" title="ประวัติการตัด / คืนสิทธิ์คอร์ส • Usage History" /></div>
    <div className="rows border-t border-outline-variant max-h-[460px] overflow-y-auto">{log.length ? log.map((l, i) => <div key={i} className="p-3 px-4 flex justify-between gap-2"><div className="min-w-0"><div className="text-label-lg">{l.customer}</div><div className="mut">{[l.action, l.package, l.therapist].filter(Boolean).join(' • ')}</div></div><div className="text-right shrink-0"><div className="num">เหลือ {l.remaining}/{l.total}</div><div className="mut">{timestamp(l.at)}</div></div></div>) : <Empty>ยังไม่มีประวัติ</Empty>}</div></section>
);
