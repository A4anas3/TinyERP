import { schoolApi } from './api';

export const searchService = {
  search: (q, signal) =>
    schoolApi.get('/api/v1/search', { q }, signal),
};
