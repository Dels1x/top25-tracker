/**
 * Labels for "YYYY-MM" month strings, in the viewer's locale. Built from the
 * year/month numbers rather than by parsing the string as a date, which would
 * read it as UTC midnight and can show the previous month in a timezone
 * behind UTC.
 */
function monthDate(month: string): Date {
  const [year, m] = month.split("-");
  return new Date(Number(year), Number(m) - 1, 1);
}

/** "Jan 2026" */
export function formatMonthShort(month: string): string {
  return monthDate(month).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

/** "Jan 26" - for axis ticks and other tight spots. */
export function formatMonthCompact(month: string): string {
  return monthDate(month).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
}

/** "January 2026" */
export function formatMonthLong(month: string): string {
  return monthDate(month).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
