'use client';

import React from 'react';
import { UserWithRole } from '@/types/database';
import { cn } from '@/lib/utils';

interface RoleAssignmentProps {
  value: UserWithRole['role'];
  onChange: (role: UserWithRole['role']) => void;
  error?: string;
  disabled?: boolean;
  label?: string;
}

const roleOptions: Array<{
  value: UserWithRole['role'];
  label: string;
  description: string;
  color: string;
}> = [
  {
    value: 'super_admin',
    label: 'Super Admin',
    description: 'Full system access and user management',
    color: 'text-purple-600 dark:text-purple-400'
  },
  {
    value: 'admin',
    label: 'Admin',
    description: 'User management and system configuration',
    color: 'text-blue-600 dark:text-blue-400'
  },
  {
    value: 'analyst',
    label: 'Analyst',
    description: 'View analytics and generate reports',
    color: 'text-green-600 dark:text-green-400'
  },
  {
    value: 'qr_manager',
    label: 'QR Manager',
    description: 'Manage QR codes and generation',
    color: 'text-orange-600 dark:text-orange-400'
  }
];

export function RoleAssignment({ 
  value, 
  onChange, 
  error, 
  disabled = false,
  label = 'Role'
}: RoleAssignmentProps) {
  return (
    <div className="w-full">
      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
        {label}
      </label>
      
      <div className="space-y-3">
        {roleOptions.map((option) => (
          <div
            key={option.value}
            className={cn(
              'relative flex items-start p-4 border rounded-lg cursor-pointer transition-colors',
              value === option.value
                ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                : 'border-gray-200 dark:border-dark-600 hover:border-gray-300 dark:hover:border-dark-500',
              disabled && 'opacity-50 cursor-not-allowed'
            )}
            onClick={() => !disabled && onChange(option.value)}
          >
            <div className="flex items-center h-5">
              <input
                type="radio"
                name="role"
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                disabled={disabled}
                className="w-4 h-4 text-primary-600 border-gray-300 focus:ring-primary-500 dark:border-dark-600 dark:bg-dark-800"
              />
            </div>
            <div className="ml-3 flex-1">
              <div className="flex items-center">
                <span className={cn('font-medium', option.color)}>
                  {option.label}
                </span>
                {value === option.value && (
                  <svg className="w-4 h-4 ml-2 text-primary-600" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                )}
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                {option.description}
              </p>
            </div>
          </div>
        ))}
      </div>
      
      {error && (
        <p className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}