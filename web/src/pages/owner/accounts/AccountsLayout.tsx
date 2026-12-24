import { Suspense } from 'react';
import { NavLink, Outlet, useSearchParams } from 'react-router-dom';
import { Loading } from '../../../components/LoadState';
import { Icon } from '../../../components/ui';

const TABS = [['today', 'today', 'วันนี้'], ['close', 'lock', 'ปิดยอด'], ['history', 'bar_chart', 'สรุปกำไร'], ['reports', 'table_view', 'รายงาน / Excel']];

export default function AccountsLayout() {
  const day = useSearchParams()[0].get('day');
  return (
    <>
      <nav className="grid grid-cols-4 gap-1.5 sm:gap-2 sm:max-w-[720px]" aria-label="หน้าบัญชี">{TABS.map(([path, icon, label]) => <NavLink key={path} to={`${path}${day ? `?day=${day}` : ''}`} className={({ isActive }) => `btn max-sm:flex-col max-sm:!gap-0.5 max-sm:!px-1 ${isActive ? 'on' : ''}`}><Icon name={icon} />{label}</NavLink>)}</nav>
      <Suspense fallback={<Loading />}><Outlet /></Suspense>
    </>
  );
}
