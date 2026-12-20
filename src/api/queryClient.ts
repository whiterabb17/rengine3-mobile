import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './client';

/** One client for the app, so sign-out can drop every cached row from outside React. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) =>
        count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});
