import { Suspense, useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Loading } from '../components/LoadState';
import { Button, Icon } from '../components/ui';
import { DialogHost, useDialog } from '../context/DialogContext';
import { DayProvider, useDay } from '../context/DayContext';
import { baseOf, useIsOwner, useSession } from '../context/SessionContext';
import { ClosingDraftProvider } from '../features/money/ClosingDraft';
import { formatDate, time } from '../lib/format';
import type { Role } from '../types';

interface MenuItem { path: string; icon: string; label: string; short: string; title?: string }
const QUEUE: MenuItem = { path: 'queue', icon: 'format_list_numbered', label: 'คิวหมอนวด', short: 'คิว' };
const BEDS: MenuItem = { path: 'beds', icon: 'bed', label: 'ตารางเตียง / เก้าอี้', short: 'เตียง' };
const CUSTOMERS: MenuItem = { path: 'customers', icon: 'person_search', label: 'รายชื่อลูกค้า', short: 'ลูกค้า' };
const MENU: Record<Role, MenuItem[]> = {
  owner: [
    { path: 'accounts', icon: 'payments', label: 'บัญชีร้าน', short: 'บัญชี' }, QUEUE, BEDS,
    { path: 'courses', icon: 'card_membership', label: 'คอร์ส & โปรโมชั่น', short: 'คอร์ส', title: 'จัดการคอร์ส & โปรโมชั่น' }, CUSTOMERS,
    { path: 'staff', icon: 'groups', label: 'รายชื่อพนักงาน', short: 'พนักงาน' },
    { path: 'activity', icon: 'history', label: 'ประวัติการทำงาน', short: 'ประวัติ' },
  ],
  reception: [QUEUE, BEDS, { path: 'payments', icon: 'payments', label: 'เก็บเงิน', short: 'เก็บเงิน' }, CUSTOMERS],
};

export const AppLayout = () => <DayProvider><ClosingDraftProvider><Shell /></ClosingDraftProvider></DayProvider>;

function Shell() {
  const { me } = useSession();
  const { pathname } = useLocation();
  const menu = MENU[me!.role], base = baseOf(me!);
  const page = menu.find((m) => pathname.startsWith(`${base}/${m.path}`)) ?? menu[0];
  const title = page.title ?? page.label;
  useEffect(() => { document.title = `${title} | Phannara Massage`; }, [title]);
  const { close } = useDialog();
  // เปลี่ยนหน้า (รวมถึงปุ่มย้อนกลับ) แล้วหน้าต่างเดิมต้องไม่ค้างอยู่
  useEffect(() => { scrollTo(0, 0); close(); }, [pathname, close]);
  return (
    <>
      <Header title={title} />
      <div className="wrap py-4 md:py-6 max-md:pb-28 flex flex-col gap-4 md:gap-6">
        <nav className="hidden md:flex flex-wrap gap-2" aria-label="เมนูหลัก">{menu.map((m) => <NavLink key={m.path} to={`${base}/${m.path}`} className={({ isActive }) => `tab ${isActive ? 'on' : ''}`}><Icon name={m.icon} />{m.label}</NavLink>)}</nav>
        <main className="flex flex-col gap-4 md:gap-6 min-w-0"><Suspense fallback={<Loading />}><Outlet /></Suspense></main>
      </div>
      <nav className="nav" aria-label="เมนูหลัก (มือถือ)">{menu.map((m) => <NavLink key={m.path} to={`${base}/${m.path}`} className={({ isActive }) => (isActive ? 'on' : '')}><Icon name={m.icon} />{m.short}</NavLink>)}</nav>
      <DialogHost />
    </>
  );
}

function Header({ title }: { title: string }) {
  const { me, logout } = useSession();
  const owner = useIsOwner();
  const d = useDay();
  return (
    <header className="border-b border-outline-variant bg-surface-container-low"><div className="wrap py-3 md:py-6 grid md:grid-cols-12 gap-4 items-center">
      <div className="md:col-span-8 lg:col-span-7 flex flex-col gap-1.5 md:gap-2 min-w-0">
        <div className="flex items-center justify-between gap-2"><span className="inline-flex items-center gap-1.5 px-3 md:px-4 py-1 rounded-full bg-primary text-on-primary border border-shining-gold text-label-sm min-w-0"><Icon name="admin_panel_settings" className="text-shining-gold" /><span className="truncate">{owner ? 'เจ้าของร้าน' : 'Reception'} • {me!.name || me!.username}</span></span><Button small icon="logout" onClick={logout}>ออกจากระบบ</Button></div>
        <h1 className="font-headline text-headline-sm md:text-headline-lg text-primary">{title}</h1>
        <div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-secondary-container text-on-secondary-container border border-shining-gold num"><Icon name="schedule" />{time(d.clock)} น.</span><span className="text-on-surface-variant">{formatDate(d.today)}<span className="max-sm:hidden"> • เปิด 11:00–21:00 น.</span></span></div>
      </div>
      <div className="hidden md:block md:col-span-4 lg:col-span-5 rounded-lg overflow-hidden border border-outline-variant bg-surface p-1"><img src="/header.jpg" alt="ภาพวาดริมแม่น้ำปิง" className="w-full h-32 object-cover rounded" /></div>
    </div></header>
  );
}
