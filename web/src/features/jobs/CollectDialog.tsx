import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { Button, RadioCard } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useAction } from '../../hooks/useAction';
import { api } from '../../lib/api';
import { METHOD_LABEL, METHODS, PAY_ICON } from '../../lib/constants';
import { baht } from '../../lib/format';
import { courseCovers, canUsePromotion, defaultPromotion, discounted } from '../../lib/jobs';
import type { Job, PayMethod } from '../../types';

/** เก็บเงิน หรือแก้การรับเงินของงานที่จ่ายแล้ว */
export function CollectDialog({ job: j }: { job: Job }) {
  const d = useDay();
  const act = useAction();
  const [promo, setPromo] = useState(() => defaultPromotion(d.promotions, j));
  const [pay, setPay] = useState<{ method: PayMethod | null; course: string | null }>({ method: j.pay_method, course: j.course_id });
  const paid = j.status === 'paid', byCourse = pay.method === 'course';
  const promotions = d.promotions.filter((p) => p.id === j.promo_id || canUsePromotion(p, j));
  const owned = d.courses.filter((c) => c.customer_id === j.customer_id), others = owned.filter((c) => c.id !== j.course_id && !courseCovers(c, j));
  const courses = owned.filter((c) => !others.includes(c)).map((c) => ({ id: c.id, name: `${c.package} (เหลือ ${c.remaining})` }));
  if (j.course_id && !courses.some((c) => c.id === j.course_id)) courses.push({ id: j.course_id, name: j.course_package ?? '' });
  const total = byCourse ? 0 : discounted(j.price, promotions.find((p) => p.id === promo)?.pct ?? 0);
  const submit = () => act(
    () => api<{ method: PayMethod; net: number }>(paid ? 'PUT' : 'POST', `/jobs/${j.id}/pay`, { method: pay.method, ...(promo && !byCourse && { promotionId: promo }), ...(byCourse && { courseId: pay.course }) }),
    (r) => `${paid ? 'แก้การรับเงินแล้ว' : r.method === 'course' ? 'ตัดคอร์ส 1 ครั้งแล้ว' : `รับเงิน ${baht(r.net)} เข้าบัญชีแล้ว`}\n${j.customer}${r.method === 'course' ? '' : ` • ${METHOD_LABEL[r.method]}`}`,
  );
  return (
    <Modal sub={paid ? 'แก้การรับเงิน' : 'เก็บเงิน'} title={j.customer} size="s" foot={<Button variant="primary" icon="check_circle" className="w-full" disabled={!pay.method} onClick={submit}>{paid ? 'บันทึกการแก้ไข' : 'ยืนยันรับชำระ'}</Button>}>
      <div className="flex justify-between gap-3"><span>{j.service_name} ({j.minutes} นาที)<br /><span className="mut">{[j.therapist, j.bed, j.tier].filter(Boolean).join(' • ')}</span></span><span className="num">{baht(j.price)}</span></div>
      {!byCourse && promotions.length > 0 && <fieldset className="flex flex-col gap-2"><legend className="text-label-lg mb-2">โปรโมชั่น / ส่วนลด</legend>
        <RadioCard name="promo" checked={!promo} onSelect={() => setPromo(null)}>ไม่ใช้ส่วนลด</RadioCard>
        {promotions.map((p) => <RadioCard key={p.id} name="promo" checked={promo === p.id} onSelect={() => setPromo(p.id)}>{p.name} <span className="mut">ลด {baht(j.price - discounted(j.price, p.pct ?? 0))}</span></RadioCard>)}</fieldset>}
      <div className="p-4 rounded-lg bg-secondary-container border border-shining-gold flex items-center justify-between"><span className="text-title-md">ต้องเก็บ</span><span data-testid="total" className="font-mono text-headline-lg tabular-nums">{baht(total)}</span></div>
      <fieldset><legend className="text-label-lg mb-2">รับชำระทาง</legend>
        <div className="grid grid-cols-2 gap-2">{METHODS.map((m) => <RadioCard key={m} name="method" icon={PAY_ICON[m]} checked={pay.method === m} onSelect={() => setPay({ method: m, course: null })}>{METHOD_LABEL[m]}</RadioCard>)}</div>
        {courses.length > 0 && <div className="grid gap-2 mt-2">{courses.map((c) => <RadioCard key={c.id} name="method" icon={PAY_ICON.course} checked={byCourse && pay.course === c.id} onSelect={() => { setPay({ method: 'course', course: c.id }); setPromo(null); }}>ตัดคอร์ส 1 ครั้ง<br /><span className="mut">{c.name}</span></RadioCard>)}</div>}</fieldset>
      {others.length > 0 && <p className="mut">คอร์สที่ใช้กับงานนี้ไม่ได้ เพราะคนละโปรแกรมหรือเวลา: {others.map((c) => `${c.package} (เหลือ ${c.remaining})`).join(', ')}</p>}
    </Modal>
  );
}

/** Reception กดผิดช่องทาง แก้เองได้จนกว่าจะปิดยอด */
export function FixMethodDialog({ job: j }: { job: Job }) {
  const act = useAction();
  return (
    <Modal sub="กดผิดช่องทาง แก้ได้จนกว่าจะปิดยอด" title="แก้ช่องทางรับเงิน" size="s">
      <p className="text-body-lg">{j.customer} จ่าย <b>{baht(j.net ?? 0)}</b> ทาง</p>
      <div className="grid grid-cols-2 gap-2">{METHODS.map((m) => <Button key={m} icon={PAY_ICON[m]} active={m === j.pay_method} onClick={() => act(() => api('PUT', `/jobs/${j.id}/pay`, { method: m, ...(j.promo_id && { promotionId: j.promo_id }) }), `แก้ช่องทางรับเงินแล้ว\n${j.customer} เป็น ${METHOD_LABEL[m]}`)}>{METHOD_LABEL[m]}</Button>)}</div>
      <p className="mut">ระบบบันทึกชื่อคนแก้ไว้ให้เจ้าของร้านเห็น</p>
    </Modal>
  );
}
