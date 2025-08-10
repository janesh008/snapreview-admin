'use client';

import React from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  BarChart,
  Bar
} from 'recharts';
import { TrendData } from '@/types/database';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';

interface TrendsChartProps {
  weeklyTrends: TrendData[];
  monthlyTrends: TrendData[];
  isLoading: boolean;
  error: string | null;
}

export function TrendsChart({ weeklyTrends, monthlyTrends, isLoading, error }: TrendsChartProps) {
  if (error) {
    return (
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Trends</h2>
        <div className="text-center py-8">
          <p className="text-red-600 dark:text-red-400">Error loading trends: {error}</p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Trends</h2>
        <div className="flex justify-center items-center py-8">
          <LoadingSpinner size="lg" />
        </div>
      </div>
    );
  }

  // Format data for charts
  const formatWeeklyData = weeklyTrends.map(trend => ({
    ...trend,
    date: new Date(trend.date).toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    })
  }));

  const formatMonthlyData = monthlyTrends.map(trend => ({
    ...trend,
    date: new Date(trend.date).toLocaleDateString('en-US', { 
      month: 'short', 
      year: 'numeric' 
    })
  }));

  return (
    <div className="space-y-6">
      {/* Weekly Trends */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Weekly Trends
        </h2>
        {formatWeeklyData.length > 0 ? (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={formatWeeklyData}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis 
                  dataKey="date" 
                  className="text-gray-600 dark:text-gray-400"
                />
                <YAxis className="text-gray-600 dark:text-gray-400" />
                <Tooltip 
                  contentStyle={{
                    backgroundColor: 'var(--card-bg)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)'
                  }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="qr_scans"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  name="QR Scans"
                  dot={{ fill: '#3B82F6', strokeWidth: 2, r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="reviews"
                  stroke="#10B981"
                  strokeWidth={2}
                  name="Reviews"
                  dot={{ fill: '#10B981', strokeWidth: 2, r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="new_customers"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  name="New Customers"
                  dot={{ fill: '#F59E0B', strokeWidth: 2, r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-gray-500 dark:text-gray-400">No weekly trend data available</p>
          </div>
        )}
      </div>

      {/* Monthly Trends */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Monthly Overview
        </h2>
        {formatMonthlyData.length > 0 ? (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={formatMonthlyData}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis 
                  dataKey="date" 
                  className="text-gray-600 dark:text-gray-400"
                />
                <YAxis className="text-gray-600 dark:text-gray-400" />
                <Tooltip 
                  contentStyle={{
                    backgroundColor: 'var(--card-bg)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)'
                  }}
                />
                <Legend />
                <Bar
                  dataKey="qr_scans"
                  fill="#3B82F6"
                  name="QR Scans"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="reviews"
                  fill="#10B981"
                  name="Reviews"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="new_customers"
                  fill="#F59E0B"
                  name="New Customers"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-gray-500 dark:text-gray-400">No monthly trend data available</p>
          </div>
        )}
      </div>
    </div>
  );
}