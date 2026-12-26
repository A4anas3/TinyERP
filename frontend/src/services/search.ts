import type { SearchResultResponse } from '@/types/shared';
import { schoolApi } from './api';

export const searchService = {
  search: (q: string, signal?: AbortSignal) =>
    schoolApi.get<SearchResultResponse[]>('/api/v1/search', { q }, signal),
};
