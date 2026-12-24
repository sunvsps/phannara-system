import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Button, Field } from '../components/ui';
import { baseOf, homeOf, useSession } from '../context/SessionContext';
import { useForm } from '../hooks/useForm';
import { messageOf } from '../lib/api';

export default function LoginPage() {
  const { me, login } = useSession();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const f = useForm({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // กลับไปหน้าที่ตั้งใจเปิด ถ้าเป็นหน้าของบทบาทนี้หรือคู่มือ
  if (me) return <Navigate to={from?.startsWith(baseOf(me)) || from?.startsWith('/how-to-') ? from : homeOf(me)} replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try { await login(f.values.username, f.values.password); } catch (err) { setError(messageOf(err)); setBusy(false); }
  };
  return (
    <main className="min-h-dvh grid place-items-center p-4 bg-surface-container-low">
      <form onSubmit={submit} className="w-full max-w-[420px] rounded-lg border-2 border-shining-gold bg-surface overflow-hidden"><img src="/header.jpg" alt="" className="w-full h-32 object-cover" />
        <div className="p-6 flex flex-col gap-4"><div><h1 className="font-headline text-headline-lg text-primary">Phannara Massage</h1><p className="text-on-surface-variant">เข้าสู่ระบบหลังร้าน</p></div>
          <Field label="ชื่อผู้ใช้"><input {...f.bind('username')} autoComplete="username" autoCapitalize="none" required /></Field>
          <Field label="รหัสผ่าน"><input {...f.bind('password')} type="password" autoComplete="current-password" required /></Field>
          <p className="text-error text-label-lg empty:hidden" role="alert">{error}</p><Button type="submit" variant="primary" icon="login" disabled={busy}>เข้าสู่ระบบ</Button></div></form>
    </main>
  );
}
