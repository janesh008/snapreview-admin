'use client';

import React from 'react';
import { withAuth } from '@/components/layout/Layout';

function CustomersPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Customers</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Manage and analyze customer data
        </p>
      </div>

      {/* Placeholder content */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Customer Analytics</h2>
        <p className="text-gray-600 dark:text-gray-400">
          Customer analytics functionality will be implemented in future tasks.
        </p>
      </div>
    </div>
  );
}

export default withAuth(CustomersPage);