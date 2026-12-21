// What every command shares (ADR-0004): the context it runs in, the collection helper, and the one
// way an activity record is written, so "every write records who performed it" cannot be forgotten.
import { collection, doc, getFirestore, serverTimestamp, type writeBatch } from '@react-native-firebase/firestore';

export type CommandContext = { portfolioId: string; uid: string };

/** A collection under the portfolio, e.g. `col(ctx, 'payments')`. */
export const col = (ctx: Pick<CommandContext, 'portfolioId'>, name: string) =>
  collection(getFirestore(), `portfolios/${ctx.portfolioId}/${name}`);

type Batch = ReturnType<typeof writeBatch>;

/** Adds the activity record to the caller's batch: who (`by`), when (server time), and what. */
export function logActivity(batch: Batch, ctx: Pick<CommandContext, 'portfolioId' | 'uid'>, event: { type: string } & Record<string, unknown>): void {
  batch.set(doc(col(ctx, 'activity')), { ...event, by: ctx.uid, at: serverTimestamp() });
}
