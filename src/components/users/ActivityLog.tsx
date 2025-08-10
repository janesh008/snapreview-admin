'use client';

import React, { useState, useCallback } from 'react';
import { Table, TableSearch } from '@/components/ui/Table';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useActivityLogs } from '@/hooks/useActivityLogs';
import { ActivityLog as ActivityLogType } from '@/types/database';
import { cn } from '@/lib/utils';

interface ActivityFilters {
  user_id?: string;
  action?: string;
  resource_type?: string;
  date_from?: string;
  date_to?: string;
}

export function ActivityLog() {
  const [filters, setFilters] = useState<ActivityFilters>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [sortKey, setSortKey] = useState<string>('created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [showFilters, setShowFilters] = useState(false);

  const {
    logs,
    pagination,
    isLoading,
    error,
    refresh
  } = useActivityLogs({
    ...filters,
    sort_by: sortKey,
    sort_order: sortDirection
  });

  const handleSort = useCallback((key: string, direction: 'asc' | 'desc') => {
    setSortKey(key);
    setSortDirection(direction);
  }, []);

  const handleSearch = useCallback((value: string) => {
    setSearchTerm(value);
    // You could implement search logic here if needed
  }, []);

  const handleFilterChange = (key: keyof ActivityFilters, value: string) => {
    setFilters(prev => ({
      ...prev,
      [key]: value || undefined
    }));
  };

  const clearFilters = () => {
    setFilters({});
    setSearchTerm('');
  };

  const getActionIcon = (action: string) => {
    const iconMap: Record<string, string> = {
      create_user: 'M12 4v16m8-8H4',
      update_user: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h8a2 2 0 002-2v-7m-5 4v2m0-6V9a2 2 0 012-2h2a2 2 0 012 2v2m-4 0h4',
      delete_user: 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
      login: 'M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1',
      logout: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
      generate_qr: 'M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z'
    };

    return iconMap[action] || 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z';
  };

  const getActionColor = (action: string) => {
    const colorMap: Record<string, string> = {
      create_user: 'text-green-600 dark:text-green-400',
      update_user: 'text-blue-600 dark:text-blue-400',
      delete_user: 'text-red-600 dark:text-red-400',
      login: 'text-green-600 dark:text-green-400',
      logout: 'text-gray-600 dark:text-gray-400',
      generate_qr: 'text-purple-600 dark:text-purple-400'
    };

    return colorMap[action] || 'text-gray-600 dark:text-gray-400';
  };

  const formatAction = (action: string) => {
    return action
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const formatResourceType = (resourceType: string) => {
    return resourceType
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const columns = [
    {
      key: 'created_at',
      header: 'Time',
      sortable: true,
      width: '180px',
      render: (value: string) => (
        <div className="text-sm">
          <div className="font-medium text-gray-900 dark:text-gray-100">
            {new Date(value).toLocaleDateString()}
          </div>
          <div className="text-gray-500 dark:text-gray-400">
            {new Date(value).toLocaleTimeString()}
          </div>
        </div>
      )
    },
    {
      key: 'user_name',
      header: 'User',
      sortable: true,
      render: (value: string, log: ActivityLogType & { user_name: string }) => (
        <div className="flex items-center">
          <div className="w-8 h-8 bg-gray-300 dark:bg-dark-600 rounded-full flex items-center justify-center mr-3">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {value?.charAt(0)?.toUpperCase() || '?'}
            </span>
          </div>
          <div className="font-medium text-gray-900 dark:text-gray-100">
            {value || 'Unknown User'}
          </div>
        </div>
      )
    },
    {
      key: 'action',
      header: 'Action',
      sortable: true,
      render: (value: string) => (
        <div className="flex items-center">
          <svg 
            className={cn('w-5 h-5 mr-2', getActionColor(value))}
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={getActionIcon(value)} />
          </svg>
          <span className="font-medium text-gray-900 dark:text-gray-100">
            {formatAction(value)}
          </span>
        </div>
      )
    },
    {
      key: 'resource_type',
      header: 'Resource',
      sortable: true,
      render: (value: string) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800 dark:bg-dark-700 dark:text-gray-300">
          {formatResourceType(value)}
        </span>
      )
    },
    {
      key: 'details',
      header: 'Details',
      render: (value: any) => {
        if (!value) return <span className="text-gray-400">-</span>;
        
        try {
          const details = typeof value === 'string' ? JSON.parse(value) : value;
          const keys = Object.keys(details);
          
          if (keys.length === 0) return <span className="text-gray-400">-</span>;
          
          return (
            <div className="text-sm text-gray-600 dark:text-gray-400">
              {keys.slice(0, 2).map(key => (
                <div key={key}>
                  <span className="font-medium">{key}:</span> {String(details[key]).slice(0, 30)}
                  {String(details[key]).length > 30 && '...'}
                </div>
              ))}
              {keys.length > 2 && (
                <div className="text-xs text-gray-500">+{keys.length - 2} more</div>
              )}
            </div>
          );
        } catch {
          return <span className="text-gray-400">Invalid data</span>;
        }
      }
    },
    {
      key: 'ip_address',
      header: 'IP Address',
      render: (value: string) => (
        <span className="text-sm font-mono text-gray-600 dark:text-gray-400">
          {value || '-'}
        </span>
      )
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="flex-1 max-w-md">
            <TableSearch
              value={searchTerm}
              onChange={handleSearch}
              placeholder="Search activity logs..."
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            Filters
          </Button>
        </div>
        <Button variant="outline" onClick={refresh}>
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </Button>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="bg-gray-50 dark:bg-dark-800 rounded-lg p-4 border border-gray-200 dark:border-dark-600">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              label="Action"
              value={filters.action || ''}
              onChange={(e) => handleFilterChange('action', e.target.value)}
              placeholder="e.g., create_user"
            />
            <Input
              label="Resource Type"
              value={filters.resource_type || ''}
              onChange={(e) => handleFilterChange('resource_type', e.target.value)}
              placeholder="e.g., users"
            />
            <Input
              label="Date From"
              type="date"
              value={filters.date_from || ''}
              onChange={(e) => handleFilterChange('date_from', e.target.value)}
            />
            <Input
              label="Date To"
              type="date"
              value={filters.date_to || ''}
              onChange={(e) => handleFilterChange('date_to', e.target.value)}
            />
          </div>
          <div className="flex justify-end mt-4">
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear Filters
            </Button>
          </div>
        </div>
      )}

      {/* Activity Logs Table */}
      <Table
        data={logs}
        columns={columns}
        loading={isLoading}
        emptyMessage="No activity logs found"
        onSort={handleSort}
        sortKey={sortKey}
        sortDirection={sortDirection}
      />

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-700 dark:text-gray-300">
            Showing {((pagination.page - 1) * pagination.limit) + 1} to{' '}
            {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
            {pagination.total} logs
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination.hasPrev}
              onClick={() => {/* Handle previous page */}}
            >
              Previous
            </Button>
            <span className="text-sm text-gray-700 dark:text-gray-300">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination.hasNext}
              onClick={() => {/* Handle next page */}}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md p-4">
          <div className="text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        </div>
      )}
    </div>
  );
}