import {
  useQuery, UseQueryResult,
} from '@tanstack/react-query';
import { calendarKey } from '@/features/routines/hooks/keys';
import { api } from '@/lib/api/client';
import {
  type Completion, monthQueryRange,
} from '../month-grid';

/** What the household did in a month, `YYYY-MM`, on the routines shown in the calendar. */
export function useCompletions (householdId: number | null, month: string): UseQueryResult<Completion[]> {
  return useQuery({
    queryKey: calendarKey(householdId ?? -1, month),
    enabled: householdId !== null,
    queryFn: async () => {
      const { data } = await api.GET('/api/households/{householdId}/completions', {
        params: {
          path: { householdId: householdId ?? -1 },
          query: monthQueryRange(month),
        },
      });

      if (!data) {
        throw new Error('Completions could not be loaded');
      }

      return data;
    },
  });
}
