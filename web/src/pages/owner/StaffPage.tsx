import { useQuery } from '@tanstack/react-query';
import { LoadState } from '../../components/LoadState';
import { TherapistPhoto } from '../../components/Therapist';
import { Button, Heading, Pill } from '../../components/ui';
import { useDialog } from '../../context/DialogContext';
import { TherapistWorkDialog } from '../../features/money/TherapistWorkDialog';
import { StaffFormDialog, StaffProfileDialog, UserDialog } from '../../features/staff/StaffDialogs';
import { get } from '../../lib/api';
import { GENDER_LABEL } from '../../lib/constants';
import { baht, monthYear, time } from '../../lib/format';
import type { Staff, StaffMember, User } from '../../types';

export default function StaffPage() {
  const q = useQuery({ queryKey: ['staff'], queryFn: () => get<Staff>('/staff') });
  const { open } = useDialog();
  if (!q.data) return <LoadState query={q} />;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><Heading icon="groups" title="รายชื่อพนักงาน • Staff" sub={`ยอดเดือน ${monthYear(`${q.data.month}-01`, 'long')}`} /><Button variant="primary" icon="person_add" onClick={() => open(<StaffFormDialog />)}>เพิ่มหมอนวด</Button></div>
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-4">{q.data.therapists.map((t) => <StaffCard key={t.id} member={t} />)}</div>
      <UserList users={q.data.users} />
    </>
  );
}

function Presence({ member: t }: { member: StaffMember }) {
  if (!t.active) return <Pill tone="off">พักการใช้งาน</Pill>;
  if (t.left_at != null) return <Pill tone="off">กลับแล้ว {time(t.left_at)}</Pill>;
  return t.arrived != null ? <Pill tone="in">มาแล้ว {time(t.arrived)}</Pill> : <Pill tone="off">วันนี้ยังไม่มา</Pill>;
}

function StaffCard({ member: t }: { member: StaffMember }) {
  const { open } = useDialog();
  const profile = () => open(<StaffProfileDialog member={t} />);
  return (
    <article className={`rounded-lg border-2 border-shining-gold overflow-hidden bg-surface flex flex-col ${t.active ? '' : 'opacity-60'}`}>
      <button type="button" onClick={profile} aria-label={`ดูประวัติ ${t.name}`}><TherapistPhoto therapist={t} className="w-full aspect-[4/3] min-[480px]:aspect-[3/4]" /></button>
      <div className="bg-primary text-on-primary p-3 flex justify-between items-start gap-2 border-t-2 border-shining-gold"><div className="min-w-0"><h3 className="text-title-lg">{t.name} ({t.nick})</h3><p className="text-label-sm text-on-primary/85">{[t.age && `อายุ ${t.age} ปี`, GENDER_LABEL[t.gender]].filter(Boolean).join(' • ')}</p><p className="text-label-sm text-[#F0CF8E]">{t.specialty}</p></div>{t.years != null && <span className="shrink-0 px-2 py-1 rounded-full bg-secondary border border-shining-gold text-label-sm">{t.years} ปี ปสก.</span>}</div>
      <div className="p-3 flex flex-col gap-3 flex-1"><Presence member={t} />
        <div className="grid grid-cols-3 gap-2 text-center"><div><div className="mut">งาน</div><b className="num">{t.jobs}</b></div><div><div className="mut">ค่ามือ</div><b className="num">{baht(t.earned)}</b></div><div><div className="mut">ค้างจ่าย</div><b className={`num ${t.owed > 0 ? 'text-error' : ''}`}>{baht(t.owed)}</b></div></div>
        <div className="grid grid-cols-2 gap-2 mt-auto"><Button small variant="gold" className="col-span-2 !px-2" onClick={() => open(<TherapistWorkDialog therapist={t} />)}>งาน & ค่ามือ</Button><Button small className="!px-2" onClick={profile}>ประวัติส่วนตัว</Button><Button small icon="edit" className="!px-2" onClick={() => open(<StaffFormDialog member={t} />)}>แก้ไข</Button></div></div>
    </article>
  );
}

function UserList({ users }: { users: User[] }) {
  const { open } = useDialog();
  return (
    <section className="card overflow-hidden"><div className="p-4 flex flex-wrap items-center justify-between gap-2"><Heading icon="badge" title="บัญชีเข้าใช้ระบบ" sub="ให้แต่ละคนมีบัญชีของตัวเอง ประวัติการทำงานจะบอกได้ว่าใครทำอะไร" /><Button icon="person_add" onClick={() => open(<UserDialog />)}>เพิ่มบัญชี</Button></div>
      <div className="rows border-t border-outline-variant">{users.map((u) => <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-2"><div><div className="text-title-md text-primary">{u.name || u.username}</div><div className="mut">{u.username} • {u.role === 'owner' ? 'เจ้าของร้าน' : 'Reception'}</div></div><div className="flex items-center gap-2"><Pill tone={u.active ? 'in' : 'off'}>{u.active ? 'ใช้งานได้' : 'ปิดบัญชี'}</Pill><Button small icon="edit" onClick={() => open(<UserDialog user={u} />)}>แก้ไข</Button></div></div>)}</div></section>
  );
}
