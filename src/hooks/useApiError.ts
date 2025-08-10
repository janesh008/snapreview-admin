'use client';

import { useState, useCallback } from 'react';
import { useToast } from '@/components/ui/Toast';

export interface ApiError {
  message: string;
  code?: number;
  details?: any;
}

export interface RetryOptions {
  maxRetries?: number;
  retryDelay?: number;
  exponentialBackoff?: boolean;
  retryCondition?: (error: any) => boolean;
}

export function useApiError() {
  const [error, setError] = useState<ApiError | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const { error: showErrorToast } = useToast();

  const handleError = useCallback((error: any, showToast: boolean = true) => {
    let apiError: ApiError;

    if (error?.response?.data) {
      // Axios-style error
      apiError = {
        message: error.response.data.error || error.response.data.message || 'An error occurred',
        code: error.response.status,
        details: error.response.data
      };
    } else if (error?.message) {
      // Standard Error object
      apiError = {
        message: error.message,
        code: error.code || error.status,
        details: error
      };
    } else if (typeof error === 'string') {
      // String error
      apiError = {
        message: error
      };
    } else {
      // Unknown error format
      apiError = {
        message: 'An unexpected error occurred'
      };
    }

    setError(apiError);

    if (showToast) {
      showErrorToast('Error', apiError.message);
    }

    return apiError;
  }, [showErrorToast]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const retry = useCallback(async <T>(
    operation: () => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> => {
    const {
      maxRetries = 3,
      retryDelay = 1000,
      exponentialBackoff = true,
      retryCondition = (error) => {
        // Default: retry on network errors and 5xx status codes
        const status = error?.response?.status || error?.status || error?.code;
        return !status || status >= 500 || status === 0;
      }
    } = options;

    setIsRetrying(true);
    let lastError: any;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await operation();
        setIsRetrying(false);
        clearError();
        return result;
      } catch (error) {
        lastError = error;

        // Don't retry on the last attempt or if retry condition fails
        if (attempt === maxRetries || !retryCondition(error)) {
          break;
        }

        // Calculate delay with exponential backoff
        const delay = exponentialBackoff 
          ? retryDelay * Math.pow(2, attempt)
          : retryDelay;

        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    setIsRetrying(false);
    throw lastError;
  }, [clearError]);

  return {
    error,
    isRetrying,
    handleError,
    clearError,
    retry
  };
}

// Hook for handling API requests with automatic error handling and retry
export function useApiRequest() {
  const { handleError, retry, isRetrying } = useApiError();

  const execute = useCallback(async <T>(
    operation: () => Promise<T>,
    options?: {
      retryOptions?: RetryOptions;
      showErrorToast?: boolean;
      onError?: (error: ApiError) => void;
    }
  ): Promise<T | null> => {
    try {
      const result = await retry(operation, options?.retryOptions);
      return result;
    } catch (error) {
      const apiError = handleError(error, options?.showErrorToast);
      options?.onError?.(apiError);
      return null;
    }
  }, [handleError, retry]);

  return {
    execute,
    isRetrying
  };
}

// Utility function to check if an error is retryable
export function isRetryableError(error: any): boolean {
  const status = error?.response?.status || error?.status || error?.code;
  
  // Network errors (no status)
  if (!status) return true;
  
  // Server errors (5xx)
  if (status >= 500) return true;
  
  // Timeout errors
  if (status === 408) return true;
  
  // Rate limiting (429) - should retry with backoff
  if (status === 429) return true;
  
  return false;
}

// Utility function to get user-friendly error messages
export function getErrorMessage(error: any): string {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  
  if (error?.message) {
    return error.message;
  }
  
  const status = error?.response?.status || error?.status;
  
  switch (status) {
    case 400:
      return 'Invalid request. Please check your input.';
    case 401:
      return 'You are not authorized. Please log in again.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 404:
      return 'The requested resource was not found.';
    case 408:
      return 'Request timeout. Please try again.';
    case 409:
      return 'Conflict. The resource already exists or is in use.';
    case 429:
      return 'Too many requests. Please wait a moment and try again.';
    case 500:
      return 'Internal server error. Please try again later.';
    case 502:
      return 'Bad gateway. The server is temporarily unavailable.';
    case 503:
      return 'Service unavailable. Please try again later.';
    case 504:
      return 'Gateway timeout. The server took too long to respond.';
    default:
      return 'An unexpected error occurred. Please try again.';
  }
}