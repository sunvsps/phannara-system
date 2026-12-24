import { Suspense, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Alerts } from '../components/Alerts';
import { ErrorBoundary } from '../components/ErrorBoundary';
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
const BEDS: MenuItem = { path: 'beds', icon: 'bed', label: 'ตารางเตียง', short: 'เตียง', title: 'ตารางเตียง / เก้าอี้' };
const TIMECARD: MenuItem = { path: 'timecard', icon: 'badge', label: 'ตอกบัตร', short: 'ตอกบัตร', title: 'ตอกบัตรเข้า-ออกงาน' };
const COURSES: MenuItem = { path: 'courses', icon: 'card_membership', label: 'คอร์ส & โปรโมชั่น', short: 'คอร์ส' };
const CUSTOMERS: MenuItem = { path: 'customers', icon: 'person_search', label: 'รายชื่อลูกค้า', short: 'ลูกค้า' };
const MENU: Record<Role, MenuItem[]> = {
  owner: [
    { path: 'accounts', icon: 'payments', label: 'บัญชีร้าน', short: 'บัญชี' }, QUEUE, BEDS, TIMECARD,
    { path: 'programs', icon: 'spa', label: 'โปรแกรม & ราคา', short: 'ราคา' },
    { ...COURSES, title: 'จัดการคอร์ส & โปรโมชั่น' }, CUSTOMERS,
    { path: 'staff', icon: 'groups', label: 'รายชื่อพนักงาน', short: 'พนักงาน' },
    { path: 'activity', icon: 'history', label: 'ประวัติการทำงาน', short: 'ประวัติ' },
  ],
  reception: [QUEUE, BEDS, { path: 'payments', icon: 'payments', label: 'เก็บเงิน', short: 'เก็บเงิน' }, TIMECARD, COURSES, CUSTOMERS],
};

const GUIDE_TITLE: Record<string, string> = { '/how-to-owner': 'คู่มือเจ้าของร้าน', '/how-to-reception': 'คู่มือ Reception' };

export const AppLayout = () => <DayProvider><ClosingDraftProvider><Shell /></ClosingDraftProvider></DayProvider>;

function Shell() {
  const { me } = useSession();
  const { pathname } = useLocation();
  const menu = MENU[me!.role], base = baseOf(me!);
  const page = menu.find((m) => pathname.startsWith(`${base}/${m.path}`)) ?? menu[0];
  const title = GUIDE_TITLE[pathname.replace(/\/$/, '')] ?? page.title ?? page.label;
  useEffect(() => { document.title = `${title} | Phannara Massage`; }, [title]);
  // เมนูมือถือมีหลายช่อง เลื่อนให้เห็นช่องที่เปิดอยู่
  const bar = useRef<HTMLElement>(null);
  useEffect(() => { const on = bar.current?.querySelector<HTMLElement>('.on'); if (on) bar.current!.scrollLeft = on.offsetLeft - (bar.current!.clientWidth - on.offsetWidth) / 2; }, [page.path]);
  const { leave } = useDialog();
  // เปลี่ยนหน้า (รวมถึงปุ่มย้อนกลับ) แล้วหน้าต่างเดิมต้องไม่ค้างอยู่ ยกเว้นมีข้อมูลที่กรอกค้างไว้ ให้ถามก่อน
  useEffect(() => { scrollTo(0, 0); leave(); }, [pathname, leave]);
  return (
    <>
      <a href="#main" className="btn sr-only focus:not-sr-only focus:!fixed focus:!z-50 focus:!top-2 focus:!left-2 focus:!px-4 focus:!py-2">ข้ามไปเนื้อหา</a>
      <Header title={title} />
      <div className="wrap py-4 md:py-6 max-md:pb-28 flex flex-col gap-4 md:gap-6">
        <nav className="menu" aria-label="เมนูหลัก">{menu.map((m) => <NavLink key={m.path} to={`${base}/${m.path}`} aria-label={m.label} className={({ isActive }) => (isActive ? 'on' : '')}><Icon name={m.icon} /><span className="lg:hidden">{m.short}</span><span className="max-lg:hidden">{m.label}</span></NavLink>)}</nav>
        <main id="main" tabIndex={-1} className="outline-none flex flex-col gap-4 md:gap-6 min-w-0"><ErrorBoundary resetKey={pathname}><Suspense fallback={<Loading />}><Outlet /></Suspense></ErrorBoundary></main>
      </div>
      <nav ref={bar} className="nav" aria-label="เมนูหลัก (มือถือ)">{menu.map((m) => <NavLink key={m.path} to={`${base}/${m.path}`} className={({ isActive }) => (isActive ? 'on' : '')}><Icon name={m.icon} />{m.short}</NavLink>)}</nav>
      <DialogHost />
      <Alerts />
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
        <div className="flex items-center justify-between gap-2"><span className="inline-flex items-center gap-1.5 px-3 md:px-4 py-1 rounded-full bg-primary text-on-primary border border-shining-gold text-label-sm min-w-0"><Icon name="admin_panel_settings" className="text-shining-gold" /><span className="truncate">{owner ? 'เจ้าของร้าน' : 'Reception'} • {me!.name || me!.username}</span></span><span className="flex gap-1.5 shrink-0"><Link to={`/how-to-${me!.role}`} className="btn sm"><Icon name="menu_book" />คู่มือ</Link><Button small icon="logout" onClick={logout}>ออกจากระบบ</Button></span></div>
        <h1 className="font-headline text-headline-sm md:text-headline-lg text-primary">{title}</h1>
        <div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-secondary-container text-on-secondary-container border border-shining-gold num"><Icon name="schedule" />{time(d.clock)} น.</span><span className="text-on-surface-variant">{formatDate(d.today)}<span className="max-sm:hidden"> • เปิด 11:00–21:00 น.</span></span></div>
      </div>
      <div className="hidden md:block md:col-span-4 lg:col-span-5 rounded-lg overflow-hidden border border-outline-variant bg-surface p-1"><img src="/header.jpg" alt="ภาพวาดริมแม่น้ำปิง" className="w-full h-32 object-cover rounded" /></div>
    </div></header>
  );
}
