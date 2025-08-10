'use client';

import React, { useState } from 'react';
import { 
  Button, 
  LoadingSpinner, 
  LoadingButton, 
  ProgressBar, 
  SkeletonCard, 
  SkeletonTable,
  ErrorMessage,
  LoadingOverlay
} from '@/components/ui';
import { useAppState, useApiOperation } from '@/contexts/AppStateContext';
import { AsyncWrapper, AsyncDataWrapper, RetryableOperation } from './AsyncWrapper';

export function ErrorHandlingDemo() {
  const [showOverlay, setShowOverlay] = useState(false);
  const [progress, setProgress] = useState(0);
  const { showSuccess, showError, showWarning, showInfo } = useAppState();
  const { execute: executeOperation, isLoading } = useApiOperation('demo-operation');

  // Simulate API operations
  const simulateSuccess = async () => {
    await new Promise(resolve => setTimeout(resolve, 2000));
    return { message: 'Operation completed successfully!' };
  };

  const simulateError = async () => {
    await new Promise(resolve => setTimeout(resolve, 1000));
    throw new Error('Simulated API error occurred');
  };

  const simulateProgressOperation = async () => {
    setShowOverlay(true);
    setProgress(0);
    
    for (let i = 0; i <= 100; i += 10) {
      await new Promise(resolve => setTimeout(resolve, 200));
      setProgress(i);
    }
    
    setShowOverlay(false);
    showSuccess('Progress Complete', 'Operation finished successfully!');
  };

  const handleApiOperation = async (operation: () => Promise<any>, successMessage: string) => {
    const result = await executeOperation(operation, {
      loadingMessage: 'Processing request...',
      successMessage,
      showSuccessToast: true,
      retryable: true
    });
    
    if (result) {
      console.log('Operation result:', result);
    }
  };

  return (
    <div className="space-y-8 p-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
          Error Handling & Loading States Demo
        </h2>
        <p className="text-gray-600 dark:text-gray-400">
          This demo showcases all the error handling and loading state components.
        </p>
      </div>

      {/* Toast Notifications */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold mb-4">Toast Notifications</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Button onClick={() => showSuccess('Success!', 'Operation completed')}>
            Success Toast
          </Button>
          <Button onClick={() => showError('Error!', 'Something went wrong')}>
            Error Toast
          </Button>
          <Button onClick={() => showWarning('Warning!', 'Please be careful')}>
            Warning Toast
          </Button>
          <Button onClick={() => showInfo('Info', 'Here is some information')}>
            Info Toast
          </Button>
        </div>
      </div>

      {/* Loading States */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold mb-4">Loading States</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="font-medium mb-2">Loading Spinners</h4>
            <div className="flex items-center space-x-4">
              <LoadingSpinner size="sm" />
              <LoadingSpinner size="md" />
              <LoadingSpinner size="lg" />
              <LoadingSpinner size="xl" />
            </div>
          </div>
          <div>
            <h4 className="font-medium mb-2">Progress Bar</h4>
            <ProgressBar progress={progress} showLabel />
            <Button 
              onClick={simulateProgressOperation} 
              className="mt-2"
              disabled={showOverlay}
            >
              Start Progress Demo
            </Button>
          </div>
        </div>
      </div>

      {/* API Operations with Error Handling */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold mb-4">API Operations</h3>
        <div className="space-y-3">
          <div className="flex space-x-3">
            <LoadingButton
              isLoading={isLoading}
              onClick={() => handleApiOperation(simulateSuccess, 'Success operation completed!')}
              loadingText="Processing..."
            >
              Successful Operation
            </LoadingButton>
            <LoadingButton
              isLoading={isLoading}
              onClick={() => handleApiOperation(simulateError, 'This should not show')}
              loadingText="Processing..."
            >
              Failed Operation (with Retry)
            </LoadingButton>
          </div>
        </div>
      </div>

      {/* Skeleton Loading States */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold mb-4">Skeleton Loading States</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="font-medium mb-2">Skeleton Cards</h4>
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </div>
          <div>
            <h4 className="font-medium mb-2">Skeleton Table</h4>
            <SkeletonTable rows={3} columns={3} />
          </div>
        </div>
      </div>

      {/* Error Messages */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold mb-4">Error Messages</h3>
        <div className="space-y-4">
          <ErrorMessage 
            title="Network Error"
            message="Failed to connect to the server. Please check your internet connection."
            onRetry={() => showInfo('Retry', 'Retry button clicked!')}
          />
          <ErrorMessage 
            title="Validation Error"
            message="Please fill in all required fields before submitting."
          />
        </div>
      </div>

      {/* Async Wrapper Examples */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold mb-4">Async Wrapper Components</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="font-medium mb-2">Loading State</h4>
            <AsyncWrapper isLoading={true} loadingMessage="Loading content...">
              <div>This content is loading</div>
            </AsyncWrapper>
          </div>
          <div>
            <h4 className="font-medium mb-2">Error State</h4>
            <AsyncWrapper 
              error="Failed to load data" 
              onRetry={() => showInfo('Retry', 'Retry clicked!')}
            >
              <div>This content has an error</div>
            </AsyncWrapper>
          </div>
        </div>
      </div>

      {/* Retryable Operation */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold mb-4">Retryable Operations</h3>
        <RetryableOperation 
          onRetry={() => showInfo('Retry', 'Operation retried!')}
        >
          <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded">
            <p>This component is wrapped with error boundary and retry functionality.</p>
            <Button 
              onClick={() => { throw new Error('Simulated component error'); }}
              className="mt-2"
            >
              Trigger Error
            </Button>
          </div>
        </RetryableOperation>
      </div>

      {/* Loading Overlay */}
      {showOverlay && (
        <LoadingOverlay 
          isVisible={showOverlay}
          message="Processing operation..."
          progress={progress}
          showProgress={true}
        />
      )}
    </div>
  );
}