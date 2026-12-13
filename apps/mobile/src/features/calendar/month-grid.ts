import type { Schemas } from '@pethouse/api-client';
import { dayInZone } from '@/features/today/today-groups';

export type Completion = Schemas['HouseholdOccurrenceResponseDto'];

const DAY_MS = 86_400_000;

const pad = (value: number): string => String(value).padStart(2, '0');

function parts (month: string): { year: number;
  month: number } {
  const [year, monthNumber] = month.split('-').map(Number);

  return {
    year: year ?? 1970,
    month: monthNumber ?? 1,
  };
}

/** The month, `YYYY-MM`, of a `YYYY-MM-DD` day. */
export function monthOf (day: string): string {
  return day.slice(0, 7);
}

/** The month `delta` months away, across years. */
export function shiftMonth (month: string, delta: number): string {
  const { year, month: monthNumber } = parts(month);
  const shifted = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));

  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}`;
}

/**
 * The month as weeks starting on Monday, each day `YYYY-MM-DD`; null pads the first and last
 * weeks to seven days.
 */
export function monthWeeks (month: string): (string | null)[][] {
  const { year, month: monthNumber } = parts(month);
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length }, (_, index) => `${month}-${pad(index + 1)}`),
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/**
 * The instants to ask the API for: the month in UTC with a day on each side, so whatever the
 * household's zone its whole month is covered. `groupByDay` drops what falls outside it.
 */
export function monthQueryRange (month: string): { from: string;
  to: string } {
  const { year, month: monthNumber } = parts(month);

  return {
    from: new Date(Date.UTC(year, monthNumber - 1, 1) - DAY_MS).toISOString(),
    to: new Date(Date.UTC(year, monthNumber, 1) + DAY_MS).toISOString(),
  };
}

/** The completions of the month by the household's day they were done on, in completion order. */
export function groupByDay (
  completions: readonly Completion[],
  month: string,
  timeZone: string,
): Map<string, Completion[]> {
  const days = new Map<string, Completion[]>();
  const ordered = completions
    .filter((completion) => completion.completedAt !== null)
    .sort((a, b) => (a.completedAt ?? '').localeCompare(b.completedAt ?? ''));

  for (const completion of ordered) {
    const day = dayInZone(new Date(completion.completedAt ?? ''), timeZone);

    if (monthOf(day) === month) {
      days.set(day, [...days.get(day) ?? [], completion]);
    }
  }

  return days;
}
