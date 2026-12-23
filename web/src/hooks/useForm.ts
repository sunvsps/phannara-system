import { useState, type ChangeEvent } from 'react';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/** ฟอร์มที่ทุกช่องเก็บเป็นข้อความ แปลงชนิดตอนส่ง */
export function useForm<T extends Record<string, string | boolean>>(initial: T) {
  const [values, setValues] = useState(initial);
  const set = (patch: Partial<T>) => setValues((v) => ({ ...v, ...patch }));
  return {
    values, set,
    bind: (name: keyof T & string) => ({ name, value: values[name] as string, onChange: (e: ChangeEvent<Field>) => set({ [name]: e.target.value } as Partial<T>) }),
    check: (name: keyof T & string) => ({ name, checked: Boolean(values[name]), onChange: (e: ChangeEvent<HTMLInputElement>) => set({ [name]: e.target.checked } as Partial<T>) }),
  };
}
