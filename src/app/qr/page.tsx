'use client';

import React, { useState } from 'react';
import { withAuth } from '@/components/layout/Layout';
import { 
  DynamicQRManagement as QRManagement,
  DynamicQRGenerator as QRGenerator
} from '@/lib/dynamic-imports';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

type TabType = 'generator' | 'management';

function QRCodesPage() {
  const [activeTab, setActiveTab] = useState<TabType>('generator');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">QR Codes</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Generate and manage QR code mappings
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200 dark:border-dark-600">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('generator')}
            className={cn(
              'py-2 px-1 border-b-2 font-medium text-sm',
              activeTab === 'generator'
                ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
            )}
          >
            <svg className="w-5 h-5 mr-2 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Generator
          </button>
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
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            Management
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {activeTab === 'generator' && <QRGenerator />}
        {activeTab === 'management' && <QRManagement />}
      </div>
    </div>
  );
}

export default withAuth(QRCodesPage);