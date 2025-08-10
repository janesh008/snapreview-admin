import { UserRole as UserRoleEnum } from '@/types/database';

export interface RouteConfig {
  path: string;
  title: string;
  icon: string;
  description: string;
  requiredRoles?: UserRoleEnum['role'][];
  isPublic?: boolean;
}

// Define all application routes
export const routes: Record<string, RouteConfig> = {
  // Public routes
  login: {
    path: '/login',
    title: 'Login',
    icon: 'login',
    description: 'Sign in to your account',
    isPublic: true,
  },

  // Protected routes
  dashboard: {
    path: '/dashboard',
    title: 'Dashboard',
    icon: 'dashboard',
    description: 'Overview and analytics',
    requiredRoles: ['super_admin', 'admin', 'analyst', 'qr_manager'],
  },
  
  customers: {
    path: '/customers',
    title: 'Customers',
    icon: 'users',
    description: 'Customer analytics and management',
    requiredRoles: ['super_admin', 'admin', 'analyst'],
  },
  
  qr: {
    path: '/qr',
    title: 'QR Codes',
    icon: 'qr-code',
    description: 'Generate and manage QR codes',
    requiredRoles: ['super_admin', 'admin', 'qr_manager'],
  },
  
  users: {
    path: '/users',
    title: 'Users',
    icon: 'user-group',
    description: 'User management and roles',
    requiredRoles: ['super_admin', 'admin'],
  },
  
  settings: {
    path: '/settings',
    title: 'Settings',
    icon: 'cog',
    description: 'Application settings',
    requiredRoles: ['super_admin', 'admin'],
  },
};

// Get routes accessible to a specific role
export function getAccessibleRoutes(userRole?: UserRoleEnum['role']): RouteConfig[] {
  if (!userRole) return [];
  
  return Object.values(routes).filter(route => {
    if (route.isPublic) return false; // Don't include public routes in navigation
    return !route.requiredRoles || route.requiredRoles.includes(userRole);
  });
}

// Check if user has access to a specific route
export function hasRouteAccess(routePath: string, userRole?: UserRoleEnum['role']): boolean {
  const route = Object.values(routes).find(r => r.path === routePath);
  if (!route) return false;
  
  if (route.isPublic) return true;
  if (!userRole) return false;
  
  return !route.requiredRoles || route.requiredRoles.includes(userRole);
}

// Navigation items for sidebar
export const navigationItems = [
  {
    name: 'Dashboard',
    href: '/dashboard',
    icon: 'ChartBarIcon',
    requiredRoles: ['super_admin', 'admin', 'analyst', 'qr_manager'],
  },
  {
    name: 'Customers',
    href: '/customers',
    icon: 'UsersIcon',
    requiredRoles: ['super_admin', 'admin', 'analyst'],
  },
  {
    name: 'QR Codes',
    href: '/qr',
    icon: 'QrCodeIcon',
    requiredRoles: ['super_admin', 'admin', 'qr_manager'],
  },
  {
    name: 'Users',
    href: '/users',
    icon: 'UserGroupIcon',
    requiredRoles: ['super_admin', 'admin'],
  },
  {
    name: 'Settings',
    href: '/settings',
    icon: 'CogIcon',
    requiredRoles: ['super_admin', 'admin'],
  },
];

// Get filtered navigation items based on user role
export function getNavigationItems(userRole?: UserRoleEnum['role']) {
  if (!userRole) return [];
  
  return navigationItems.filter(item => 
    item.requiredRoles.includes(userRole)
  );
}