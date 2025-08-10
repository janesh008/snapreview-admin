import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth, UserRole } from '../../../lib/auth';
import { rateLimit } from '../../../lib/rate-limit';
import { validateRequest } from '../../../lib/validation';
import { bulkGenerateQRSchema, createQRCodeSchema } from '../../../lib/validation';
import { QRCodeQueries } from '../../../lib/queries/qr-codes';
import { QRCodeUtils } from '../../../lib/qr-utils-fixed';
import { ApiErrorHandler } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction } from '../../../lib/audit-logger';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({
        success: false,
        error: 'Method not allowed',
        message: `Method ${req.method} not allowed`,
      });
    }

    // Check if this is single or bulk generation based on request body
    const isBulkGeneration = req.body.quantity && req.body.quantity > 1;
    
    if (isBulkGeneration) {
      return await handleBulkGenerate(req, res);
    } else {
      return await handleSingleGenerate(req, res);
    }
  } catch (error) {
    return await ApiErrorHandler.sendError(res, error, req, (req as any).user?.id);
  }
}

async function handleSingleGenerate(req: NextApiRequest, res: NextApiResponse) {
  // Validate request body for single generation
  const data = validateRequest(createQRCodeSchema, req.body);

  try {
    // Generate single QR code with images using QRCodeUtils
    const result = await QRCodeUtils.generateAndStoreQRCode(
      data.business_id,
      data.target_url,
      (req as any).user.id,
      { format: 'png' } // Default format, we'll generate both anyway
    );

    // Log activity
    await AuditLogger.logQrCode(
      AuditAction.QR_CREATE,
      req,
      (req as any).user.id,
      result.id,
      {
        business_id: data.business_id,
        target_url: data.target_url,
        code: result.code,
      }
    );

    return res.status(201).json({
      success: true,
      data: {
        id: result.id,
        code: result.code,
        url: result.url,
        images: {
          png: result.png,
          svg: result.svg,
        },
      },
      message: 'Successfully generated QR code',
    });
  } catch (error) {
    console.error('Single QR generation error:', error);
    throw error;
  }
}

async function handleBulkGenerate(req: NextApiRequest, res: NextApiResponse) {
  // Validate request body
  const data = validateRequest(bulkGenerateQRSchema, req.body);

  try {
    // Use QRCodeUtils for bulk generation with collision detection
    const result = await QRCodeUtils.bulkGenerateQRCodes(
      data.business_id,
      data.target_url,
      data.quantity,
      (req as any).user.id,
      { format: 'png' } // Default format
    );

    // Log activity
    await AuditLogger.logQrCode(
      AuditAction.QR_BULK_CREATE,
      req,
      (req as any).user.id,
      undefined,
      {
        business_id: data.business_id,
        target_url: data.target_url,
        quantity: data.quantity,
        success_count: result.success,
        failed_count: result.failed,
        generated_codes: result.codes.map(qr => qr.code),
        errors: result.errors,
      }
    );

    return res.status(201).json({
      success: true,
      data: {
        generated: result.success,
        failed: result.failed,
        qr_codes: result.codes,
        errors: result.errors,
      },
      message: `Successfully generated ${result.success} QR codes${result.failed > 0 ? ` (${result.failed} failed)` : ''}`,
    });
  } catch (error) {
    console.error('Bulk QR generation error:', error);
    throw error;
  }
}

export default rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 10, // limit bulk generation to 10 requests per windowMs
})(
  withAuth([UserRole.QR_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN])(handler)
);