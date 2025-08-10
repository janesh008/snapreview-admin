/**
 * Integration tests for the complete application
 * Tests the integration of all components, contexts, and routing
 */

import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { useRouter } from 'next/navigation';
import { GlobalStateProvider } from '@/contexts/GlobalStateProvider';
import { RouteGuard } from '@/components/auth/RouteGuard';
import { Layout } from '@/components/layout/Layout';
import { config } from '@/lib/app-config';
import { performanceMonitor } from '@/lib/performance';
import { errorTracker } from '@/lib/error-tracking';

// Mock Next.js router
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
  usePathname: jest.fn(() => '/dashboard'),
}));

// Mock fetch for API calls
global.fetch = jest.fn();

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  forward: jest.fn(),
  refresh: jest.fn(),
  prefetch: jest.fn(),
};

beforeEach(() => {
  (useRouter as jest.Mock).mockReturnValue(mockRouter);
  jest.clearAllMocks();
  
  // Mock successful session check
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: async () => ({
      success: true,
      data: {
        user: {
          id: '1',
          name: 'Test User',
          email: 'test@example.com',
          role: 'super_admin',
        },
      },
    }),
  });
});

describe('Application Integration', () => {
  describe('Global State Management', () => {
    it('should provide all contexts correctly', async () => {
      const { useSession, useTheme, useAppState } = require('@/contexts/GlobalStateProvider');
      
      const TestComponent = () => {
        const session = useSession();
        const theme = useTheme();
        const appState = useAppState();

        return (
          <div>
            <div data-testid="session-status">
              {session.isLoading ? 'loading' : session.isAuthenticated ? 'authenticated' : 'not-authenticated'}
            </div>
            <div data-testid="theme">{theme.theme}</div>
            <div data-testid="app-state">
              {appState.isAnyLoading() ? 'app-loading' : 'app-ready'}
            </div>
          </div>
        );
      };

      render(
        <GlobalStateProvider>
          <TestComponent />
        </GlobalStateProvider>
      );

      // Initially loading
      expect(screen.getByTestId('session-status')).toHaveTextContent('loading');
      
      // Wait for session to load
      await waitFor(() => {
        expect(screen.getByTestId('session-status')).toHaveTextContent('authenticated');
      });

      expect(screen.getByTestId('theme')).toHaveTextContent('white');
      expect(screen.getByTestId('app-state')).toHaveTextContent('app-ready');
    });

    it('should handle theme switching', async () => {
      const TestComponent = () => {
        const { useTheme } = require('@/contexts/GlobalStateProvider');
        const { theme, toggleTheme } = useTheme();

        return (
          <div>
            <div data-testid="current-theme">{theme}</div>
            <button onClick={toggleTheme} data-testid="toggle-theme">
              Toggle Theme
            </button>
          </div>
        );
      };

      render(
        <GlobalStateProvider>
          <TestComponent />
        </GlobalStateProvider>
      );

      expect(screen.getByTestId('current-theme')).toHaveTextContent('white');

      fireEvent.click(screen.getByTestId('toggle-theme'));

      await waitFor(() => {
        expect(screen.getByTestId('current-theme')).toHaveTextContent('dark-blue');
      });
    });
  });

  describe('Route Protection', () => {
    it('should redirect unauthenticated users to login', async () => {
      // Mock failed session check
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        json: async () => ({ success: false }),
      });

      const TestComponent = () => <div>Protected Content</div>;

      render(
        <GlobalStateProvider>
          <RouteGuard>
            <TestComponent />
          </RouteGuard>
        </GlobalStateProvider>
      );

      await waitFor(() => {
        expect(mockRouter.push).toHaveBeenCalledWith('/login');
      });
    });

    it('should allow authenticated users to access protected routes', async () => {
      const TestComponent = () => <div data-testid="protected-content">Protected Content</div>;

      render(
        <GlobalStateProvider>
          <RouteGuard>
            <TestComponent />
          </RouteGuard>
        </GlobalStateProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('protected-content')).toBeInTheDocument();
      });
    });
  });

  describe('Layout Integration', () => {
    it('should render layout with authenticated user', async () => {
      const TestComponent = () => <div data-testid="page-content">Page Content</div>;

      render(
        <GlobalStateProvider>
          <Layout>
            <TestComponent />
          </Layout>
        </GlobalStateProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('page-content')).toBeInTheDocument();
      });

      // Should show sidebar and header
      expect(screen.getByText('QR Admin')).toBeInTheDocument();
      expect(screen.getByText('Test User')).toBeInTheDocument();
    });
  });

  describe('Performance Monitoring', () => {
    it('should record performance metrics', () => {
      const initialMetricsCount = performanceMonitor.getMetrics().length;
      
      performanceMonitor.recordMetric('test-metric', 100);
      
      const metrics = performanceMonitor.getMetrics();
      expect(metrics.length).toBe(initialMetricsCount + 1);
      
      const testMetric = metrics.find(m => m.name === 'test-metric');
      expect(testMetric).toBeDefined();
      expect(testMetric?.duration).toBe(100);
    });

    it('should calculate average metrics correctly', () => {
      performanceMonitor.clearMetrics();
      
      performanceMonitor.recordMetric('avg-test', 100);
      performanceMonitor.recordMetric('avg-test', 200);
      performanceMonitor.recordMetric('avg-test', 300);
      
      const average = performanceMonitor.getAverageMetric('avg-test');
      expect(average).toBe(200);
    });
  });

  describe('Error Tracking', () => {
    it('should capture and track errors', () => {
      const initialErrorsCount = errorTracker.getErrors().length;
      
      const errorId = errorTracker.captureError(new Error('Test error'), { test: true });
      
      const errors = errorTracker.getErrors();
      expect(errors.length).toBe(initialErrorsCount + 1);
      
      const capturedError = errorTracker.getErrorById(errorId);
      expect(capturedError).toBeDefined();
      expect(capturedError?.message).toBe('Test error');
      expect(capturedError?.context).toEqual({ test: true });
    });

    it('should provide error statistics', () => {
      errorTracker.clearErrors();
      
      errorTracker.captureError(new Error('Error 1'), {}, 'low');
      errorTracker.captureError(new Error('Error 2'), {}, 'high');
      errorTracker.captureError(new Error('Error 1'), {}, 'medium'); // Duplicate message
      
      const stats = errorTracker.getErrorStats();
      expect(stats.total).toBe(3);
      expect(stats.severityCounts.low).toBe(1);
      expect(stats.severityCounts.high).toBe(1);
      expect(stats.severityCounts.medium).toBe(1);
      expect(stats.mostCommonErrors[0].message).toBe('Error 1');
      expect(stats.mostCommonErrors[0].count).toBe(2);
    });
  });

  describe('Configuration', () => {
    it('should provide correct configuration values', () => {
      expect(config.name).toBe('QR Admin Panel');
      expect(config.ui.defaultTheme).toBe('white');
      expect(config.pagination.defaultPageSize).toBe(20);
      expect(config.qr.codeLength).toBe(8);
    });

    it('should have environment-specific settings', () => {
      // In test environment
      expect(config.api.timeout).toBe(5000);
      expect(config.auth.sessionTimeout).toBe(60000);
      expect(config.ui.toastDuration).toBe(1000);
    });
  });

  describe('API Integration', () => {
    it('should handle API errors gracefully', async () => {
      const TestComponent = () => {
        const { useAppState } = require('@/contexts/GlobalStateProvider');
        const { executeApiRequest } = useAppState();

        const handleApiCall = () => {
          executeApiRequest('test-api', async () => {
            throw new Error('API Error');
          }, {
            showErrorToast: false, // Disable toast for test
          });
        };

        return (
          <button onClick={handleApiCall} data-testid="api-button">
            Call API
          </button>
        );
      };

      render(
        <GlobalStateProvider>
          <TestComponent />
        </GlobalStateProvider>
      );

      fireEvent.click(screen.getByTestId('api-button'));

      // Should not crash the application
      await waitFor(() => {
        expect(screen.getByTestId('api-button')).toBeInTheDocument();
      });
    });
  });
});

