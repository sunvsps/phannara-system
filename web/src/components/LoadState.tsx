import type { UseQueryResult } from '@tanstack/react-query';
import { messageOf } from '../lib/api';
import { Button } from './ui';

export const Loading = () => <p role="status" className="p-6 text-center text-on-surface-variant">กำลังโหลด</p>;

/** แสดงระหว่างรอข้อมูลครั้งแรก หรือเมื่อโหลดไม่สำเร็จ */
export const LoadState = ({ query }: { query: Pick<UseQueryResult, 'error' | 'refetch'> }) => (query.error
  ? <div role="alert" className="card p-6 text-center flex flex-col items-center gap-3"><p>{messageOf(query.error)}</p><Button icon="refresh" onClick={() => query.refetch()}>ลองใหม่</Button></div>
  : <Loading />);
