import {
  type Completion, groupByDay, monthOf, monthQueryRange, monthWeeks, shiftMonth,
} from './month-grid';

function completion (id: number, completedAt: string | null): Completion {
  return {
    id,
    routine: {
      id: 1,
      name: 'Water change',
    },
    tank: {
      id: 2,
      name: 'Living room',
    },
    scheduledFor: '2026-12-01T09:00:00.000Z',
    status: 'DONE',
    completedAt,
    completedBy: null,
  };
}

describe('month grid', () => {
  it('lays a month out in weeks starting on Monday', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const weeks = monthWeeks('2026-12');

    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([
      null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
    ]);
    expect(weeks[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
    // February 2027 starts on a Monday and fills exactly four weeks.
    expect(monthWeeks('2027-02')).toHaveLength(4);
    expect(monthWeeks('2027-02')[0]?.[0]).toBe('2027-02-01');
    // A leap February keeps its 29th.
    expect(monthWeeks('2028-02').flat()).toContain('2028-02-29');
  });

  it('moves between months across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
    expect(monthOf('2026-12-13')).toBe('2026-12');
  });

  it('asks for the month with a day of margin on each side', () => {
    expect(monthQueryRange('2026-12')).toEqual({
      from: '2026-11-30T00:00:00.000Z',
      to: '2027-01-02T00:00:00.000Z',
    });
  });

  it('files completions under the household’s day and drops the margins', () => {
    const days = groupByDay([
      completion(1, '2026-12-01T10:00:00.000Z'),
      // 23:30 UTC on 30 November is already 1 December in Paris.
      completion(2, '2026-11-30T23:30:00.000Z'),
      // 22:30 UTC on 31 December is still December in Paris; an hour later it is not.
      completion(3, '2026-12-31T22:30:00.000Z'),
      completion(4, '2026-12-31T23:30:00.000Z'),
      completion(5, null),
    ], '2026-12', 'Europe/Paris');

    expect([...days.keys()]).toEqual(['2026-12-01', '2026-12-31']);
    expect(days.get('2026-12-01')?.map((row) => row.id)).toEqual([2, 1]);
    expect(days.get('2026-12-31')?.map((row) => row.id)).toEqual([3]);
  });
});
