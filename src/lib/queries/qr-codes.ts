import { db } from '../db';
import { DatabaseUtils, PaginatedResult } from '../database-utils';
import { QRCode, QRCodeWithBusiness, QRCodeScan, BulkImportResult } from '../../types/database';
import { QRCodeFiltersRequest, CreateQRCodeRequest, UpdateQRCodeRequest } from '../validation';

export class QRCodeQueries {
  // Create a new QR code
  static async create(data: CreateQRCodeRequest & { created_by: string }): Promise<QRCode> {
    const code = await DatabaseUtils.generateUniqueCodeForTable('qr_codes', 'code', 8);
    const fullUrl = `https://review.snapreview.ai/${code}`;

    const query = `
      INSERT INTO qr_codes (code, business_id, target_url, full_url, created_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;

    const result = await db.queryOne<QRCode>(query, [
      code,
      data.business_id,
      data.target_url,
      fullUrl,
      data.created_by,
    ]);

    if (!result) {
      throw new Error('Failed to create QR code');
    }

    return result;
  }

  // Bulk create QR codes
  static async bulkCreate(data: CreateQRCodeRequest & { created_by: string }): Promise<QRCode[]> {
    const quantity = data.quantity || 1;
    const qrCodes: QRCode[] = [];

    // Generate unique codes in batch
    const codes: string[] = [];
    for (let i = 0; i < quantity; i++) {
      const code = await DatabaseUtils.generateUniqueCodeForTable('qr_codes', 'code', 8);
      codes.push(code);
    }

    // Prepare bulk insert data
    const insertData = codes.map(code => [
      code,
      data.business_id,
      data.target_url,
      `https://review.snapreview.ai/${code}`,
      data.created_by,
    ]);

    const query = `
      INSERT INTO qr_codes (code, business_id, target_url, full_url, created_by)
      VALUES ${insertData.map((_, index) => `($${index * 5 + 1}, $${index * 5 + 2}, $${index * 5 + 3}, $${index * 5 + 4}, $${index * 5 + 5})`).join(', ')}
      RETURNING *
    `;

    const result = await db.query<QRCode>(query, insertData.flat());
    return result;
  }

  // Get QR code by ID
  static async getById(id: string): Promise<QRCodeWithBusiness | null> {
    const query = `
      SELECT 
        qr.*,
        b.name as business_name,
        b.type as business_type
      FROM qr_codes qr
      LEFT JOIN businesses b ON qr.business_id = b.id
      WHERE qr.id = $1
    `;

    return await db.queryOne<QRCodeWithBusiness>(query, [id]);
  }

  // Get QR code by code
  static async getByCode(code: string): Promise<QRCodeWithBusiness | null> {
    const query = `
      SELECT 
        qr.*,
        b.name as business_name,
        b.type as business_type
      FROM qr_codes qr
      LEFT JOIN businesses b ON qr.business_id = b.id
      WHERE qr.code = $1
    `;

    return await db.queryOne<QRCodeWithBusiness>(query, [code]);
  }

  // Get paginated list of QR codes with filters
  static async getList(filters: QRCodeFiltersRequest): Promise<PaginatedResult<QRCodeWithBusiness>> {
    let baseQuery = `
      SELECT 
        qr.*,
        b.name as business_name,
        b.type as business_type
      FROM qr_codes qr
      LEFT JOIN businesses b ON qr.business_id = b.id
    `;

    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    // Apply filters
    if (filters.code) {
      conditions.push(`qr.code ILIKE $${paramIndex++}`);
      params.push(`%${filters.code}%`);
    }

    if (filters.business_name) {
      conditions.push(`b.name ILIKE $${paramIndex++}`);
      params.push(`%${filters.business_name}%`);
    }

    if (filters.is_active !== undefined) {
      conditions.push(`qr.is_active = $${paramIndex++}`);
      params.push(filters.is_active);
    }

    if (filters.created_from) {
      conditions.push(`qr.created_at >= $${paramIndex++}`);
      params.push(filters.created_from);
    }

    if (filters.created_to) {
      conditions.push(`qr.created_at <= $${paramIndex++}`);
      params.push(filters.created_to);
    }

    if (filters.min_scans !== undefined) {
      conditions.push(`qr.scan_count >= $${paramIndex++}`);
      params.push(filters.min_scans);
    }

    if (filters.max_scans !== undefined) {
      conditions.push(`qr.scan_count <= $${paramIndex++}`);
      params.push(filters.max_scans);
    }

    if (conditions.length > 0) {
      baseQuery += ` WHERE ${conditions.join(' AND ')}`;
    }

    const paginationOptions = {
      page: filters.page,
      limit: filters.limit,
      sortBy: filters.sort_by || 'qr.created_at',
      sortOrder: filters.sort_order,
    };

    return await DatabaseUtils.executePaginatedQuery<QRCodeWithBusiness>(
      baseQuery,
      params,
      paginationOptions
    );
  }

  // Update QR code
  static async update(id: string, data: UpdateQRCodeRequest): Promise<QRCode | null> {
    const updates: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (data.target_url) {
      updates.push(`target_url = $${paramIndex++}`);
      params.push(data.target_url);
    }

    if (data.is_active !== undefined) {
      updates.push(`is_active = $${paramIndex++}`);
      params.push(data.is_active);
    }

    if (updates.length === 0) {
      throw new Error('No fields to update');
    }

    updates.push(`updated_at = NOW()`);
    params.push(id);

    const query = `
      UPDATE qr_codes 
      SET ${updates.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `;

    return await db.queryOne<QRCode>(query, params);
  }

  // Delete QR code
  static async delete(id: string): Promise<boolean> {
    const query = 'DELETE FROM qr_codes WHERE id = $1';
    const result = await db.query(query, [id]);
    return result.length > 0;
  }

  // Bulk delete QR codes
  static async bulkDelete(ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;

    const placeholders = ids.map((_, index) => `$${index + 1}`).join(', ');
    const query = `DELETE FROM qr_codes WHERE id IN (${placeholders})`;
    
    const result = await db.query(query, ids);
    return result.length;
  }

  // Get QR codes by business ID
  static async getByBusinessId(businessId: string): Promise<QRCode[]> {
    const query = `
      SELECT * FROM qr_codes 
      WHERE business_id = $1 
      ORDER BY created_at DESC
    `;

    return await db.query<QRCode>(query, [businessId]);
  }

  // Record QR code scan
  static async recordScan(qrCodeId: string, scanData: {
    ip_address?: string;
    user_agent?: string;
    location_data?: any;
  }): Promise<QRCodeScan> {
    const query = `
      INSERT INTO qr_code_scans (qr_code_id, ip_address, user_agent, location_data)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;

    const result = await db.queryOne<QRCodeScan>(query, [
      qrCodeId,
      scanData.ip_address,
      scanData.user_agent,
      scanData.location_data,
    ]);

    if (!result) {
      throw new Error('Failed to record QR code scan');
    }

    // Update scan count
    await db.query(
      'UPDATE qr_codes SET scan_count = scan_count + 1 WHERE id = $1',
      [qrCodeId]
    );

    return result;
  }

  // Get scan history for QR code
  static async getScanHistory(qrCodeId: string, limit: number = 100): Promise<QRCodeScan[]> {
    const query = `
      SELECT * FROM qr_code_scans 
      WHERE qr_code_id = $1 
      ORDER BY scanned_at DESC 
      LIMIT $2
    `;

    return await db.query<QRCodeScan>(query, [qrCodeId, limit]);
  }

  // Get QR code statistics
  static async getStatistics(): Promise<{
    total_qr_codes: number;
    active_qr_codes: number;
    total_scans: number;
    scans_today: number;
    scans_this_week: number;
    scans_this_month: number;
  }> {
    const query = `
      SELECT 
        COUNT(*) as total_qr_codes,
        COUNT(*) FILTER (WHERE is_active = true) as active_qr_codes,
        COALESCE(SUM(scan_count), 0) as total_scans,
        COALESCE(SUM(
          CASE WHEN EXISTS (
            SELECT 1 FROM qr_code_scans s 
            WHERE s.qr_code_id = qr_codes.id 
            AND s.scanned_at >= CURRENT_DATE
          ) THEN scan_count ELSE 0 END
        ), 0) as scans_today,
        COALESCE(SUM(
          CASE WHEN EXISTS (
            SELECT 1 FROM qr_code_scans s 
            WHERE s.qr_code_id = qr_codes.id 
            AND s.scanned_at >= CURRENT_DATE - INTERVAL '7 days'
          ) THEN scan_count ELSE 0 END
        ), 0) as scans_this_week,
        COALESCE(SUM(
          CASE WHEN EXISTS (
            SELECT 1 FROM qr_code_scans s 
            WHERE s.qr_code_id = qr_codes.id 
            AND s.scanned_at >= CURRENT_DATE - INTERVAL '30 days'
          ) THEN scan_count ELSE 0 END
        ), 0) as scans_this_month
      FROM qr_codes
    `;

    const result = await db.queryOne<{
      total_qr_codes: string;
      active_qr_codes: string;
      total_scans: string;
      scans_today: string;
      scans_this_week: string;
      scans_this_month: string;
    }>(query);

    if (!result) {
      return {
        total_qr_codes: 0,
        active_qr_codes: 0,
        total_scans: 0,
        scans_today: 0,
        scans_this_week: 0,
        scans_this_month: 0,
      };
    }

    return {
      total_qr_codes: parseInt(result.total_qr_codes),
      active_qr_codes: parseInt(result.active_qr_codes),
      total_scans: parseInt(result.total_scans),
      scans_today: parseInt(result.scans_today),
      scans_this_week: parseInt(result.scans_this_week),
      scans_this_month: parseInt(result.scans_this_month),
    };
  }

  // Check if QR code exists and is active
  static async isCodeActive(code: string): Promise<boolean> {
    const query = 'SELECT is_active FROM qr_codes WHERE code = $1';
    const result = await db.queryOne<{ is_active: boolean }>(query, [code]);
    return result?.is_active || false;
  }

  // Bulk import QR codes from CSV data
  static async bulkImport(
    csvData: Array<{ business_id: string; target_url: string }>,
    createdBy: string
  ): Promise<BulkImportResult> {
    const result: BulkImportResult = {
      success: 0,
      failed: 0,
      errors: [],
      imported_codes: [],
    };

    for (let i = 0; i < csvData.length; i++) {
      try {
        const row = csvData[i];
        const qrCode = await this.create({
          business_id: row.business_id,
          target_url: row.target_url,
          quantity: 1,
          created_by: createdBy,
        });

        result.success++;
        result.imported_codes.push(qrCode.code);
      } catch (error) {
        result.failed++;
        result.errors.push(`Row ${i + 1}: ${(error as Error).message}`);
      }
    }

    return result;
  }

  // Get trending QR codes (most scanned)
  static async getTrending(limit: number = 10): Promise<QRCodeWithBusiness[]> {
    const query = `
      SELECT 
        qr.*,
        b.name as business_name,
        b.type as business_type
      FROM qr_codes qr
      LEFT JOIN businesses b ON qr.business_id = b.id
      WHERE qr.is_active = true
      ORDER BY qr.scan_count DESC, qr.created_at DESC
      LIMIT $1
    `;

    return await db.query<QRCodeWithBusiness>(query, [limit]);
  }

  // Get QR codes created in date range
  static async getByDateRange(startDate: string, endDate: string): Promise<QRCode[]> {
    const query = `
      SELECT * FROM qr_codes 
      WHERE created_at >= $1 AND created_at <= $2
      ORDER BY created_at DESC
    `;

    return await db.query<QRCode>(query, [startDate, endDate]);
  }
}