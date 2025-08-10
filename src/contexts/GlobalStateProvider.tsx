'use client';

import React from 'react';
import { SessionProvider } from './SessionContext';
import { ThemeProvider } from './ThemeContext';
import { AppStateProvider } from './AppStateContext';
import { ToastProvider } from '@/components/ui/Toast';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';

interface GlobalStateProviderProps {
  children: React.ReactNode;
}

export function GlobalStateProvider({ children }: GlobalStateProviderProps) {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <SessionProvider>
          <ToastProvider>
            <AppStateProvider>
              <ErrorBoundary>
                {children}
              </ErrorBoundary>
            </AppStateProvider>
          </ToastProvider>
        </SessionProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

// Export all context hooks for convenience
export { useSession } from './SessionContext';
export { useTheme } from './ThemeContext';
export { useAppState, useApiOperation, useLoadingOperation } from './AppStateContext';