import { db } from './db';

// Pagination interface
export interface PaginationOptions {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// Database utility functions
export class DatabaseUtils {
  // Build pagination query
  static buildPaginationQuery(
    baseQuery: string,
    options: PaginationOptions,
    countQuery?: string
  ): { query: string; countQuery: string; offset: number } {
    const { page, limit, sortBy, sortOrder = 'DESC' } = options;
    const offset = (page - 1) * limit;

    let query = baseQuery;
    
    if (sortBy) {
      query += ` ORDER BY ${sortBy} ${sortOrder}`;
    }
    
    query += ` LIMIT ${limit} OFFSET ${offset}`;

    const finalCountQuery = countQuery || baseQuery.replace(/SELECT .+ FROM/, 'SELECT COUNT(*) as total FROM');

    return { query, countQuery: finalCountQuery, offset };
  }

  // Execute paginated query
  static async executePaginatedQuery<T>(
    baseQuery: string,
    params: any[],
    options: PaginationOptions,
    countQuery?: string
  ): Promise<PaginatedResult<T>> {
    const { query, countQuery: finalCountQuery } = this.buildPaginationQuery(baseQuery, options, countQuery);

    // Execute both queries in parallel
    const [data, countResult] = await Promise.all([
      db.query<T>(query, params),
      db.queryOne<{ total: string }>(finalCountQuery, params)
    ]);

    const total = parseInt(countResult?.total || '0');
    const totalPages = Math.ceil(total / options.limit);

    return {
      data,
      pagination: {
        page: options.page,
        limit: options.limit,
        total,
        totalPages,
        hasNext: options.page < totalPages,
        hasPrev: options.page > 1,
      },
    };
  }

  // Build search conditions
  static buildSearchConditions(
    searchFields: string[],
    searchTerm: string,
    paramIndex: number = 1
  ): { condition: string; params: any[] } {
    if (!searchTerm || searchFields.length === 0) {
      return { condition: '', params: [] };
    }

    const conditions = searchFields.map(field => `${field} ILIKE $${paramIndex}`);
    const condition = `(${conditions.join(' OR ')})`;
    const params = [`%${searchTerm}%`];

    return { condition, params };
  }

  // Build filter conditions
  static buildFilterConditions(
    filters: Record<string, any>,
    startParamIndex: number = 1
  ): { conditions: string[]; params: any[] } {
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = startParamIndex;

    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        if (Array.isArray(value)) {
          // Handle array filters (IN clause)
          const placeholders = value.map(() => `$${paramIndex++}`).join(', ');
          conditions.push(`${key} IN (${placeholders})`);
          params.push(...value);
        } else if (typeof value === 'object' && value.operator) {
          // Handle complex filters with operators
          conditions.push(`${key} ${value.operator} $${paramIndex++}`);
          params.push(value.value);
        } else {
          // Handle simple equality filters
          conditions.push(`${key} = $${paramIndex++}`);
          params.push(value);
        }
      }
    });

    return { conditions, params };
  }

  // Generate unique code
  static generateUniqueCode(length: number = 8): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  // Check if code exists in table
  static async isCodeUnique(table: string, column: string, code: string): Promise<boolean> {
    const query = `SELECT 1 FROM ${table} WHERE ${column} = $1 LIMIT 1`;
    const result = await db.queryOne(query, [code]);
    return !result;
  }

  // Generate unique code with collision detection
  static async generateUniqueCodeForTable(
    table: string,
    column: string,
    length: number = 8,
    maxAttempts: number = 10
  ): Promise<string> {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const code = this.generateUniqueCode(length);
      const isUnique = await this.isCodeUnique(table, column, code);
      
      if (isUnique) {
        return code;
      }
    }
    
    throw new Error(`Failed to generate unique code after ${maxAttempts} attempts`);
  }

  // Bulk insert with conflict handling
  static async bulkInsert<T>(
    table: string,
    columns: string[],
    data: T[][],
    onConflict?: string
  ): Promise<void> {
    if (data.length === 0) return;

    const placeholders = data.map((_, rowIndex) => {
      const rowPlaceholders = columns.map((_, colIndex) => `$${rowIndex * columns.length + colIndex + 1}`);
      return `(${rowPlaceholders.join(', ')})`;
    }).join(', ');

    const values = data.flat();
    const conflictClause = onConflict ? ` ON CONFLICT ${onConflict}` : '';
    
    const query = `
      INSERT INTO ${table} (${columns.join(', ')})
      VALUES ${placeholders}
      ${conflictClause}
    `;

    await db.query(query, values);
  }

  // Execute query with retry logic
  static async executeWithRetry<T>(
    queryFn: () => Promise<T>,
    maxRetries: number = 3,
    delay: number = 1000
  ): Promise<T> {
    let lastError: Error;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await queryFn();
      } catch (error) {
        lastError = error as Error;
        
        if (attempt === maxRetries) {
          break;
        }

        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, attempt)));
      }
    }

    throw lastError!;
  }

  // Health check for database
  static async healthCheck(): Promise<{
    status: 'healthy' | 'unhealthy';
    latency: number;
    error?: string;
  }> {
    const startTime = Date.now();
    
    try {
      await db.query('SELECT 1');
      const latency = Date.now() - startTime;
      
      return {
        status: 'healthy',
        latency,
      };
    } catch (error) {
      const latency = Date.now() - startTime;
      
      return {
        status: 'unhealthy',
        latency,
        error: (error as Error).message,
      };
    }
  }
}