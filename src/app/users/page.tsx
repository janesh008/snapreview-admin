'use client';

import React, { useState } from 'react';
import { withAuth } from '@/components/layout/Layout';
import { 
  DynamicUserManagement as UserManagement,
  DynamicActivityLog as ActivityLog
} from '@/lib/dynamic-imports';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

type TabType = 'management' | 'activity';

function UsersPage() {
  const [activeTab, setActiveTab] = useState<TabType>('management');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">User Management</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Manage users, roles, and view activity logs
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200 dark:border-dark-600">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('management')}
            className={cn(
              'py-2 px-1 border-b-2 font-medium text-sm',
              activeTab === 'management'
                ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
            )}
          >
            <svg className="w-5 h-5 mr-2 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
            </svg>
            User Management
          </button>
          <button
            onClick={() => setActiveTab('activity')}
            className={cn(
              'py-2 px-1 border-b-2 font-medium text-sm',
              activeTab === 'activity'
                ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
            )}
          >
            <svg className="w-5 h-5 mr-2 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
            Activity Log
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {activeTab === 'management' && <UserManagement />}
        {activeTab === 'activity' && <ActivityLog />}
      </div>
    </div>
  );
}

export default withAuth(UsersPage);