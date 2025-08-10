'use client';

import useSWR from 'swr';
import { DashboardStats } from '@/types/database';
import { ApiResponse } from '@/types/database';

// Fetcher function for SWR
const fetcher = async (url: string): Promise<DashboardStats> => {
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  
  const data: ApiResponse<DashboardStats> = await response.json();
  
  if (!data.success) {
    throw new Error(data.error || 'Failed to fetch dashboard data');
  }
  
  return data.data!;
};

export function useDashboardData(refreshInterval: number = 30000) {
  const { data, error, isLoading, mutate } = useSWR<DashboardStats>(
    '/api/dashboard/stats?include_trends=true',
    fetcher,
    {
      refreshInterval, // Refresh every 30 seconds by default
      revalidateOnFocus: true,
      revalidateOnReconnect: true,
      dedupingInterval: 10000, // Dedupe requests within 10 seconds
      errorRetryCount: 3,
      errorRetryInterval: 5000,
      onError: (error) => {
        console.error('Dashboard data fetch error:', error);
      }
    }
  );

  return {
    stats: data,
    isLoading,
    error: error?.message || null,
    refresh: mutate,
    lastUpdated: data ? new Date() : null
  };
}