// The activity feed (SPEC: every write records who did it). Pure: shapes raw activity documents
// and decides what can be restored; it never reads the clock or the store.
import type { Portfolio } from '../portfolio';

export type ActivitySubject = { kind: 'payment' | 'charge' | 'lease'; id: string };

export type ActivityEvent = {
  id: string;
  type: string;
  /** uid of the landlord who did it. */
  by: string;
  /** Server time in ms; null while the write has not reached the server yet. */
  atMs: number | null;
  subject: ActivitySubject | null;
  amount: number | null;
};

const SUBJECT_FIELDS: Array<[ActivitySubject['kind'], string]> = [['payment', 'paymentId'], ['charge', 'chargeId'], ['lease', 'leaseId']];

export function toActivityEvent(raw: Record<string, unknown>): ActivityEvent {
  const at = raw.at as { toMillis?: () => number } | null | undefined;
  let subject: ActivitySubject | null = null;
  if (raw.type === 'recordRestored') {
    subject = { kind: raw.kind as ActivitySubject['kind'], id: raw.recordId as string };
  } else {
    for (const [kind, field] of SUBJECT_FIELDS) {
      if (typeof raw[field] === 'string') { subject = { kind, id: raw[field] as string }; break; }
    }
  }
  return {
    id: raw.id as string,
    type: raw.type as string,
    by: raw.by as string,
    atMs: typeof at?.toMillis === 'function' ? at.toMillis() : null,
    subject,
    amount: typeof raw.amount === 'number' ? raw.amount : null,
  };
}

/** Newest first. A local write still waiting for its server time is the newest thing there is. */
export function orderFeed(events: ActivityEvent[]): ActivityEvent[] {
  const key = (e: ActivityEvent) => e.atMs ?? Number.POSITIVE_INFINITY;
  return [...events].sort((a, b) => key(b) - key(a) || (a.id < b.id ? 1 : -1));
}

const DELETION_KIND: Record<string, ActivitySubject['kind']> = { paymentDeleted: 'payment', chargeDeleted: 'charge', leaseDeleted: 'lease' };
const COLLECTION = { payment: 'payments', charge: 'charges', lease: 'leases' } as const;

/**
 * What restoring from this event would bring back: only a deletion event, only while the record is
 * still deleted, and only the latest deletion of it (`feed` is newest first).
 */
export function restorableTarget(event: ActivityEvent, portfolio: Portfolio, feed: ActivityEvent[]): ActivitySubject | null {
  const kind = DELETION_KIND[event.type];
  if (!kind || !event.subject) return null;
  const { id } = event.subject;
  const record = (portfolio[COLLECTION[kind]] as Array<{ id: string; deleted: boolean }>).find((r) => r.id === id);
  if (!record?.deleted) return null;
  const latest = feed.find((e) => DELETION_KIND[e.type] === kind && e.subject?.id === id);
  return latest?.id === event.id ? { kind, id } : null;
}
