import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth, UserRole } from '../../../lib/auth';
import { requireRoles } from '../../../lib/rbac';
import { rateLimit } from '../../../lib/rate-limit';
import { validateRequest } from '../../../lib/validation';
import { z } from 'zod';
import { QRCodeUtils } from '../../../lib/qr-utils';
import { ApiErrorHandler } from '../../../lib/api-error-handler';

const generateImageSchema = z.object({
  code: z.string().length(8),
  size: z.number().int().min(64).max(2048).optional().default(256),
  margin: z.number().int().min(0).max(10).optional().default(2),
  errorCorrectionLevel: z.enum(['L', 'M', 'Q', 'H']).optional().default('M'),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
      message: `Method ${req.method} not allowed`,
    });
  }

  try {
    const { code, size, margin, errorCorrectionLevel } = validateRequest(generateImageSchema, req.body);

    // Generate QR code images
    const result = await QRCodeUtils.generateQRCodeWithFormats(code, {
      size,
      margin,
      errorCorrectionLevel,
    });

    return res.status(200).json({
      success: true,
      data: {
        code: result.code,
        url: result.url,
        png: result.png,
        svg: result.svg,
      },
    });

  } catch (error) {
    return await ApiErrorHandler.sendError(res, error, req, (req as any).user?.id);
  }
}

export default rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 100, // limit each IP to 100 image generation requests per windowMs
})(
  withAuth(
    requireRoles([UserRole.QR_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN])(handler)
  )
);