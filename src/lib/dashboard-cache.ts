/**
 * Dashboard Cache Management
 * 
 * Provides centralized caching functionality for dashboard analytics endpoints
 * with configurable TTL, automatic cleanup, and cache invalidation strategies.
 */

interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
  ttl: number;
  key: string;
}

interface CacheConfig {
  defaultTTL: number;
  maxSize: number;
  cleanupInterval: number;
}

class DashboardCache {
  private cache = new Map<string, CacheEntry>();
  private config: CacheConfig;
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(config: Partial<CacheConfig> = {}) {
    this.config = {
      defaultTTL: 5 * 60 * 1000, // 5 minutes default
      maxSize: 1000,
      cleanupInterval: 10 * 60 * 1000, // 10 minutes
      ...config
    };

    this.startCleanupTimer();
  }

  /**
   * Get cached data if valid
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return null;
    }

    // Check if entry has expired
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.data as T;
  }

  /**
   * Set cache entry with optional TTL
   */
  set<T>(key: string, data: T, ttl?: number): void {
    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl: ttl || this.config.defaultTTL,
      key
    };

    this.cache.set(key, entry);

    // Enforce max size by removing oldest entries
    if (this.cache.size > this.config.maxSize) {
      this.evictOldest();
    }
  }

  /**
   * Check if key exists and is valid
   */
  has(key: string): boolean {
    return this.get(key) !== null;
  }

  /**
   * Delete specific cache entry
   */
  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Clear cache entries matching pattern
   */
  clearPattern(pattern: string | RegExp): number {
    let cleared = 0;
    const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;

    for (const key of Array.from(this.cache.keys())) {
      if (regex.test(key)) {
        this.cache.delete(key);
        cleared++;
      }
    }

    return cleared;
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    size: number;
    maxSize: number;
    hitRate: number;
    entries: Array<{ key: string; age: number; ttl: number }>;
  } {
    const now = Date.now();
    const entries = Array.from(this.cache.values()).map(entry => ({
      key: entry.key,
      age: now - entry.timestamp,
      ttl: entry.ttl
    }));

    return {
      size: this.cache.size,
      maxSize: this.config.maxSize,
      hitRate: 0, // Would need hit/miss tracking for accurate calculation
      entries
    };
  }

  /**
   * Generate cache key from object
   */
  generateKey(prefix: string, params: Record<string, any>): string {
    const sortedParams = Object.keys(params)
      .sort()
      .reduce((result, key) => {
        result[key] = params[key];
        return result;
      }, {} as Record<string, any>);

    return `${prefix}:${JSON.stringify(sortedParams)}`;
  }

  /**
   * Invalidate cache entries related to specific resources
   */
  invalidateByResource(resourceType: string, resourceId?: string): number {
    const pattern = resourceId 
      ? new RegExp(`${resourceType}.*${resourceId}`)
      : new RegExp(`${resourceType}`);
    
    return this.clearPattern(pattern);
  }

  /**
   * Remove expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    let removed = 0;

    for (const [key, entry] of Array.from(this.cache.entries())) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
        removed++;
      }
    }

    console.log(`Dashboard cache cleanup: removed ${removed} expired entries`);
  }

  /**
   * Remove oldest entries when cache is full
   */
  private evictOldest(): void {
    const entries = Array.from(this.cache.entries());
    entries.sort(([, a], [, b]) => a.timestamp - b.timestamp);

    // Remove oldest 10% of entries
    const toRemove = Math.ceil(entries.length * 0.1);
    for (let i = 0; i < toRemove; i++) {
      this.cache.delete(entries[i][0]);
    }
  }

  /**
   * Start automatic cleanup timer
   */
  private startCleanupTimer(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }

    this.cleanupTimer = setInterval(() => {
      this.cleanup();
    }, this.config.cleanupInterval);
  }

  /**
   * Stop cleanup timer
   */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.clear();
  }
}

// Create singleton instance
export const dashboardCache = new DashboardCache({
  defaultTTL: 5 * 60 * 1000,  // 5 minutes
  maxSize: 500,               // 500 entries max
  cleanupInterval: 10 * 60 * 1000 // 10 minutes cleanup
});

// Cache TTL constants for different data types
export const CACHE_TTL = {
  DASHBOARD_STATS: 5 * 60 * 1000,    // 5 minutes
  TRENDS: 10 * 60 * 1000,            // 10 minutes
  PERFORMANCE: 15 * 60 * 1000,       // 15 minutes
  REVIEWS: 10 * 60 * 1000,           // 10 minutes
  METRICS: 5 * 60 * 1000,            // 5 minutes
  REAL_TIME: 1 * 60 * 1000,          // 1 minute
} as const;

// Cache key prefixes
export const CACHE_KEYS = {
  DASHBOARD_STATS: 'dashboard:stats',
  TRENDS: 'dashboard:trends',
  PERFORMANCE: 'dashboard:performance',
  REVIEWS: 'dashboard:reviews',
  METRICS: 'dashboard:metrics',
} as const;

// Helper functions for common cache operations
export const cacheHelpers = {
  /**
   * Get or set dashboard stats with caching
   */
  async getOrSetDashboardStats<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttl = CACHE_TTL.DASHBOARD_STATS
  ): Promise<T> {
    const cached = dashboardCache.get<T>(key);
    if (cached) {
      return cached;
    }

    const data = await fetcher();
    dashboardCache.set(key, data, ttl);
    return data;
  },

  /**
   * Invalidate all dashboard-related cache
   */
  invalidateDashboard(): void {
    dashboardCache.clearPattern(/^dashboard:/);
  },

  /**
   * Invalidate cache when data changes
   */
  invalidateOnDataChange(resourceType: 'qr_codes' | 'customers' | 'reviews' | 'users'): void {
    // Invalidate relevant dashboard cache entries
    switch (resourceType) {
      case 'qr_codes':
        dashboardCache.clearPattern(/dashboard:(stats|trends|performance)/);
        break;
      case 'customers':
        dashboardCache.clearPattern(/dashboard:(stats|performance)/);
        break;
      case 'reviews':
        dashboardCache.clearPattern(/dashboard:(stats|reviews)/);
        break;
      case 'users':
        // Users don't typically affect dashboard stats
        break;
    }
  }
};

export default dashboardCache;