'use client';

import { useState, useCallback, useRef } from 'react';

export interface LoadingState {
  isLoading: boolean;
  loadingMessage?: string;
  progress?: number; // 0-100 for progress bars
}

export interface LoadingOptions {
  message?: string;
  timeout?: number; // Auto-clear loading after timeout
  showProgress?: boolean;
}

export function useLoadingState(initialState: boolean = false) {
  const [state, setState] = useState<LoadingState>({
    isLoading: initialState
  });
  
  const timeoutRef = useRef<NodeJS.Timeout>();

  const setLoading = useCallback((loading: boolean, options?: LoadingOptions) => {
    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = undefined;
    }

    setState({
      isLoading: loading,
      loadingMessage: loading ? options?.message : undefined,
      progress: loading && options?.showProgress ? 0 : undefined
    });

    // Set timeout to auto-clear loading state
    if (loading && options?.timeout) {
      timeoutRef.current = setTimeout(() => {
        setState(prev => ({ ...prev, isLoading: false, loadingMessage: undefined }));
      }, options.timeout);
    }
  }, []);

  const setProgress = useCallback((progress: number) => {
    setState(prev => ({
      ...prev,
      progress: Math.max(0, Math.min(100, progress))
    }));
  }, []);

  const setMessage = useCallback((message: string) => {
    setState(prev => ({
      ...prev,
      loadingMessage: message
    }));
  }, []);

  const reset = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = undefined;
    }
    setState({ isLoading: false });
  }, []);

  return {
    ...state,
    setLoading,
    setProgress,
    setMessage,
    reset
  };
}

// Hook for managing multiple loading states
export function useMultipleLoadingStates() {
  const [states, setStates] = useState<Record<string, LoadingState>>({});

  const setLoading = useCallback((key: string, loading: boolean, options?: LoadingOptions) => {
    setStates(prev => ({
      ...prev,
      [key]: {
        isLoading: loading,
        loadingMessage: loading ? options?.message : undefined,
        progress: loading && options?.showProgress ? 0 : undefined
      }
    }));
  }, []);

  const setProgress = useCallback((key: string, progress: number) => {
    setStates(prev => ({
      ...prev,
      [key]: {
        ...prev[key],
        progress: Math.max(0, Math.min(100, progress))
      }
    }));
  }, []);

  const getState = useCallback((key: string): LoadingState => {
    return states[key] || { isLoading: false };
  }, [states]);

  const isAnyLoading = useCallback(() => {
    return Object.values(states).some(state => state.isLoading);
  }, [states]);

  const reset = useCallback((key?: string) => {
    if (key) {
      setStates(prev => {
        const newStates = { ...prev };
        delete newStates[key];
        return newStates;
      });
    } else {
      setStates({});
    }
  }, []);

  return {
    states,
    setLoading,
    setProgress,
    getState,
    isAnyLoading,
    reset
  };
}

// Hook for async operations with loading state
export function useAsyncOperation() {
  const { isLoading, setLoading, setProgress, setMessage } = useLoadingState();

  const execute = useCallback(async <T>(
    operation: (updateProgress?: (progress: number) => void, updateMessage?: (message: string) => void) => Promise<T>,
    options?: LoadingOptions
  ): Promise<T | null> => {
    try {
      setLoading(true, options);
      
      const result = await operation(
        options?.showProgress ? setProgress : undefined,
        setMessage
      );
      
      setLoading(false);
      return result;
    } catch (error) {
      setLoading(false);
      throw error;
    }
  }, [setLoading, setProgress, setMessage]);

  return {
    isLoading,
    execute
  };
}