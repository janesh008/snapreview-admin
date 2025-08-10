import QRCode from 'qrcode';
import { DatabaseUtils } from './database-utils';
import { db } from './db';

export interface QRCodeGenerationOptions {
  format: 'png' | 'svg';
  size?: number;
  margin?: number;
  color?: {
    dark?: string;
    light?: string;
  };
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
}

export interface GeneratedQRCode {
  code: string;
  url: string;
  image: string; // Base64 encoded image or SVG string
}

export interface BulkQRCodeResult {
  success: number;
  failed: number;
  codes: GeneratedQRCode[];
  errors: string[];
}

export class QRCodeUtils {
  private static readonly BASE_URL = 'https://review.snapreview.ai';
  private static readonly CODE_LENGTH = 8;
  private static readonly CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  private static readonly MAX_GENERATION_ATTEMPTS = 10;

  // Generate a random code
  static generateRandomCode(length: number = this.CODE_LENGTH): string {
    let result = '';
    for (let i = 0; i < length; i++) {
      result += this.CODE_CHARS.charAt(Math.floor(Math.random() * this.CODE_CHARS.length));
    }
    return result;
  }

  // Check if a code is unique in the database
  static async isCodeUnique(code: string): Promise<boolean> {
    const query = 'SELECT 1 FROM qr_codes WHERE code = $1 LIMIT 1';
    const result = await db.queryOne(query, [code]);
    return !result;
  }

  // Generate a unique code with collision detection
  static async generateUniqueCode(length: number = this.CODE_LENGTH): Promise<string> {
    for (let attempt = 0; attempt < this.MAX_GENERATION_ATTEMPTS; attempt++) {
      const code = this.generateRandomCode(length);
      const isUnique = await this.isCodeUnique(code);
      
      if (isUnique) {
        return code;
      }
    }
    
    throw new Error(`Failed to generate unique code after ${this.MAX_GENERATION_ATTEMPTS} attempts`);
  }

  // Generate multiple unique codes
  static async generateMultipleUniqueCodes(quantity: number): Promise<string[]> {
    const codes: string[] = [];
    const maxBatchAttempts = quantity * 2; // Allow more attempts for batch generation
    
    for (let i = 0; i < quantity && codes.length < quantity; i++) {
      try {
        const code = await this.generateUniqueCode();
        codes.push(code);
      } catch (error) {
        if (i >= maxBatchAttempts) {
          throw new Error(`Failed to generate ${quantity} unique codes. Generated ${codes.length} codes.`);
        }
      }
    }
    
    return codes;
  }

  // Validate QR code format
  static validateCodeFormat(code: string): boolean {
    if (!code || typeof code !== 'string') {
      return false;
    }
    
    // Check length
    if (code.length !== this.CODE_LENGTH) {
      return false;
    }
    
    // Check characters (only uppercase letters and numbers)
    const validPattern = new RegExp(`^[${this.CODE_CHARS}]+$`);
    return validPattern.test(code);
  }

  // Generate full URL from code
  static generateFullUrl(code: string): string {
    if (!this.validateCodeFormat(code)) {
      throw new Error('Invalid QR code format');
    }
    
    return `${this.BASE_URL}/${code}`;
  }

  // Generate QR code image
  static async generateQRCodeImage(
    url: string, 
    options: QRCodeGenerationOptions = { format: 'png' }
  ): Promise<string> {
    const qrOptions = {
      width: options.size || 256,
      margin: options.margin || 2,
      color: {
        dark: options.color?.dark || '#000000',
        light: options.color?.light || '#FFFFFF',
      },
      errorCorrectionLevel: options.errorCorrectionLevel || 'M' as const,
    };

    try {
      if (options.format === 'svg') {
        return await QRCode.toString(url, {
          ...qrOptions,
          type: 'svg',
        });
      } else {
        // Generate PNG as base64 data URL
        return await QRCode.toDataURL(url, {
          ...qrOptions,
          type: 'image/png',
        });
      }
    } catch (error) {
      throw new Error(`Failed to generate QR code image: ${(error as Error).message}`);
    }
  }

  // Generate QR code with both PNG and SVG formats
  static async generateQRCodeWithFormats(
    code: string,
    options?: Partial<QRCodeGenerationOptions>
  ): Promise<{
    code: string;
    url: string;
    png: string;
    svg: string;
  }> {
    const url = this.generateFullUrl(code);
    
    const [png, svg] = await Promise.all([
      this.generateQRCodeImage(url, { ...options, format: 'png' }),
      this.generateQRCodeImage(url, { ...options, format: 'svg' }),
    ]);

    return {
      code,
      url,
      png,
      svg,
    };
  }

  // Generate single QR code with database storage
  static async generateAndStoreQRCode(
    businessId: string,
    targetUrl: string,
    createdBy: string,
    options?: Partial<QRCodeGenerationOptions>
  ): Promise<{
    id: string;
    code: string;
    url: string;
    png: string;
    svg: string;
  }> {
    // Generate unique code
    const code = await this.generateUniqueCode();
    const fullUrl = this.generateFullUrl(code);

    // Store in database
    const query = `
      INSERT INTO qr_codes (code, business_id, target_url, full_url, created_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `;

    const result = await db.queryOne<{ id: string }>(query, [
      code,
      businessId,
      targetUrl,
      fullUrl,
      createdBy,
    ]);

    if (!result) {
      throw new Error('Failed to store QR code in database');
    }

    // Generate images
    const { png, svg } = await this.generateQRCodeWithFormats(code, options);

    return {
      id: result.id,
      code,
      url: fullUrl,
      png,
      svg,
    };
  }

