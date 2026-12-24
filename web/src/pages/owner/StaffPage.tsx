import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { LoadState } from '../../components/LoadState';
import { TherapistFace } from '../../components/Therapist';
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
      <div className="card overflow-hidden rows">{q.data.therapists.map((t) => <StaffRow key={t.id} member={t} />)}</div>
      <UserList users={q.data.users} />
    </>
  );
}

function Presence({ member: t }: { member: StaffMember }) {
  if (!t.active) return <Pill tone="off">พักการใช้งาน</Pill>;
  if (t.left_at != null) return <Pill tone="off">กลับแล้ว {time(t.left_at)}</Pill>;
  return t.arrived != null ? <Pill tone="in">มาแล้ว {time(t.arrived)}</Pill> : <Pill tone="off">วันนี้ยังไม่มา</Pill>;
}

/** หมอนวดหนึ่งคนต่อหนึ่งแถว จอแคบตัดเป็นหลายบรรทัด */
function StaffRow({ member: t }: { member: StaffMember }) {
  const { open } = useDialog();
  const profile = () => open(<StaffProfileDialog member={t} />);
  const stats: [string, ReactNode, string?][] = [['งาน', t.jobs], ['ค่ามือ', baht(t.earned)], ['ค้างจ่าย', baht(t.owed), t.owed > 0 ? 'text-error' : '']];
  return (
    <article aria-label={t.name} className={`p-3 sm:p-4 grid gap-x-4 gap-y-3 items-center md:grid-cols-[minmax(0,1fr)_minmax(260px,auto)] lg:grid-cols-[minmax(0,1fr)_250px_auto] ${t.active ? '' : 'bg-surface-container-low [&_img]:opacity-60'}`}>
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        <button type="button" onClick={profile} aria-label={`ดูประวัติ ${t.name}`} className="shrink-0 rounded-full"><TherapistFace therapist={t} className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-shining-gold" /></button>
        <div className="min-w-0 flex flex-col items-start gap-1"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><h3 className="text-title-lg text-primary">{t.name} ({t.nick})</h3><Presence member={t} /></div>
          <p className="mut">{[t.age && `อายุ ${t.age} ปี`, GENDER_LABEL[t.gender], t.years != null && `ประสบการณ์ ${t.years} ปี`].filter(Boolean).join(' • ')}</p>{t.specialty && <p className="text-label-sm text-secondary">{t.specialty}</p>}</div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">{stats.map(([label, value, tone]) => <div key={label}><div className="mut">{label}</div><b className={`num ${tone ?? ''}`}>{value}</b></div>)}</div>
      <div className="flex flex-wrap gap-2 md:max-lg:col-span-2 md:max-lg:justify-end max-md:[&>*]:flex-1"><Button small variant="gold" aria-label={`งาน & ค่ามือ ${t.name}`} onClick={() => open(<TherapistWorkDialog therapist={t} />)}>งาน & ค่ามือ</Button><Button small aria-label={`ประวัติส่วนตัว ${t.name}`} onClick={profile}>ประวัติส่วนตัว</Button><Button small icon="edit" aria-label={`แก้ไข ${t.name}`} onClick={() => open(<StaffFormDialog member={t} />)}>แก้ไข</Button></div>
    </article>
  );
}

function UserList({ users }: { users: User[] }) {
  const { open } = useDialog();
  return (
    <section className="card overflow-hidden"><div className="p-4 flex flex-wrap items-center justify-between gap-2"><Heading icon="badge" title="บัญชีเข้าใช้ระบบ" sub="ให้แต่ละคนมีบัญชีของตัวเอง ประวัติการทำงานจะบอกได้ว่าใครทำอะไร" /><Button icon="person_add" onClick={() => open(<UserDialog />)}>เพิ่มบัญชี</Button></div>
      <div className="rows border-t border-outline-variant">{users.map((u) => <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-2"><div><div className="text-title-md text-primary">{u.name || u.username}</div><div className="mut">{u.username} • {u.role === 'owner' ? 'เจ้าของร้าน' : 'Reception'}</div></div><div className="flex items-center gap-2"><Pill tone={u.active ? 'in' : 'off'}>{u.active ? 'ใช้งานได้' : 'ปิดบัญชี'}</Pill><Button small icon="edit" aria-label={`แก้ไขบัญชี ${u.name || u.username}`} onClick={() => open(<UserDialog user={u} />)}>แก้ไข</Button></div></div>)}</div></section>
  );
}
