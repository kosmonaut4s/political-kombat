const ZONED = /(?:Z|[+-]\d\d:?\d\d)$/i;

/** A stored time as a `datetime-local` field shows it. What has no zone was saved by an older version; the server has always read it as UTC. */
export function toLocal(stored: string): string {
  const at = Date.parse(ZONED.test(stored) ? stored : `${stored}Z`);
  return Number.isFinite(at) ? new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '';
}
/** What was entered in such a field, for storing. */
export function toUtc(entered: string): string {
  const at = Date.parse(entered);
  return Number.isFinite(at) ? new Date(at).toISOString() : '';
}
