import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDebounced } from './useDebounced';

/** คำค้นที่ไม่หายเมื่อรีเฟรช เก็บใน history state ไม่ใช่ URL เพราะอาจเป็นชื่อหรือเบอร์ลูกค้า */
export function useSearchText() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const kept = (state as { text?: string } | null)?.text ?? '';
  const [text, setText] = useState(kept);
  const settled = useDebounced(text);
  useEffect(() => { if (kept !== settled) navigate({ pathname, search }, { replace: true, state: { text: settled } }); }, [kept, settled, pathname, search, navigate]);
  return [text, setText] as const;
}
