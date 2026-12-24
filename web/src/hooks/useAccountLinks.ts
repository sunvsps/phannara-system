import { useNavigate } from 'react-router-dom';

/** ไปหน้าบัญชีของวันหรือขั้นตอนที่ระบุ */
export function useAccountLinks() {
  const go = useNavigate();
  return {
    toDay: (day: string) => go(`/owner/accounts/today?day=${day}`),
    toClose: (day: string | null, step?: number) => go(`/owner/accounts/close?${new URLSearchParams({ ...(day && { day }), ...(step != null && { step: String(step) }) })}`),
  };
}
