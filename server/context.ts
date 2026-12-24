import type { FastifyBaseLogger, FastifyInstance, FastifyRequest, RawReplyDefaultExpression, RawRequestDefaultExpression, RawServerDefault } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import type { Clock } from './lib/dates.ts';
import type { Db } from './lib/db.ts';
import type { Images } from './services/images.ts';
import type { Store } from './services/store.ts';

export interface SessionUser { id: string; username: string; name: string; role: string }
declare module 'fastify' {
  interface FastifyRequest { user: SessionUser }
}

export type App = FastifyInstance<RawServerDefault, RawRequestDefaultExpression, RawReplyDefaultExpression, FastifyBaseLogger, TypeBoxTypeProvider>;
type Guard = (req: FastifyRequest) => Promise<void>;
/** สิ่งที่ทุกกลุ่ม route ใช้ร่วมกัน */
export interface Context { db: Db; clock: Clock; store: Store; images: Images; secure: boolean; auth: Guard; owner: Guard }
