// Advance commands (ADR-0004). Receiving the advance is an ordinary payment (paymentCommands, target
// 'advance'); this only records whether it is refundable, which changes no mechanics, only settlement.
import { collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import type { CommandContext } from './rentalCommands';

const col = (ctx: CommandContext, name: string) => collection(getFirestore(), `portfolios/${ctx.portfolioId}/${name}`);

export async function setAdvanceNonRefundable(ctx: CommandContext, leaseId: string, nonRefundable: boolean): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), leaseId), { advanceNonRefundable: nonRefundable });
  batch.set(doc(col(ctx, 'activity')), { type: 'advanceRefundabilityChanged', by: ctx.uid, at: serverTimestamp(), leaseId, nonRefundable });
  await batch.commit();
}