describe('Code Splitting', () => {
  it('should load dynamic components', async () => {
    // Test that dynamic imports work
    const { DynamicStatsCards } = await import('@/lib/dynamic-imports');
    
    expect(DynamicStatsCards).toBeDefined();
    expect(typeof DynamicStatsCards).toBe('object'); // Dynamic component
  });
});

describe('Routing Configuration', () => {
  it('should provide correct route access based on user role', () => {
    const { hasRouteAccess, getAccessibleRoutes } = require('@/lib/routes');
    
    // Super admin should have access to all routes
    expect(hasRouteAccess('/dashboard', 'super_admin')).toBe(true);
    expect(hasRouteAccess('/users', 'super_admin')).toBe(true);
    expect(hasRouteAccess('/customers', 'super_admin')).toBe(true);
    
    // QR manager should not have access to users
    expect(hasRouteAccess('/users', 'qr_manager')).toBe(false);
    expect(hasRouteAccess('/qr', 'qr_manager')).toBe(true);
    
    // Analyst should not have access to QR management
    expect(hasRouteAccess('/qr', 'analyst')).toBe(false);
    expect(hasRouteAccess('/customers', 'analyst')).toBe(true);
    
    const superAdminRoutes = getAccessibleRoutes('super_admin');
    const analystRoutes = getAccessibleRoutes('analyst');
    
    expect(superAdminRoutes.length).toBeGreaterThan(analystRoutes.length);
  });
});