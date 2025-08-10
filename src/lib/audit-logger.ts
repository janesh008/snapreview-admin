import { NextApiRequest, NextApiResponse } from 'next';
import { db } from './db';
import { SecurityUtils } from './security';

// Audit log entry interface
export interface AuditLogEntry {
  id?: string;
  user_id?: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  details?: any;
  ip_address?: string;
  user_agent?: string;
  created_at?: string;
}

// Audit log levels
export enum AuditLevel {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

// Audit log actions
export enum AuditAction {
  // Authentication actions
  LOGIN_SUCCESS = 'login_success',
  LOGIN_FAILED = 'login_failed',
  LOGOUT = 'logout',
  REGISTER = 'register',
  PASSWORD_CHANGE = 'password_change',
  
  // User management actions
  USER_CREATE = 'user_create',
  USER_UPDATE = 'user_update',
  USER_DELETE = 'user_delete',
  USER_ROLE_CHANGE = 'user_role_change',
  
  // QR code actions
  QR_CREATE = 'qr_create',
  QR_UPDATE = 'qr_update',
  QR_DELETE = 'qr_delete',
  QR_BULK_CREATE = 'qr_bulk_create',
  QR_BULK_DELETE = 'qr_bulk_delete',
  QR_SCAN = 'qr_scan',
  
  // Data export actions
  DATA_EXPORT = 'data_export',
  BULK_IMPORT = 'bulk_import',
  
  // Security actions
  UNAUTHORIZED_ACCESS = 'unauthorized_access',
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  
  // System actions
  SYSTEM_ERROR = 'system_error',
  API_ERROR = 'api_error',
}

// Resource types
export enum ResourceType {
  USER = 'user',
  QR_CODE = 'qr_code',
  CUSTOMER = 'customer',
  BUSINESS = 'business',
  EXPORT = 'export',
  SYSTEM = 'system',
  API = 'api',
}

// Audit logger service
export class AuditLogger {
  /**
   * Log an audit entry to the database
   */
  static async log(entry: AuditLogEntry): Promise<void> {
    try {
      const query = `
        INSERT INTO activity_logs (
          user_id, action, resource_type, resource_id, 
          details, ip_address, user_agent, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      `;
      
      const values = [
        entry.user_id || null,
        entry.action,
        entry.resource_type,
        entry.resource_id || null,
        entry.details ? JSON.stringify(entry.details) : null,
        entry.ip_address || null,
        entry.user_agent || null,
      ];
      
      await db.query(query, values);
    } catch (error) {
      // Log to console if database logging fails
      console.error('Audit logging failed:', error);
      console.error('Audit entry:', entry);
    }
  }

  /**
   * Log authentication events
   */
  static async logAuth(
    action: AuditAction,
    req: NextApiRequest,
    userId?: string,
    details?: any
  ): Promise<void> {
    await this.log({
      user_id: userId,
      action,
      resource_type: ResourceType.USER,
      resource_id: userId,
      details: {
        ...details,
        timestamp: new Date().toISOString(),
      },
      ip_address: SecurityUtils.getClientIp(req),
      user_agent: req.headers['user-agent'] || 'unknown',
    });
  }

  /**
   * Log user management events
   */
  static async logUserManagement(
    action: AuditAction,
    req: NextApiRequest,
    actorUserId: string,
    targetUserId?: string,
    details?: any
  ): Promise<void> {
    await this.log({
      user_id: actorUserId,
      action,
      resource_type: ResourceType.USER,
      resource_id: targetUserId,
      details: {
        ...details,
        actor_user_id: actorUserId,
        target_user_id: targetUserId,
        timestamp: new Date().toISOString(),
      },
      ip_address: SecurityUtils.getClientIp(req),
      user_agent: req.headers['user-agent'] || 'unknown',
    });
  }

  /**
   * Log QR code events
   */
  static async logQrCode(
    action: AuditAction,
    req: NextApiRequest,
    userId: string,
    qrCodeId?: string,
    details?: any
  ): Promise<void> {
    await this.log({
      user_id: userId,
      action,
      resource_type: ResourceType.QR_CODE,
      resource_id: qrCodeId,
      details: {
        ...details,
        timestamp: new Date().toISOString(),
      },
      ip_address: SecurityUtils.getClientIp(req),
      user_agent: req.headers['user-agent'] || 'unknown',
    });
  }

  /**
   * Log data export events
   */
  static async logDataExport(
    req: NextApiRequest,
    userId: string,
    exportType: string,
    details?: any
  ): Promise<void> {
    await this.log({
      user_id: userId,
      action: AuditAction.DATA_EXPORT,
      resource_type: ResourceType.EXPORT,
      details: {
        export_type: exportType,
        ...details,
        timestamp: new Date().toISOString(),
      },
      ip_address: SecurityUtils.getClientIp(req),
      user_agent: req.headers['user-agent'] || 'unknown',
    });
  }

