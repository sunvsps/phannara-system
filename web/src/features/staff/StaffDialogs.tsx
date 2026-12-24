import { useRef, useState, type FormEvent } from 'react';
import { ConfirmDialog, HeadEditButton, Modal } from '../../components/Modal';
import { TherapistPhoto } from '../../components/Therapist';
import { Button, Field, Icon, KeyValue, Select } from '../../components/ui';
import { useDialog } from '../../context/DialogContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api } from '../../lib/api';
import { GENDER_LABEL } from '../../lib/constants';
import { numberOrNull } from '../../lib/format';
import { toJpeg } from '../../lib/image';
import type { StaffMember, User } from '../../types';

export function StaffProfileDialog({ member: t }: { member: StaffMember }) {
  const { open } = useDialog();
  return (
    <Modal sub="ประวัติหมอนวด" title={`${t.name} (${t.nick})`} head={<HeadEditButton label="แก้ไข" onClick={() => open(<StaffFormDialog member={t} />)} />} foot={<Button variant={t.active ? 'danger' : 'primary'} onClick={() => open(<StaffActiveDialog member={t} />)}>{t.active ? 'พักการใช้งาน' : 'กลับมาใช้งาน'}</Button>}>
      <div className="grid sm:grid-cols-[220px_1fr] gap-4 items-start"><TherapistPhoto therapist={t} className="w-full max-sm:max-w-[240px] aspect-[3/4] rounded-lg border-2 border-shining-gold" />
        <div className="flex flex-col gap-3"><section className="sec !grid grid-cols-2"><KeyValue label="อายุ">{t.age ? `${t.age} ปี` : '—'}</KeyValue><KeyValue label="ประสบการณ์">{t.years != null ? `${t.years} ปี` : '—'}</KeyValue><KeyValue label="เพศ">{GENDER_LABEL[t.gender]}</KeyValue><KeyValue label="ภาษา">{t.languages || '—'}</KeyValue><KeyValue label="เบอร์โทร">{t.phone || '—'}</KeyValue><KeyValue label="ความถนัด">{t.specialty || '—'}</KeyValue></section>
          {t.cert && <section className="gold p-4 flex gap-2"><Icon name="workspace_premium" className="text-secondary" /><div><b className="text-label-lg">ใบรับรอง</b><p>{t.cert}</p></div></section>}</div></div>
      {t.bio && <section className="sec"><h3 className="text-title-md text-primary">เส้นทางและประสบการณ์</h3><p className="text-body-lg whitespace-pre-line">{t.bio}</p></section>}
    </Modal>
  );
}

function StaffActiveDialog({ member: t }: { member: StaffMember }) {
  const act = useAction();
  return <ConfirmDialog title={t.active ? 'พักการใช้งานไหม' : 'กลับมาใช้งานไหม'} confirm="ยืนยัน" onConfirm={() => act(() => api('PUT', `/therapists/${t.id}/active`, { active: !t.active }), `${t.name} ${t.active ? 'พักการใช้งานแล้ว' : 'กลับมาใช้งานแล้ว'}`)}>{t.name} {t.active ? 'จะไม่ขึ้นในคิว แต่ประวัติงานและค่ามือยังอยู่ครบ' : 'จะกลับเข้าระบบจัดคิว'}</ConfirmDialog>;
}

