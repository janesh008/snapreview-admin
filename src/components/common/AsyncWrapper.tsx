'use client';

import React from 'react';
import { ErrorBoundary, LoadingState, ErrorMessage } from '@/components/ui';

interface AsyncWrapperProps {
  children: React.ReactNode;
  isLoading?: boolean;
  error?: string | null;
  loadingMessage?: string;
  loadingSize?: 'sm' | 'md' | 'lg' | 'xl';
  onRetry?: () => void;
  fallback?: React.ComponentType<{ error?: Error; resetError: () => void }>;
  className?: string;
  showProgress?: boolean;
  progress?: number;
}

export function AsyncWrapper({
  children,
  isLoading = false,
  error = null,
  loadingMessage = 'Loading...',
  loadingSize = 'md',
  onRetry,
  fallback,
  className,
  showProgress = false,
  progress
}: AsyncWrapperProps) {
  if (isLoading) {
    return (
      <div className={className}>
        <LoadingState 
          message={loadingMessage} 
          size={loadingSize}
          showProgress={showProgress}
          progress={progress}
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className={className}>
        <ErrorMessage 
          title="Something went wrong"
          message={error}
          onRetry={onRetry}
        />
      </div>
    );
  }

  return (
    <ErrorBoundary fallback={fallback}>
      <div className={className}>
        {children}
      </div>
    </ErrorBoundary>
  );
}

interface AsyncDataWrapperProps<T> {
  data: T | undefined;
  isLoading: boolean;
  error: string | null;
  children: (data: T) => React.ReactNode;
  loadingComponent?: React.ReactNode;
  errorComponent?: React.ReactNode;
  emptyComponent?: React.ReactNode;
  onRetry?: () => void;
  isEmpty?: (data: T) => boolean;
}

export function AsyncDataWrapper<T>({
  data,
  isLoading,
  error,
  children,
  loadingComponent,
  errorComponent,
  emptyComponent,
  onRetry,
  isEmpty
}: AsyncDataWrapperProps<T>) {
  if (isLoading) {
    return <>{loadingComponent || <LoadingState />}</>;
  }

  if (error) {
    return (
      <>
        {errorComponent || (
          <ErrorMessage 
            title="Failed to load data"
            message={error}
            onRetry={onRetry}
          />
        )}
      </>
    );
  }

  if (!data || (isEmpty && isEmpty(data))) {
    return <>{emptyComponent || <div>No data available</div>}</>;
  }

  return (
    <ErrorBoundary>
      {children(data)}
    </ErrorBoundary>
  );
}

interface RetryableOperationProps {
  children: React.ReactNode;
  onRetry: () => void;
  isRetrying?: boolean;
  retryText?: string;
  className?: string;
}

export function RetryableOperation({
  children,
  onRetry,
  isRetrying = false,
  retryText = 'Retry',
  className
}: RetryableOperationProps) {
  return (
    <div className={className}>
      <ErrorBoundary
        fallback={({ error, resetError }) => (
          <div className="text-center py-8">
            <div className="mb-4">
              <svg className="w-12 h-12 text-red-400 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
              Operation Failed
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              {error?.message || 'An unexpected error occurred'}
            </p>
            <div className="space-x-3">
              <button
                onClick={() => {
                  resetError();
                  onRetry();
                }}
                disabled={isRetrying}
                className="btn-primary"
              >
                {isRetrying ? 'Retrying...' : retryText}
              </button>
              <button
                onClick={resetError}
                className="btn-secondary"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      >
        {children}
      </ErrorBoundary>
    </div>
  );
}