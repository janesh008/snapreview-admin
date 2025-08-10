'use client';

import React from 'react';
import { DashboardStats } from '@/types/database';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';

interface RealtimeMetricsProps {
  stats: DashboardStats | undefined;
  isLoading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

export function RealtimeMetrics({ stats, isLoading, error, lastUpdated }: RealtimeMetricsProps) {
  if (error) {
    return (
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Real-time Activity
        </h2>
        <div className="text-center py-8">
          <p className="text-red-600 dark:text-red-400">Error loading activity: {error}</p>
        </div>
      </div>
    );
  }

  // Calculate activity indicators
  const activityData = [
    {
      title: 'QR Code Scans Today',
      value: stats?.weekly_trends?.[stats.weekly_trends.length - 1]?.qr_scans || 0,
      change: calculateChange(stats?.weekly_trends, 'qr_scans'),
      icon: '📱'
    },
    {
      title: 'Reviews Today',
      value: stats?.weekly_trends?.[stats.weekly_trends.length - 1]?.reviews || 0,
      change: calculateChange(stats?.weekly_trends, 'reviews'),
      icon: '⭐'
    },
    {
      title: 'New Customers Today',
      value: stats?.weekly_trends?.[stats.weekly_trends.length - 1]?.new_customers || 0,
      change: calculateChange(stats?.weekly_trends, 'new_customers'),
      icon: '👥'
    }
  ];

  return (
    <div className="card p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
          Real-time Activity
        </h2>
        <div className="flex items-center space-x-2">
          {isLoading && <LoadingSpinner size="sm" />}
          <div className="flex items-center space-x-1">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {lastUpdated ? `Updated ${formatTimeAgo(lastUpdated)}` : 'Loading...'}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {activityData.map((activity, index) => (
          <div key={activity.title} className="flex items-center justify-between py-3 border-b border-gray-200 dark:border-dark-700 last:border-b-0">
            <div className="flex items-center space-x-3">
              <span className="text-2xl">{activity.icon}</span>
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">
                  {activity.title}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Last 24 hours
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-gray-900 dark:text-white">
                {isLoading ? (
                  <span className="animate-pulse bg-gray-200 dark:bg-gray-700 rounded h-6 w-12 inline-block"></span>
                ) : (
                  activity.value.toLocaleString()
                )}
              </p>
              {!isLoading && activity.change !== null && (
                <p className={`text-xs font-medium ${
                  activity.change > 0 
                    ? 'text-green-600 dark:text-green-400' 
                    : activity.change < 0 
                    ? 'text-red-600 dark:text-red-400' 
                    : 'text-gray-500 dark:text-gray-400'
                }`}>
                  {activity.change > 0 ? '+' : ''}{activity.change}% vs yesterday
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* System Status */}
      <div className="mt-6 pt-4 border-t border-gray-200 dark:border-dark-700">
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600 dark:text-gray-400">System Status</span>
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 bg-green-500 rounded-full"></div>
            <span className="text-sm text-green-600 dark:text-green-400 font-medium">
              All systems operational
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper function to calculate percentage change
function calculateChange(trends: any[] | undefined, key: string): number | null {
  if (!trends || trends.length < 2) return null;
  
  const today = trends[trends.length - 1]?.[key] || 0;
  const yesterday = trends[trends.length - 2]?.[key] || 0;
  
  if (yesterday === 0) return today > 0 ? 100 : 0;
  
  return Math.round(((today - yesterday) / yesterday) * 100);
}

// Helper function to format time ago
function formatTimeAgo(date: Date): string {
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  
  if (diffInSeconds < 60) return 'just now';
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
  
  return date.toLocaleDateString();
}