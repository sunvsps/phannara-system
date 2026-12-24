import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { TimeField } from '../../components/TimeField';
import { Button, Field, Select, type Option } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api } from '../../lib/api';
import { CLOSE, OPEN } from '../../lib/constants';
import { focusField } from '../../lib/focusField';
import { shortDate, time } from '../../lib/format';
import type { Attendance, PunchRow } from '../../types';

/** แก้เวลาที่ตอกผิด หรือเพิ่มวันที่ลืมตอก เฉพาะเจ้าของร้าน */
export function TimeDialog({ row, therapists }: { row?: PunchRow; therapists: Attendance['therapists'] }) {
  const { today } = useDay();
  const { notify } = useNotice();
  const act = useAction();
  const f = useForm({ therapist: String(row?.therapist_id ?? therapists[0]?.id ?? ''), day: row?.day ?? today });
  const [arrived, setArrived] = useState<number | null>(row?.arrived ?? null);
  const [left_at, setLeft] = useState<number | null>(row?.left_at ?? null);
  const v = f.values;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (arrived == null) { notify('ใส่เวลาเข้างานก่อน', 'bad'); return focusField('เข้างาน'); }
    if (left_at != null && left_at <= arrived) { notify('เวลาออกต้องหลังเวลาเข้า', 'bad'); return focusField('ออกงาน'); }
    act(() => api('PUT', '/attendance/fix', { day: v.day, therapistId: v.therapist, arrived, left_at }), `บันทึกเวลาแล้ว\n${therapists.find((t) => t.id === v.therapist)?.name ?? row?.name ?? ''} ${shortDate(v.day)} ${time(arrived)}–${left_at == null ? 'ยังไม่ออก' : time(left_at)}`);
  };
  return (
    <Modal sub={row ? `แก้เวลา • ${shortDate(row.day)}` : 'ใช้เมื่อลืมตอกบัตร'} title={row ? `${row.name} (${row.nick})` : 'เพิ่มเวลา'} size="s" foot={<Button type="submit" form="time" variant="primary" icon="save" className="w-full">บันทึก</Button>}>
      <form id="time" onSubmit={submit} className="flex flex-col gap-4">
        {!row && <><Field label="หมอนวด" required><Select {...f.bind('therapist')} options={therapists.map((t): Option => [t.id, `${t.name} (${t.nick})`])} /></Field><Field label="วันที่" required><input {...f.bind('day')} type="date" max={today} required /></Field></>}
        <TimeField label="เข้างาน" required value={arrived} onChange={setArrived} step={1} start={OPEN} />
        <TimeField label="ออกงาน" value={left_at} onChange={setLeft} step={1} start={CLOSE} onClear={() => setLeft(null)} />
      </form>
      <p className="mut">ประวัติการทำงานจะบันทึกเวลาเดิมและเวลาใหม่ไว้</p>
    </Modal>
  );
}
