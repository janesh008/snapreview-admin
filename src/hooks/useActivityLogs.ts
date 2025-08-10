'use client';

import { useState, useEffect, useCallback } from 'react';
import { ActivityLog, PaginatedApiResponse } from '@/types/database';

interface ActivityLogWithUser extends ActivityLog {
  user_name: string;
}

interface UseActivityLogsOptions {
  user_id?: string;
  action?: string;
  resource_type?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}

export function useActivityLogs(options: UseActivityLogsOptions = {}) {
  const [logs, setLogs] = useState<ActivityLogWithUser[]>([]);
  const [pagination, setPagination] = useState<PaginatedApiResponse['pagination'] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildQueryString = useCallback((opts: UseActivityLogsOptions) => {
    const params = new URLSearchParams();
    
    Object.entries(opts).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, String(value));
      }
    });

    return params.toString();
  }, []);

  const fetchActivityLogs = useCallback(async (opts: UseActivityLogsOptions = {}) => {
    setIsLoading(true);
    setError(null);

    try {
      const queryString = buildQueryString({ page: 1, limit: 20, ...opts });
      const response = await fetch(`/api/users/activity?${queryString}`);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data: PaginatedApiResponse<ActivityLogWithUser> = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch activity logs');
      }
      
      setLogs(data.data || []);
      setPagination(data.pagination || null);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch activity logs';
      setError(errorMessage);
      console.error('Fetch activity logs error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [buildQueryString]);

  const getUserActivitySummary = useCallback(async (userId: string, days: number = 30) => {
    setError(null);

    try {
      const response = await fetch(`/api/users/activity/summary?user_id=${userId}&days=${days}`);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch activity summary');
      }
      
      return data.data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch activity summary';
      setError(errorMessage);
      throw err;
    }
  }, []);

  const refresh = useCallback(() => {
    fetchActivityLogs(options);
  }, [fetchActivityLogs, options]);

  // Fetch activity logs when options change
  useEffect(() => {
    fetchActivityLogs(options);
  }, [fetchActivityLogs, options]);

  return {
    logs,
    pagination,
    isLoading,
    error,
    getUserActivitySummary,
    refresh,
  };
}