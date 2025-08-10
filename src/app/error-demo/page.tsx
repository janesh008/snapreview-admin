'use client';

import React from 'react';
import { withAuth } from '@/components/layout/Layout';
import { ErrorHandlingDemo } from '@/components/common/ErrorHandlingDemo';

function ErrorDemoPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Error Handling & Loading States
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Comprehensive demonstration of error handling and loading state components
        </p>
      </div>

      <ErrorHandlingDemo />
    </div>
  );
}

export default withAuth(ErrorDemoPage);