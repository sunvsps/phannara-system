import { useQuery } from '@tanstack/react-query';
import { LoadState } from '../../components/LoadState';
import { Button, Heading, Pill } from '../../components/ui';
import { useDialog } from '../../context/DialogContext';
import { ProgramDialog } from '../../features/programs/ProgramDialog';
import { useAction } from '../../hooks/useAction';
import { api, get } from '../../lib/api';
import { KIND_LABEL } from '../../lib/constants';
import { baht } from '../../lib/format';
import { splitName } from '../../lib/jobs';
import type { Kind, Program } from '../../types';

export default function ProgramsPage() {
  const q = useQuery({ queryKey: ['programs'], queryFn: () => get<{ programs: Program[] }>('/programs') });
  const { open } = useDialog();
  if (!q.data) return <LoadState query={q} />;
  const { programs } = q.data;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><Heading icon="spa" title="โปรแกรมนวดและราคา • Service Menu" sub="แก้แล้วใช้กับคิวที่ลงใหม่ทันที คิวที่ลงไว้แล้วใช้ราคาเดิม" /><Button variant="primary" icon="add" onClick={() => open(<ProgramDialog />)}>เพิ่มโปรแกรม</Button></div>
      {(Object.keys(KIND_LABEL) as Kind[]).map((k) => {
        const list = programs.filter((p) => p.kind === k);
        return list.length > 0 && <section key={k} className="card overflow-hidden"><h3 className="thead p-3 px-4">{KIND_LABEL[k]}</h3><div className="rows">{list.map((p) => <ProgramRow key={p.id} program={p} />)}</div></section>;
      })}
    </>
  );
}

function ProgramRow({ program: p }: { program: Program }) {
  const { open } = useDialog();
  const act = useAction();
  const { thai, english } = splitName(p.name);
  return (
    <article aria-label={thai} className={`p-4 grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] gap-3 items-center ${p.active ? '' : 'bg-surface-container-low'}`}>
      <div><div className="flex flex-wrap items-center gap-2"><b className="text-title-md text-primary">{thai}</b>{!p.active && <Pill tone="off">ปิดขายอยู่</Pill>}</div><span className="mut">{english}</span></div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">{p.options.map((o) => <div key={o.minutes} className="rounded border border-outline-variant bg-surface px-3 py-1.5"><span className="mut block">{o.minutes} นาที</span><b className="num">{baht(o.price)}</b></div>)}</div>
      <div className="flex gap-2 max-md:[&>*]:flex-1"><Button variant="gold" icon="edit" aria-label={`แก้ไข ${thai}`} onClick={() => open(<ProgramDialog program={p} />)}>แก้ไข</Button><Button aria-label={`${p.active ? 'ปิดขาย' : 'เปิดขาย'} ${thai}`} onClick={() => act(() => api('PUT', `/programs/${p.id}/active`, { active: !p.active }), p.active ? `ปิดขาย ${thai} แล้ว` : `เปิดขาย ${thai} แล้ว`)}>{p.active ? 'ปิดขาย' : 'เปิดขาย'}</Button></div>
    </article>
  );
}
