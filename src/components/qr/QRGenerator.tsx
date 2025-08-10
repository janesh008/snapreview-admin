'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { QRCodeDisplay } from './QRCodeDisplay';
import { Business, QRCodeWithBusiness } from '@/types/database';
import { cn } from '@/lib/utils';
import Image from 'next/image';

interface QRGeneratorProps {
  className?: string;
}

interface GeneratedQRCode {
  id: string;
  code: string;
  url: string;
  images: {
    png: string;
    svg: string;
  };
}

interface BulkGenerationProgress {
  total: number;
  completed: number;
  failed: number;
  isGenerating: boolean;
  errors: string[];
}

export function QRGenerator({ className }: QRGeneratorProps) {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBusiness, setSelectedBusiness] = useState<string>('');
  const [targetUrl, setTargetUrl] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [isBulkMode, setIsBulkMode] = useState<boolean>(false);
  
  // Loading and error states
  const [loading, setLoading] = useState<boolean>(false);
  const [businessesLoading, setBusinessesLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  
  // Generated QR codes
  const [generatedQRCodes, setGeneratedQRCodes] = useState<GeneratedQRCode[]>([]);
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [selectedQRForDisplay, setSelectedQRForDisplay] = useState<QRCodeWithBusiness | null>(null);
  
  // Bulk generation progress
  const [bulkProgress, setBulkProgress] = useState<BulkGenerationProgress>({
    total: 0,
    completed: 0,
    failed: 0,
    isGenerating: false,
    errors: [],
  });

  // Fetch businesses on component mount
  useEffect(() => {
    fetchBusinesses();
  }, []);

  const fetchBusinesses = async () => {
    try {
      setBusinessesLoading(true);
      const response = await fetch('/api/businesses');
      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch businesses');
      }
      
      setBusinesses(data.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch businesses');
    } finally {
      setBusinessesLoading(false);
    }
  };

  // Handle form validation
  const validateForm = (): boolean => {
    if (!selectedBusiness) {
      setError('Please select a business');
      return false;
    }
    
    if (!targetUrl.trim()) {
      setError('Please enter a target URL');
      return false;
    }
    
    try {
      new URL(targetUrl);
    } catch {
      setError('Please enter a valid URL');
      return false;
    }
    
    if (isBulkMode && (quantity < 1 || quantity > 1000)) {
      setError('Quantity must be between 1 and 1000');
      return false;
    }
    
    return true;
  };

  // Handle single QR generation
  const handleSingleGeneration = async () => {
    if (!validateForm()) return;
    
    try {
      setLoading(true);
      setError(null);
      
      const response = await fetch('/api/qr/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business_id: selectedBusiness,
          target_url: targetUrl,
        }),
      });
      
      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to generate QR code');
      }
      
      setGeneratedQRCodes([data.data]);
      setShowPreview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate QR code');
    } finally {
      setLoading(false);
    }
  };

  // Handle bulk QR generation
  const handleBulkGeneration = async () => {
    if (!validateForm()) return;
    
    try {
      setLoading(true);
      setError(null);
      setBulkProgress({
        total: quantity,
        completed: 0,
        failed: 0,
        isGenerating: true,
        errors: [],
      });
      
      const response = await fetch('/api/qr/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business_id: selectedBusiness,
          target_url: targetUrl,
          quantity: quantity,
        }),
      });
      
      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to generate QR codes');
      }
      
      setBulkProgress({
        total: quantity,
        completed: data.data.generated,
        failed: data.data.failed,
        isGenerating: false,
        errors: data.data.errors || [],
      });
      
      setGeneratedQRCodes(data.data.qr_codes || []);
      setShowPreview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate QR codes');
      setBulkProgress(prev => ({ ...prev, isGenerating: false }));
    } finally {
      setLoading(false);
    }
  };

  // Handle download all QR codes
  const handleDownloadAll = async (format: 'png' | 'svg') => {
    if (generatedQRCodes.length === 0) return;
    
    try {
      // Create a zip file with all QR codes
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      
      generatedQRCodes.forEach((qr, index) => {
        const image = format === 'png' ? qr.images.png : qr.images.svg;
        const filename = `qr-${qr.code}.${format}`;
        
        if (format === 'png') {
          // Convert base64 to blob for PNG
          const base64Data = image.split(',')[1];
          zip.file(filename, base64Data, { base64: true });
        } else {
          // Add SVG as text
          zip.file(filename, image);
        }
      });
      
      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = `qr-codes-${Date.now()}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError('Failed to download QR codes');
    }
  };

  // Handle individual QR code display
  const handleShowQRCode = (qr: GeneratedQRCode) => {
    // Convert to QRCodeWithBusiness format for display
    const qrForDisplay: QRCodeWithBusiness = {
      id: qr.id,
      code: qr.code,
      business_id: selectedBusiness,
      target_url: targetUrl,
      full_url: qr.url,
      is_active: true,
      scan_count: 0,
      created_by: '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      business_name: businesses.find(b => b.id === selectedBusiness)?.name || 'Unknown',
    };
    
    setSelectedQRForDisplay(qrForDisplay);
  };

  // Reset form
  const handleReset = () => {
    setSelectedBusiness('');
    setTargetUrl('');
    setQuantity(1);
    setIsBulkMode(false);
    setGeneratedQRCodes([]);
    setShowPreview(false);
    setError(null);
    setBulkProgress({
      total: 0,
      completed: 0,
      failed: 0,
      isGenerating: false,
      errors: [],
    });
  };

  return (
    <div className={cn('space-y-6', className)}>
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">QR Code Generator</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Generate single or bulk QR codes for your businesses
          </p>
        </div>
        
        <div className="flex items-center space-x-2">
          <Button
            variant={isBulkMode ? 'secondary' : 'primary'}
            onClick={() => setIsBulkMode(false)}
            size="sm"
          >
            Single
          </Button>
          <Button
            variant={isBulkMode ? 'primary' : 'secondary'}
            onClick={() => setIsBulkMode(true)}
            size="sm"
          >
            Bulk
          </Button>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md p-4">
          <div className="flex">
            <svg className="h-5 w-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="ml-3">
              <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
            </div>
            <button
              onClick={() => setError(null)}
              className="ml-auto text-red-400 hover:text-red-600"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Generation Form */}
      <div className="bg-white dark:bg-dark-800 rounded-lg shadow p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Business Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Select Business *
            </label>
            {businessesLoading ? (
              <div className="flex items-center justify-center h-10 border border-gray-300 rounded-md">
                <LoadingSpinner size="sm" />
              </div>
            ) : (
              <select
                value={selectedBusiness}
                onChange={(e) => setSelectedBusiness(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-700 dark:border-dark-600"
                disabled={loading}
              >
                <option value="">Choose a business...</option>
                {businesses.map((business) => (
                  <option key={business.id} value={business.id}>
                    {business.name} {business.type && `(${business.type})`}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Target URL */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Target URL *
            </label>
            <Input
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://example.com/review-page"
              disabled={loading}
            />
          </div>

          {/* Quantity (Bulk Mode Only) */}
          {isBulkMode && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Quantity (1-1000)
              </label>
              <Input
                type="number"
                min="1"
                max="1000"
                value={quantity}
                onChange={(e) => setQuantity(parseInt(e.target.value) || 1)}
                disabled={loading}
              />
            </div>
          )}
        </div>

        {/* Generation Buttons */}
        <div className="flex justify-between items-center mt-6">
          <Button
            variant="secondary"
            onClick={handleReset}
            disabled={loading}
          >
            Reset
          </Button>
          
          <div className="flex space-x-2">
            <Button
              variant="primary"
              onClick={isBulkMode ? handleBulkGeneration : handleSingleGeneration}
              disabled={loading || businessesLoading}
            >
              {loading ? (
                <>
                  <LoadingSpinner size="sm" className="mr-2" />
                  Generating...
                </>
              ) : (
                <>
                  Generate {isBulkMode ? `${quantity} QR Codes` : 'QR Code'}
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Bulk Generation Progress */}
      {isBulkMode && bulkProgress.isGenerating && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md p-4">
          <div className="flex items-center">
            <LoadingSpinner size="sm" className="mr-3" />
            <div className="flex-1">
              <p className="text-sm font-medium text-blue-800 dark:text-blue-200">
                Generating QR codes...
              </p>
              <div className="mt-2 bg-blue-200 dark:bg-blue-800 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{
                    width: `${(bulkProgress.completed / bulkProgress.total) * 100}%`,
                  }}
                />
              </div>
              <p className="text-xs text-blue-600 dark:text-blue-300 mt-1">
                {bulkProgress.completed} of {bulkProgress.total} completed
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Generation Results */}
      {showPreview && generatedQRCodes.length > 0 && (
        <div className="bg-white dark:bg-dark-800 rounded-lg shadow p-6">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Generated QR Codes ({generatedQRCodes.length})
            </h3>
            
            {generatedQRCodes.length > 1 && (
              <div className="flex space-x-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleDownloadAll('png')}
                >
                  Download All PNG
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleDownloadAll('svg')}
                >
                  Download All SVG
                </Button>
              </div>
            )}
          </div>

          {/* Bulk Generation Summary */}
          {isBulkMode && !bulkProgress.isGenerating && (
            <div className="mb-4 p-3 bg-gray-50 dark:bg-dark-700 rounded-md">
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-2xl font-bold text-green-600">{bulkProgress.completed}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Generated</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-red-600">{bulkProgress.failed}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Failed</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-blue-600">{bulkProgress.total}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Total</p>
                </div>
              </div>
              
              {bulkProgress.errors.length > 0 && (
                <div className="mt-3">
                  <p className="text-sm font-medium text-red-600 mb-2">Errors:</p>
                  <ul className="text-xs text-red-500 space-y-1">
                    {bulkProgress.errors.map((error, index) => (
                      <li key={index}>• {error}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* QR Code Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {generatedQRCodes.map((qr, index) => (
              <div
                key={qr.id}
                className="border border-gray-200 dark:border-dark-600 rounded-lg p-4 text-center hover:shadow-md transition-shadow"
              >
                <div className="bg-white p-2 rounded mb-3 inline-block">
                  <Image
                    src={qr.images.png}
                    alt={`QR Code ${qr.code}`}
                    width={96} // Adjust based on the actual size you intend for display
                    height={96} // Adjust based on the actual size you intend for display
                    className="w-24 h-24 mx-auto"
                  />
                </div>
                
                <p className="font-mono text-sm font-medium mb-2">{qr.code}</p>
                
                <div className="flex flex-col space-y-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleShowQRCode(qr)}
                    className="text-xs"
                  >
                    View Details
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* QR Code Display Modal */}
      {selectedQRForDisplay && (
        <QRCodeDisplay
          qrCode={selectedQRForDisplay}
          isOpen={true}
          onClose={() => setSelectedQRForDisplay(null)}
        />
      )}
    </div>
  );
}