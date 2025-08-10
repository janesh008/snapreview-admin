'use client';

import React from 'react';
import { DashboardStats } from '@/types/database';
import { LoadingSpinner, SkeletonStats, ErrorMessage } from '@/components/ui';

interface StatsCardsProps {
  stats: DashboardStats | undefined;
  isLoading: boolean;
  error: string | null;
  onRetry?: () => void;
}

export function StatsCards({ stats, isLoading, error, onRetry }: StatsCardsProps) {
  if (isLoading) {
    return <SkeletonStats count={4} />;
  }

  if (error) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="col-span-full">
          <ErrorMessage 
            title="Failed to load dashboard statistics"
            message={error}
            onRetry={onRetry}
          />
        </div>
      </div>
    );
  }

  const statsData = [
    {
      title: 'Total Customers',
      value: stats?.total_customers || 0,
      icon: 'C',
      color: 'primary',
      bgColor: 'bg-primary-100 dark:bg-primary-900',
      textColor: 'text-primary-600 dark:text-primary-400'
    },
    {
      title: 'QR Codes',
      value: stats?.total_qr_codes || 0,
      icon: 'Q',
      color: 'green',
      bgColor: 'bg-green-100 dark:bg-green-900',
      textColor: 'text-green-600 dark:text-green-400'
    },
    {
      title: 'Active QR Codes',
      value: stats?.active_qr_codes || 0,
      icon: 'A',
      color: 'blue',
      bgColor: 'bg-blue-100 dark:bg-blue-900',
      textColor: 'text-blue-600 dark:text-blue-400'
    },
    {
      title: 'Positive Reviews',
      value: stats?.total_positive_reviews || 0,
      icon: 'R',
      color: 'yellow',
      bgColor: 'bg-yellow-100 dark:bg-yellow-900',
      textColor: 'text-yellow-600 dark:text-yellow-400'
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {statsData.map((stat, index) => (
        <div key={stat.title} className="card p-6">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <div className={`w-8 h-8 ${stat.bgColor} rounded-lg flex items-center justify-center`}>
                {isLoading ? (
                  <LoadingSpinner size="sm" />
                ) : (
                  <span className={`${stat.textColor} font-semibold`}>{stat.icon}</span>
                )}
              </div>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                {stat.title}
              </p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {isLoading ? (
                  <span className="animate-pulse bg-gray-200 dark:bg-gray-700 rounded h-8 w-16 inline-block"></span>
                ) : (
                  stat.value.toLocaleString()
                )}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}