export function StaffFormDialog({ member: t }: { member?: StaffMember }) {
  const act = useAction();
  const saved = useRef(t?.id); // ถ้ารูปส่งไม่ผ่าน กดบันทึกซ้ำจะไม่สร้างคนเดิมอีกคน
  const photo = useRef<HTMLInputElement>(null);
  const f = useForm({ name: t?.name ?? '', nick: t?.nick ?? '', gender: t?.gender ?? 'F', phone: t?.phone ?? '', age: String(t?.age ?? ''), years: String(t?.years ?? ''), specialty: t?.specialty ?? '', languages: t?.languages ?? '', cert: t?.cert ?? '', bio: t?.bio ?? '' });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    act(async () => {
      const file = photo.current?.files?.[0], image = file && await toJpeg(file, 900), id = saved.current;
      const r = await api<{ id: string }>(id ? 'PUT' : 'POST', `/therapists${id ? `/${id}` : ''}`, { ...f.values, age: numberOrNull(f.values.age), years: numberOrNull(f.values.years) });
      saved.current = r.id;
      if (image) await api('PUT', `/therapists/${r.id}/photo`, image);
    }, `${t ? 'บันทึกข้อมูลหมอนวดแล้ว' : 'เพิ่มหมอนวดแล้ว'}\n${f.values.name}`);
  };
  return (
    <Modal sub={t ? 'แก้ไขข้อมูลหมอนวด' : 'เพิ่มหมอนวด'} title={t?.name || 'หมอนวดใหม่'} foot={<Button type="submit" form="staff" variant="primary" icon="save" className="max-sm:w-full">บันทึก</Button>}>
      <form id="staff" onSubmit={submit} className="grid sm:grid-cols-2 gap-3">
        <Field label="ชื่อที่ใช้ในร้าน" required><input {...f.bind('name')} maxLength={60} required placeholder="เช่น P'Som" /></Field>
        <Field label="ชื่อเล่น" required><input {...f.bind('nick')} maxLength={60} required placeholder="เช่น พี่ส้ม" /></Field>
        <Field label="เพศ (ใช้จัดคิว)"><Select {...f.bind('gender')} options={[['F', 'หญิง'], ['M', 'ชาย']]} /></Field>
        <Field label="เบอร์โทร"><input {...f.bind('phone')} type="tel" maxLength={60} /></Field>
        <Field label="อายุ"><input {...f.bind('age')} type="number" inputMode="numeric" min={15} max={100} /></Field>
        <Field label="ประสบการณ์ (ปี)"><input {...f.bind('years')} type="number" inputMode="numeric" min={0} max={80} /></Field>
        <Field label="ความถนัด"><input {...f.bind('specialty')} maxLength={200} /></Field>
        <Field label="ภาษา"><input {...f.bind('languages')} maxLength={120} /></Field>
        <Field label="ใบรับรอง" className="sm:col-span-2"><input {...f.bind('cert')} maxLength={300} /></Field>
        <Field label="เส้นทางและประสบการณ์" className="sm:col-span-2"><textarea {...f.bind('bio')} rows={4} maxLength={2000} /></Field>
        <Field label={`รูปโปรไฟล์ (แนวตั้ง 3:4)${t?.photo ? ' เลือกใหม่เมื่อต้องการเปลี่ยน' : ''}`} className="sm:col-span-2"><input ref={photo} type="file" accept="image/*" className="py-2" /></Field>
      </form>
    </Modal>
  );
}

export function UserDialog({ user: u }: { user?: User }) {
  const act = useAction();
  const [active, setActive] = useState(u?.active ?? true);
  const f = useForm({ name: u?.name ?? '', username: '', role: 'reception', password: '' });
  const v = f.values;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    act(() => (u ? api('PUT', `/users/${u.id}`, { name: v.name, active, ...(v.password && { password: v.password }) }) : api('POST', '/users', v)), `${u ? 'บันทึกบัญชีแล้ว' : 'เพิ่มบัญชีแล้ว'}\n${v.name || u?.username || v.username}`);
  };
  return (
    <Modal sub="บัญชีเข้าใช้ระบบ" title={u ? u.name || u.username : 'เพิ่มบัญชี'} size="s" foot={<Button type="submit" form="user" variant="primary">บันทึก</Button>}>
      <form id="user" onSubmit={submit} className="flex flex-col gap-3">
        <Field label="ชื่อที่แสดงในประวัติ" required><input {...f.bind('name')} maxLength={100} required placeholder="เช่น นก" /></Field>
        {!u && <><Field label="ชื่อผู้ใช้ (a-z, 0-9)" required><input {...f.bind('username')} pattern="[a-z0-9._\-]{3,40}" title="ใช้ตัวอังกฤษเล็กหรือตัวเลข 3 ตัวขึ้นไป" autoCapitalize="none" autoComplete="off" required /><span className="text-label-sm text-on-surface-variant">ตัวอังกฤษเล็กหรือตัวเลข 3 ตัวขึ้นไป เช่น fon</span></Field>
          <Field label="สิทธิ์"><Select {...f.bind('role')} options={[['reception', 'Reception'], ['owner', 'เจ้าของร้าน']]} /></Field></>}
        <Field label={u ? 'ตั้งรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่าน อย่างน้อย 8 ตัว'} required={!u}><input {...f.bind('password')} type="password" minLength={8} autoComplete="new-password" required={!u} /></Field>
        {u && <label className="ck"><input type="checkbox" className="rounded-sm" checked={active} onChange={(e) => setActive(e.target.checked)} />เข้าใช้ระบบได้</label>}
      </form>
    </Modal>
  );
}