  // Bulk generate QR codes
  static async bulkGenerateQRCodes(
    businessId: string,
    targetUrl: string,
    quantity: number,
    createdBy: string,
    options?: Partial<QRCodeGenerationOptions>
  ): Promise<BulkQRCodeResult> {
    const result: BulkQRCodeResult = {
      success: 0,
      failed: 0,
      codes: [],
      errors: [],
    };

    // Validate quantity
    if (quantity <= 0 || quantity > 1000) {
      throw new Error('Quantity must be between 1 and 1000');
    }

    try {
      // Generate unique codes in batch
      const codes = await this.generateMultipleUniqueCodes(quantity);
      
      // Prepare bulk insert data
      const insertData = codes.map(code => [
        code,
        businessId,
        targetUrl,
        this.generateFullUrl(code),
        createdBy,
      ]);

      // Bulk insert into database
      const query = `
        INSERT INTO qr_codes (code, business_id, target_url, full_url, created_by)
        VALUES ${insertData.map((_, index) => 
          `($${index * 5 + 1}, $${index * 5 + 2}, $${index * 5 + 3}, $${index * 5 + 4}, $${index * 5 + 5})`
        ).join(', ')}
        RETURNING id, code, full_url
      `;

      const dbResults = await db.query<{ id: string; code: string; full_url: string }>(
        query, 
        insertData.flat()
      );

      // Generate images for each QR code
      for (const dbResult of dbResults) {
        try {
          const { png, svg } = await this.generateQRCodeWithFormats(dbResult.code, options);
          
          result.codes.push({
            code: dbResult.code,
            url: dbResult.full_url,
            image: options?.format === 'svg' ? svg : png,
          });
          
          result.success++;
        } catch (error) {
          result.failed++;
          result.errors.push(`Failed to generate image for code ${dbResult.code}: ${(error as Error).message}`);
        }
      }

    } catch (error) {
      result.failed = quantity;
      result.errors.push(`Bulk generation failed: ${(error as Error).message}`);
    }

    return result;
  }

  // Validate QR code URL
  static validateQRCodeUrl(url: string): boolean {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname === 'review.snapreview.ai' && urlObj.pathname.length === 9; // "/" + 8 characters
    } catch {
      return false;
    }
  }

  // Extract code from QR code URL
  static extractCodeFromUrl(url: string): string | null {
    try {
      const urlObj = new URL(url);
      if (urlObj.hostname === 'review.snapreview.ai') {
        const code = urlObj.pathname.substring(1); // Remove leading "/"
        return this.validateCodeFormat(code) ? code : null;
      }
      return null;
    } catch {
      return null;
    }
  }

  // Get QR code statistics
  static async getQRCodeStats(): Promise<{
    total_codes: number;
    active_codes: number;
    total_scans: number;
    unique_codes_scanned: number;
    avg_scans_per_code: number;
  }> {
    const query = `
      SELECT 
        COUNT(*) as total_codes,
        COUNT(*) FILTER (WHERE is_active = true) as active_codes,
        COALESCE(SUM(scan_count), 0) as total_scans,
        COUNT(*) FILTER (WHERE scan_count > 0) as unique_codes_scanned,
        CASE 
          WHEN COUNT(*) > 0 THEN ROUND(COALESCE(SUM(scan_count), 0)::numeric / COUNT(*), 2)
          ELSE 0 
        END as avg_scans_per_code
      FROM qr_codes
    `;

    const result = await db.queryOne<{
      total_codes: string;
      active_codes: string;
      total_scans: string;
      unique_codes_scanned: string;
      avg_scans_per_code: string;
    }>(query);

    return {
      total_codes: parseInt(result?.total_codes || '0'),
      active_codes: parseInt(result?.active_codes || '0'),
      total_scans: parseInt(result?.total_scans || '0'),
      unique_codes_scanned: parseInt(result?.unique_codes_scanned || '0'),
      avg_scans_per_code: parseFloat(result?.avg_scans_per_code || '0'),
    };
  }

  // Regenerate QR code image for existing code
  static async regenerateQRCodeImage(
    code: string,
    options?: Partial<QRCodeGenerationOptions>
  ): Promise<{ png: string; svg: string }> {
    // Validate code exists in database
    const exists = await db.queryOne('SELECT 1 FROM qr_codes WHERE code = $1', [code]);
    if (!exists) {
      throw new Error('QR code not found in database');
    }

    return await this.generateQRCodeWithFormats(code, options);
  }

  // Batch validate QR codes
  static async batchValidateQRCodes(codes: string[]): Promise<{
    valid: string[];
    invalid: string[];
    existing: string[];
    available: string[];
  }> {
    const result = {
      valid: [] as string[],
      invalid: [] as string[],
      existing: [] as string[],
      available: [] as string[],
    };

    // Validate format
    for (const code of codes) {
      if (this.validateCodeFormat(code)) {
        result.valid.push(code);
      } else {
        result.invalid.push(code);
      }
    }

    // Check existence in database
    if (result.valid.length > 0) {
      const placeholders = result.valid.map((_, index) => `$${index + 1}`).join(', ');
      const query = `SELECT code FROM qr_codes WHERE code IN (${placeholders})`;
      const existingCodes = await db.query<{ code: string }>(query, result.valid);
      
      const existingSet = new Set(existingCodes.map(row => row.code));
      
      for (const code of result.valid) {
        if (existingSet.has(code)) {
          result.existing.push(code);
        } else {
          result.available.push(code);
        }
      }
    }

    return result;
  }

  // Clean up expired or unused QR codes (utility function)
  static async cleanupUnusedQRCodes(daysOld: number = 90): Promise<number> {
    const query = `
      DELETE FROM qr_codes 
      WHERE scan_count = 0 
        AND created_at < NOW() - INTERVAL '${daysOld} days'
        AND is_active = false
    `;

    const result = await db.query(query);
    return result.length;
  }
}