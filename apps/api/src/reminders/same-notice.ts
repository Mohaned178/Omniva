/** What tells one due notice of a record from another: its Key date, occurrence and lead time. */
export interface NoticeOfRecord {
  readonly fieldKey: string;
  readonly occursOn: Date;
  readonly daysBefore: number;
}

/** Whether two describe the same due notice of one record. */
export function isSameNotice(a: NoticeOfRecord, b: NoticeOfRecord): boolean {
  return (
    a.fieldKey === b.fieldKey &&
    a.occursOn.getTime() === b.occursOn.getTime() &&
    a.daysBefore === b.daysBefore
  );
}
