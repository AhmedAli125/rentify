// The English catalog. Every user-facing string lives in a catalog; components hold none.
// Keys are the source of truth for the `StringKey` type. Add `ur.ts` here when Urdu ships.
export const en = {
  'app.title': 'Rentify',
  'money.amount': 'Rs {amount}',
  'connection.check': 'Check Firestore connection',
  'connection.working': 'Working...',
  'connection.readBack': 'Read back: {value}',
  'connection.failed': 'Failed: {message}',
  'scaffold.todayLabel': 'Today in Pakistan',
  'scaffold.rentLabel': 'Sample monthly rent',
  'month.1': 'Jan',
  'month.2': 'Feb',
  'month.3': 'Mar',
  'month.4': 'Apr',
  'month.5': 'May',
  'month.6': 'Jun',
  'month.7': 'Jul',
  'month.8': 'Aug',
  'month.9': 'Sep',
  'month.10': 'Oct',
  'month.11': 'Nov',
  'month.12': 'Dec',
} as const;

export type StringKey = keyof typeof en;
