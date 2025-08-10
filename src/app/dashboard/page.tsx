'use client';

import React from 'react';
import { withAuth } from '@/components/layout/Layout';
import { 
  DynamicStatsCards as StatsCards,
  DynamicTrendsChart as TrendsChart,
  DynamicRealtimeMetrics as RealtimeMetrics
} from '@/lib/dynamic-imports';
import { useDashboardData } from '@/hooks/useDashboardData';

function DashboardPage() {
  const { stats, isLoading, error, refresh, lastUpdated } = useDashboardData();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            Welcome to your QR Admin Panel dashboard
          </p>
        </div>
        <button
          onClick={() => refresh()}
          disabled={isLoading}
          className="btn-secondary"
          title="Refresh dashboard data"
        >
          <svg
            className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </button>
      </div>

      {/* Stats Cards */}
      <StatsCards stats={stats} isLoading={isLoading} error={error} onRetry={refresh} />

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Charts Section */}
        <div className="lg:col-span-2">
          <TrendsChart
            weeklyTrends={stats?.weekly_trends || []}
            monthlyTrends={stats?.monthly_trends || []}
            isLoading={isLoading}
            error={error}
          />
        </div>

        {/* Real-time Metrics Sidebar */}
        <div className="lg:col-span-1">
          <RealtimeMetrics
            stats={stats}
            isLoading={isLoading}
            error={error}
            lastUpdated={lastUpdated}
          />
        </div>
      </div>
    </div>
  );
}

export default withAuth(DashboardPage);