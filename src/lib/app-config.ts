// Application configuration and constants

export const APP_CONFIG = {
  // Application metadata
  name: 'QR Admin Panel',
  description: 'Admin panel for QR-based AI Review Platform',
  version: '1.0.0',
  
  // API configuration
  api: {
    baseUrl: process.env.NEXT_PUBLIC_API_URL || '',
    timeout: 30000, // 30 seconds
    retryAttempts: 3,
    retryDelay: 1000, // 1 second
  },
  
  // Authentication configuration
  auth: {
    sessionTimeout: 24 * 60 * 60 * 1000, // 24 hours
    refreshInterval: 5 * 60 * 1000, // 5 minutes
    loginRedirect: '/dashboard',
    logoutRedirect: '/login',
  },
  
  // UI configuration
  ui: {
    defaultTheme: 'white',
    sidebarWidth: 256,
    headerHeight: 64,
    toastDuration: 5000,
    loadingDebounce: 200,
  },
  
  // Performance configuration
  performance: {
    enableMetrics: process.env.NODE_ENV === 'development',
    chunkSizeWarning: 250000, // 250KB
    bundleSizeWarning: 1000000, // 1MB
    apiResponseWarning: 2000, // 2 seconds
  },
  
  // Feature flags
  features: {
    enableAnalytics: process.env.NODE_ENV === 'production',
    enableErrorReporting: process.env.NODE_ENV === 'production',
    enablePerformanceMonitoring: true,
    enableDarkMode: true,
    enableBulkOperations: true,
    enableExport: true,
  },
  
  // Pagination defaults
  pagination: {
    defaultPageSize: 20,
    maxPageSize: 100,
    pageSizeOptions: [10, 20, 50, 100],
  },
  
  // File upload limits
  upload: {
    maxFileSize: 10 * 1024 * 1024, // 10MB
    allowedTypes: ['text/csv', 'application/json'],
    maxBulkImport: 1000,
  },
  
  // QR Code configuration
  qr: {
    codeLength: 8,
    maxBulkGeneration: 1000,
    imageFormats: ['png', 'svg'] as const,
    defaultSize: 256,
  },
  
  // Cache configuration
  cache: {
    dashboardTTL: 5 * 60 * 1000, // 5 minutes
    userDataTTL: 15 * 60 * 1000, // 15 minutes
    staticDataTTL: 60 * 60 * 1000, // 1 hour
  },
  
  // Rate limiting
  rateLimit: {
    api: 100, // requests per minute
    auth: 5, // login attempts per minute
    export: 5, // exports per hour
    bulkOperations: 10, // bulk operations per hour
  },
  
  // Development configuration
  development: {
    enableDebugLogs: process.env.NODE_ENV === 'development',
    enableMockData: process.env.NEXT_PUBLIC_ENABLE_MOCKS === 'true',
    enableErrorDemo: process.env.NODE_ENV === 'development',
  },
};

// Environment-specific overrides
export const getConfig = () => {
  const config = { ...APP_CONFIG };
  
  // Production overrides
  if (process.env.NODE_ENV === 'production') {
    config.api = { ...config.api, timeout: 15000 }; // Shorter timeout in production
    config.performance = { ...config.performance, enableMetrics: false };
    config.development = { ...config.development, enableDebugLogs: false };
  }
  
  // Test environment overrides
  if (process.env.NODE_ENV === 'test') {
    config.api = { ...config.api, timeout: 5000 };
    config.auth = { ...config.auth, sessionTimeout: 60000 }; // 1 minute for tests
    config.ui = { ...config.ui, toastDuration: 1000 };
  }
  
  return config;
};

// Type-safe config access
export type AppConfig = typeof APP_CONFIG;
export const config = getConfig();