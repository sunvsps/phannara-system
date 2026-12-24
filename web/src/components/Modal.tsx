import { useEffect, useRef, type ReactNode } from 'react';
import { useDialog } from '../context/DialogContext';
import { useNotice } from '../context/NoticeContext';
import { Button, Icon } from './ui';

interface ModalProps { title: string; sub?: string; size?: 's' | 'l'; head?: ReactNode; foot?: ReactNode; children: ReactNode }

/** พิมพ์หรือติ๊กแล้วถือว่ามีข้อมูลค้าง ส่วนตัวเลือกที่แตะครั้งเดียว (radio, select) เลือกใหม่ได้ทันที ไม่ต้องถาม */
const isTyped = (el: EventTarget) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== 'radio');

export function Modal({ title, sub, size, head, foot, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const { leave, stay, close, asking, touch } = useDialog();
  const { notices, clear } = useNotice();
  const error = notices.findLast((n) => n.tone === 'bad');
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); d.focus(); } }, []);
  return (
    <dialog ref={ref} tabIndex={-1} className={size} aria-label={title} onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); if (asking) stay(); else leave(); }}
      // กด Esc ซ้ำ เบราว์เซอร์อาจปิดหน้าต่างเองโดยไม่ถาม ให้เปิดกลับมา ข้อมูลยังอยู่
      onClose={(e) => { if (e.target === e.currentTarget) e.currentTarget.showModal(); }}
      onInput={(e) => { if (isTyped(e.target)) touch(); if (error) clear('bad'); }}>
      <div className="sticky top-0 z-10 bg-primary text-on-primary border-b border-shining-gold px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">{sub && <p className="text-label-sm text-on-primary/85">{sub}</p>}<h2 className="font-headline text-headline-md max-sm:text-[20px] max-sm:leading-7 break-words">{title}</h2></div>
        <div className="flex items-center gap-2 shrink-0">{head}<button type="button" onClick={leave} aria-label="ปิด" className="w-11 h-11 rounded-full border border-shining-gold inline-flex items-center justify-center hover:bg-secondary"><Icon name="close" /></button></div>
      </div>
      <div className="p-4 sm:p-6 flex flex-col gap-4">{children}</div>
      <div className="sticky bottom-0 z-[5] bg-surface">
        <p role="alert" className="derr bad">{error?.text}</p>
        {asking && <div role="alertdialog" aria-label="ข้อมูลยังไม่ได้บันทึก" className="border-t border-shining-gold bg-secondary-container px-4 sm:px-6 py-3 flex flex-wrap items-center gap-2 justify-end">
          <p className="text-title-md flex-1 min-w-[200px]">ยังไม่ได้บันทึก ทิ้งข้อมูลที่กรอกไว้ไหม</p>
          <Button variant="danger" onClick={close}>ทิ้งข้อมูล</Button><Button variant="primary" autoFocus onClick={stay}>กรอกต่อ</Button></div>}
        {foot && !asking && <div className="border-t border-outline-variant px-4 sm:px-6 py-3 flex flex-wrap gap-2 justify-end">{foot}</div>}
      </div>
    </dialog>
  );
}

/** ปุ่มแก้ไขบนหัวหน้าต่าง บนมือถือเหลือแค่ไอคอน */
export const HeadEditButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <Button icon="edit" aria-label={label} onClick={onClick} className="!bg-secondary !text-on-secondary !border-shining-gold"><span className="max-sm:hidden">{label}</span></Button>
);

interface ConfirmProps { title: string; confirm: string; danger?: boolean; onConfirm: () => void; children: ReactNode }
export function ConfirmDialog({ title, confirm, danger, onConfirm, children }: ConfirmProps) {
  const { close } = useDialog();
  return <Modal title={title} size="s" foot={<><Button onClick={close}>ไม่ทำ</Button><Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirm}</Button></>}><div className="text-body-lg">{children}</div></Modal>;
}