  /**
   * Log security events
   */
  static async logSecurity(
    action: AuditAction,
    req: NextApiRequest,
    userId?: string,
    details?: any
  ): Promise<void> {
    await this.log({
      user_id: userId,
      action,
      resource_type: ResourceType.SYSTEM,
      details: {
        ...details,
        endpoint: req.url,
        method: req.method,
        timestamp: new Date().toISOString(),
      },
      ip_address: SecurityUtils.getClientIp(req),
      user_agent: req.headers['user-agent'] || 'unknown',
    });
  }

  /**
   * Log API errors
   */
  static async logApiError(
    req: NextApiRequest,
    error: any,
    userId?: string,
    details?: any
  ): Promise<void> {
    await this.log({
      user_id: userId,
      action: AuditAction.API_ERROR,
      resource_type: ResourceType.API,
      details: {
        error_message: error.message || 'Unknown error',
        error_stack: error.stack || 'No stack trace',
        endpoint: req.url,
        method: req.method,
        ...details,
        timestamp: new Date().toISOString(),
      },
      ip_address: SecurityUtils.getClientIp(req),
      user_agent: req.headers['user-agent'] || 'unknown',
    });
  }

  /**
   * Log system events
   */
  static async logSystem(
    action: string,
    details?: any,
    userId?: string
  ): Promise<void> {
    await this.log({
      user_id: userId,
      action,
      resource_type: ResourceType.SYSTEM,
      details: {
        ...details,
        timestamp: new Date().toISOString(),
      },
    });
  }

  /**
   * Get audit logs with filtering and pagination
   */
  static async getAuditLogs(options: {
    userId?: string;
    action?: string;
    resourceType?: string;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
  }): Promise<{ logs: AuditLogEntry[]; total: number }> {
    try {
      let whereConditions: string[] = [];
      let queryParams: any[] = [];
      let paramIndex = 1;

      // Build WHERE conditions
      if (options.userId) {
        whereConditions.push(`user_id = $${paramIndex++}`);
        queryParams.push(options.userId);
      }

      if (options.action) {
        whereConditions.push(`action = $${paramIndex++}`);
        queryParams.push(options.action);
      }

      if (options.resourceType) {
        whereConditions.push(`resource_type = $${paramIndex++}`);
        queryParams.push(options.resourceType);
      }

      if (options.startDate) {
        whereConditions.push(`created_at >= $${paramIndex++}`);
        queryParams.push(options.startDate);
      }

      if (options.endDate) {
        whereConditions.push(`created_at <= $${paramIndex++}`);
        queryParams.push(options.endDate);
      }

      const whereClause = whereConditions.length > 0 
        ? `WHERE ${whereConditions.join(' AND ')}`
        : '';

      // Get total count
      const countQuery = `
        SELECT COUNT(*) as total
        FROM activity_logs
        ${whereClause}
      `;
      
      const countResult = await db.query(countQuery, queryParams);
      const total = parseInt(countResult[0].total);

      // Get logs with pagination
      const limit = options.limit || 50;
      const offset = options.offset || 0;

      const logsQuery = `
        SELECT 
          id, user_id, action, resource_type, resource_id,
          details, ip_address, user_agent, created_at
        FROM activity_logs
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT $${paramIndex++} OFFSET $${paramIndex++}
      `;

      queryParams.push(limit, offset);
      const logsResult = await db.query(logsQuery, queryParams);

      const logs = logsResult.map((row: any) => ({
        ...row,
        details: row.details ? JSON.parse(row.details) : null,
      }));

      return { logs, total };
    } catch (error) {
      console.error('Error fetching audit logs:', error);
      throw new Error('Failed to fetch audit logs');
    }
  }

  /**
   * Clean up old audit logs (for maintenance)
   */
  static async cleanupOldLogs(daysToKeep: number = 90): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      const query = `
        DELETE FROM activity_logs
        WHERE created_at < $1
      `;

      const result = await db.query(query, [cutoffDate]);
      return result.length || 0;
    } catch (error) {
      console.error('Error cleaning up audit logs:', error);
      throw new Error('Failed to cleanup audit logs');
    }
  }
}

// Audit logging middleware
export function auditLogging() {
  return function (
    handler: (req: NextApiRequest & { user?: any }, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest & { user?: any }, res: NextApiResponse) => {
      const startTime = Date.now();
      
      try {
        // Execute the handler
        await handler(req, res);
        
        // Log successful API calls for sensitive endpoints
        const sensitiveEndpoints = ['/api/users', '/api/qr', '/api/export'];
        const isSensitive = sensitiveEndpoints.some(endpoint => 
          req.url?.startsWith(endpoint)
        );
        
        if (isSensitive && req.method !== 'GET') {
          await AuditLogger.log({
            user_id: req.user?.id,
            action: `api_${req.method?.toLowerCase()}_success`,
            resource_type: ResourceType.API,
            details: {
              endpoint: req.url,
              method: req.method,
              duration_ms: Date.now() - startTime,
              status: res.statusCode,
            },
            ip_address: SecurityUtils.getClientIp(req),
            user_agent: req.headers['user-agent'] || 'unknown',
          });
        }
      } catch (error) {
        // Log API errors
        await AuditLogger.logApiError(req, error, req.user?.id, {
          duration_ms: Date.now() - startTime,
        });
        
        throw error; // Re-throw the error
      }
    };
  };
}