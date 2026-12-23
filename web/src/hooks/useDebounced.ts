import { useEffect, useState } from 'react';

export function useDebounced<T>(value: T, ms = 250) {
  const [slow, setSlow] = useState(value);
  useEffect(() => { const t = setTimeout(() => setSlow(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return slow;
}
