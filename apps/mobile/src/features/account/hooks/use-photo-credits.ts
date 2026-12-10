import {
  type InfiniteData, useInfiniteQuery, UseInfiniteQueryResult,
} from '@tanstack/react-query';
import type { Schemas } from '@pethouse/api-client';
import { api } from '@/lib/api/client';

export type PhotoCredit = Schemas['PhotoCreditDto'];

export type PhotoCreditPage = Schemas['PhotoCreditPageDto'];

export const PHOTO_CREDITS_PAGE_SIZE = 50;

/** Every catalogue photo and whom it is owed to, by scientific name, a page at a time. */
export function usePhotoCredits (): UseInfiniteQueryResult<InfiniteData<PhotoCreditPage, number>> {
  return useInfiniteQuery({
    queryKey: ['photo-credits'],
    initialPageParam: 1,
    getNextPageParam: (last: PhotoCreditPage) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
    queryFn: async ({ pageParam }) => {
      const { data } = await api.GET('/api/photo-credits', {
        params: {
          query: {
            page: pageParam,
            limit: PHOTO_CREDITS_PAGE_SIZE,
          },
        },
      });

      if (!data) {
        throw new Error('Photo credits could not be loaded');
      }

      return data;
    },
  });
}
