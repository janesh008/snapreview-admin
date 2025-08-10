'use client';

import React, { createContext, useContext, useCallback } from 'react';
import { useToast } from '@/components/ui/Toast';
import { useApiError, useApiRequest } from '@/hooks/useApiError';
import { useMultipleLoadingStates } from '@/hooks/useLoadingState';

interface AppStateContextType {
  // Loading states
  setLoading: (key: string, loading: boolean, message?: string) => void;
  isLoading: (key: string) => boolean;
  isAnyLoading: () => boolean;
  
  // Error handling
  handleError: (error: any, showToast?: boolean) => void;
  clearError: () => void;
  
  // API requests with built-in error handling and loading states
  executeApiRequest: (
    key: string,
    operation: () => Promise<any>,
    options?: {
      loadingMessage?: string;
      successMessage?: string;
      errorMessage?: string;
      showSuccessToast?: boolean;
      showErrorToast?: boolean;
      retryable?: boolean;
    }
  ) => Promise<any>;
  
  // Toast notifications
  showSuccess: (title: string, message?: string) => void;
  showError: (title: string, message?: string) => void;
  showWarning: (title: string, message?: string) => void;
  showInfo: (title: string, message?: string) => void;
}

const AppStateContext = createContext<AppStateContextType | undefined>(undefined);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const { handleError: handleApiError, clearError } = useApiError();
  const { execute: executeWithRetry } = useApiRequest();
  const loadingStates = useMultipleLoadingStates();

  const setLoading = useCallback((key: string, loading: boolean, message?: string) => {
    loadingStates.setLoading(key, loading, { message });
  }, [loadingStates]);

  const isLoading = useCallback((key: string) => {
    return loadingStates.getState(key).isLoading;
  }, [loadingStates]);

  const isAnyLoading = useCallback(() => {
    return loadingStates.isAnyLoading();
  }, [loadingStates]);

  const handleError = useCallback((error: any, showToast: boolean = true) => {
    return handleApiError(error, showToast);
  }, [handleApiError]);

  const executeApiRequest = useCallback(async (
    key: string,
    operation: () => Promise<any>,
    options: {
      loadingMessage?: string;
      successMessage?: string;
      errorMessage?: string;
      showSuccessToast?: boolean;
      showErrorToast?: boolean;
      retryable?: boolean;
    } = {}
  ): Promise<any> => {
    const {
      loadingMessage = 'Loading...',
      successMessage,
      errorMessage,
      showSuccessToast = false,
      showErrorToast = true,
      retryable = true
    } = options;

    try {
      setLoading(key, true, loadingMessage);

      const result = retryable 
        ? await executeWithRetry(operation, {
            showErrorToast: false, // We'll handle it ourselves
            onError: (error) => {
              if (showErrorToast) {
                const message = errorMessage || error.message;
                if (retryable) {
                  toast.errorWithRetry(
                    'Operation Failed',
                    message,
                    () => executeApiRequest(key, operation, options)
                  );
                } else {
                  toast.error('Error', message);
                }
              }
            }
          })
        : await operation();

      setLoading(key, false);

      if (result && showSuccessToast && successMessage) {
        toast.success('Success', successMessage);
      }

      return result;
    } catch (error) {
      setLoading(key, false);
      
      if (showErrorToast) {
        const message = errorMessage || (error as Error).message || 'An error occurred';
        if (retryable) {
          toast.errorWithRetry(
            'Operation Failed',
            message,
            () => executeApiRequest(key, operation, options)
          );
        } else {
          toast.error('Error', message);
        }
      }
      
      return null;
    }
  }, [setLoading, executeWithRetry, toast]);

  const showSuccess = useCallback((title: string, message?: string) => {
    toast.success(title, message);
  }, [toast]);

  const showError = useCallback((title: string, message?: string) => {
    toast.error(title, message);
  }, [toast]);

  const showWarning = useCallback((title: string, message?: string) => {
    toast.warning(title, message);
  }, [toast]);

  const showInfo = useCallback((title: string, message?: string) => {
    toast.info(title, message);
  }, [toast]);

  return (
    <AppStateContext.Provider value={{
      setLoading,
      isLoading,
      isAnyLoading,
      handleError,
      clearError,
      executeApiRequest,
      showSuccess,
      showError,
      showWarning,
      showInfo
    }}>
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const context = useContext(AppStateContext);
  if (context === undefined) {
    throw new Error('useAppState must be used within an AppStateProvider');
  }
  return context;
}

// Convenience hooks for specific use cases
export function useApiOperation(key: string) {
  const { executeApiRequest, isLoading } = useAppState();
  
  return {
    execute: (operation: () => Promise<any>, options?: Parameters<typeof executeApiRequest>[2]) =>
      executeApiRequest(key, operation, options),
    isLoading: isLoading(key)
  };
}

export function useLoadingOperation(key: string) {
  const { setLoading, isLoading } = useAppState();
  
  return {
    setLoading: (loading: boolean, message?: string) => setLoading(key, loading, message),
    isLoading: isLoading(key)
  };
}