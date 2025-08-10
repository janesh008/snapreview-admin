'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useSession } from '@/contexts/SessionContext';
import { hasRouteAccess } from '@/lib/routes';
import { LoadingSpinner } from '../ui/LoadingSpinner';

interface RouteGuardProps {
  children: React.ReactNode;
}

export function RouteGuard({ children }: RouteGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useSession();
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !isAuthLoading) {
      const publicRoutes = ['/login', '/404', '/_error'];
      const isPublicRoute = publicRoutes.includes(pathname || '');

      if (!isAuthenticated && !isPublicRoute) {
        // Redirect to login if not authenticated and trying to access a protected route
        router.push('/login');
      } else if (isAuthenticated && user && !isPublicRoute) {
        // Check role-based access for protected routes
        const hasAccess = hasRouteAccess(pathname || '', user.role);
        if (!hasAccess) {
          // Redirect to dashboard if user doesn't have access to current route       
          router.push('/dashboard');
        }
      } else if (isAuthenticated && user && pathname === '/login') {
        // If authenticated, redirect from login page to dashboard
        router.push('/dashboard');
      }
    }
  }, [isAuthenticated, isAuthLoading, user, router, isClient, pathname]);

  // Show loading while checking authentication
  if (!isClient || isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-dark-900">
        <LoadingSpinner size="xl" />
      </div>
    );
  }

  return <>{children}</>;
}

// Higher-order component for page-level route protection
export function withRouteGuard<P extends object>(
  WrappedComponent: React.ComponentType<P>
) {
  return function GuardedComponent(props: P) {
    return (
      <RouteGuard>
        <WrappedComponent {...props} />
      </RouteGuard>
    );
  };
}