import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDay } from '../context/DayContext';
import { get } from '../lib/api';
import type { Accounts } from '../types';

/** บัญชีของวันที่กำลังดู */
export function useAccounts() {
  const { day } = useDay();
  return useQuery({ queryKey: ['accounts', day], queryFn: () => get<Accounts>(`/accounts?day=${day}`), placeholderData: keepPreviousData });
}
