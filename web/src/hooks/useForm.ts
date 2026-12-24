import { useState, type ChangeEvent } from 'react';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/** ฟอร์มที่ทุกช่องเก็บเป็นข้อความ แปลงชนิดตอนส่ง */
export function useForm<T extends Record<string, string | boolean>>(initial: T) {
  const [values, setValues] = useState(initial);
  const set = (patch: Partial<T>) => setValues((v) => ({ ...v, ...patch }));
  return {
    values, set,
    /** ปิดการเติมอัตโนมัติ ไม่ให้ชื่อหรือเบอร์ของพนักงานไปลงในฟอร์มลูกค้า */
    bind: (name: keyof T & string) => ({ name, autoComplete: 'off', value: values[name] as string, onChange: (e: ChangeEvent<Field>) => set({ [name]: e.target.value } as Partial<T>) }),
    check: (name: keyof T & string) => ({ name, checked: Boolean(values[name]), onChange: (e: ChangeEvent<HTMLInputElement>) => set({ [name]: e.target.checked } as Partial<T>) }),
  };
}
