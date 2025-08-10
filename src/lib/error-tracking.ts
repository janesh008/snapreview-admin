// Error tracking and reporting system

export interface ErrorReport {
  id: string;
  message: string;
  stack?: string;
  url: string;
  userAgent: string;
  timestamp: number;
  userId?: string;
  context?: Record<string, any>;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

class ErrorTracker {
  private errors: ErrorReport[] = [];
  private maxErrors = 100;

  constructor() {
    if (typeof window !== 'undefined') {
      this.initializeGlobalHandlers();
    }
  }

  private initializeGlobalHandlers() {
    // Handle unhandled JavaScript errors
    window.addEventListener('error', (event) => {
      this.captureError(event.error || new Error(event.message), {
        type: 'javascript-error',
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      });
    });

    // Handle unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      this.captureError(
        event.reason instanceof Error ? event.reason : new Error(String(event.reason)),
        {
          type: 'unhandled-promise-rejection',
        }
      );
    });

    // Handle React error boundaries (if using React 18+)
    if ('reportError' in window) {
      const originalReportError = window.reportError;
      window.reportError = (error: any) => {
        this.captureError(error, { type: 'react-error-boundary' });
        return originalReportError(error);
      };
    }
  }

  captureError(
    error: Error | string,
    context: Record<string, any> = {},
    severity: ErrorReport['severity'] = 'medium'
  ): string {
    const errorObj = error instanceof Error ? error : new Error(String(error));
    
    const report: ErrorReport = {
      id: this.generateErrorId(),
      message: errorObj.message,
      stack: errorObj.stack,
      url: typeof window !== 'undefined' ? window.location.href : '',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      timestamp: Date.now(),
      context,
      severity,
    };

    // Add user context if available
    if (typeof window !== 'undefined' && (window as any).__USER_CONTEXT__) {
      report.userId = (window as any).__USER_CONTEXT__.id;
    }

    this.errors.push(report);

    // Keep only the most recent errors
    if (this.errors.length > this.maxErrors) {
      this.errors = this.errors.slice(-this.maxErrors);
    }

    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error('Error captured:', report);
    }

    // Send to error reporting service in production
    if (process.env.NODE_ENV === 'production') {
      this.sendToErrorService(report);
    }

    return report.id;
  }

  private generateErrorId(): string {
    return `error_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private async sendToErrorService(report: ErrorReport) {
    try {
      // In a real application, you would send this to your error reporting service
      // Examples: Sentry, Bugsnag, LogRocket, etc.
      
      await fetch('/api/errors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(report),
      });
    } catch (error) {
      // Silently fail - don't create infinite error loops
      console.warn('Failed to send error report:', error);
    }
  }

  getErrors(): ErrorReport[] {
    return [...this.errors];
  }

  getErrorById(id: string): ErrorReport | undefined {
    return this.errors.find(error => error.id === id);
  }

  clearErrors() {
    this.errors = [];
  }

  // Get error statistics
  getErrorStats() {
    const now = Date.now();
    const oneHour = 60 * 60 * 1000;
    const oneDay = 24 * oneHour;

    const recentErrors = this.errors.filter(error => now - error.timestamp < oneHour);
    const dailyErrors = this.errors.filter(error => now - error.timestamp < oneDay);

    const severityCounts = this.errors.reduce((acc, error) => {
      acc[error.severity] = (acc[error.severity] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return {
      total: this.errors.length,
      recentCount: recentErrors.length,
      dailyCount: dailyErrors.length,
      severityCounts,
      mostCommonErrors: this.getMostCommonErrors(),
    };
  }

  private getMostCommonErrors() {
    const errorCounts = this.errors.reduce((acc, error) => {
      const key = error.message;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(errorCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([message, count]) => ({ message, count }));
  }
}

// Global error tracker instance
export const errorTracker = new ErrorTracker();

// Utility functions for manual error reporting
export function captureError(
  error: Error | string,
  context?: Record<string, any>,
  severity?: ErrorReport['severity']
): string {
  return errorTracker.captureError(error, context, severity);
}

export function captureException(error: Error, context?: Record<string, any>): string {
  return errorTracker.captureError(error, context, 'high');
}

export function captureMessage(
  message: string,
  context?: Record<string, any>,
  severity: ErrorReport['severity'] = 'low'
): string {
  return errorTracker.captureError(new Error(message), context, severity);
}

// React error boundary helper
export function withErrorBoundary<P extends object>(
  WrappedComponent: React.ComponentType<P>,
  fallbackComponent?: React.ComponentType<{ error: Error; errorId: string }>
) {
  const React = require('react');
  
  return class ErrorBoundaryWrapper extends React.Component<P, { hasError: boolean; error?: Error; errorId?: string }> {
    constructor(props: P) {
      super(props);
      this.state = { hasError: false };
    }

    static getDerivedStateFromError(error: Error) {
      const errorId = captureException(error, { component: WrappedComponent.name });
      return { hasError: true, error, errorId };
    }

    componentDidCatch(error: Error, errorInfo: any) {
      captureException(error, {
        component: WrappedComponent.name,
        errorInfo,
      });
    }

    render() {
      if (this.state.hasError && this.state.error && this.state.errorId) {
        if (fallbackComponent) {
          const FallbackComponent = fallbackComponent;
          return React.createElement(FallbackComponent, { 
            error: this.state.error, 
            errorId: this.state.errorId 
          });
        }
        
        return React.createElement('div', {
          className: 'p-4 bg-red-50 dark:bg-red-900 rounded-lg'
        }, [
          React.createElement('h3', {
            key: 'title',
            className: 'text-lg font-semibold text-red-800 dark:text-red-200'
          }, 'Something went wrong'),
          React.createElement('p', {
            key: 'error-id',
            className: 'text-red-600 dark:text-red-300 mt-2'
          }, `Error ID: ${this.state.errorId}`),
          React.createElement('button', {
            key: 'retry',
            onClick: () => this.setState({ hasError: false, error: undefined, errorId: undefined }),
            className: 'mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700'
          }, 'Try Again')
        ]);
      }

      return React.createElement(WrappedComponent, this.props);
    }
  };
}

// Hook for error reporting in functional components
export function useErrorReporting() {
  return {
    captureError,
    captureException,
    captureMessage,
  };
}