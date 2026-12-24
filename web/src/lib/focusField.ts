/** พาไปช่องที่ต้องแก้ในหน้าต่างที่เปิดอยู่ และตีกรอบแดงไว้จนกว่าจะเริ่มแก้ field = name หรือ data-field ของช่อง */
export function focusField(field: string) {
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
  const el = dialog?.querySelector<HTMLElement>(`[data-field="${field}"], [name="${field}"]`);
  if (!dialog || !el) return;
  const input = el.matches('input, select, textarea, button') ? el : el.querySelector<HTMLElement>('input, select, textarea, button');
  const box = el.closest<HTMLElement>('fieldset, .fld, .amount') ?? el;
  input?.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'center' });
  box.dataset.invalid = '';
  const once = new AbortController();
  for (const type of ['input', 'pointerdown', 'keydown']) dialog.addEventListener(type, () => { delete box.dataset.invalid; once.abort(); }, { signal: once.signal });
}
