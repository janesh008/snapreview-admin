'use client';

import Image from 'next/image';
import React, { useState, useEffect, useCallback } from 'react';
import { Modal, ModalFooter } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { QRCodeWithBusiness } from '@/types/database';
import { cn } from '@/lib/utils';

interface QRCodeDisplayProps {
  qrCode: QRCodeWithBusiness;
  isOpen: boolean;
  onClose: () => void;
}

interface QRCodeImages {
  png: string;
  svg: string;
}

export function QRCodeDisplay({ qrCode, isOpen, onClose }: QRCodeDisplayProps) {
  const [images, setImages] = useState<QRCodeImages | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<'png' | 'svg'>('png');
  const [selectedSize, setSelectedSize] = useState<number>(256);

  // Generate QR code images
  const generateImages = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch('/api/qr/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: qrCode.code,
          size: selectedSize,
          margin: 2,
          errorCorrectionLevel: 'M',
        }),
      });

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to generate QR code');
      }

      setImages({
        png: data.data.png,
        svg: data.data.svg,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate QR code');
    } finally {
      setLoading(false);
    }
  }, [qrCode.code, selectedSize]);

  // Generate images when modal opens or size changes
  useEffect(() => {
    if (isOpen) {
      generateImages();
    }
  }, [isOpen, selectedSize, generateImages]);

  // Download QR code
  const handleDownload = (format: 'png' | 'svg') => {
    if (!images) return;

    const image = format === 'png' ? images.png : images.svg;
    const filename = `qr-${qrCode.code}.${format}`;

    if (format === 'png') {
      // For PNG (base64 data URL)
      const link = document.createElement('a');
      link.href = image;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      // For SVG (text content)
      const blob = new Blob([image], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  // Copy QR code URL to clipboard
  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(qrCode.full_url);
      // You could add a toast notification here
    } catch (err) {
      console.error('Failed to copy URL:', err);
    }
  };

  // Copy QR code to clipboard (PNG only)
  const handleCopyImage = async () => {
    if (!images?.png) return;

    try {
      // Convert data URL to blob
      const response = await fetch(images.png);
      const blob = await response.blob();
      
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      // You could add a toast notification here
    } catch (err) {
      console.error('Failed to copy image:', err);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="QR Code Display"
      size="lg"
    >
      <div className="space-y-6">
        {/* QR Code Info */}
        <div className="bg-gray-50 dark:bg-dark-800 rounded-lg p-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="font-medium text-gray-700 dark:text-gray-300">Code:</span>
              <span className="ml-2 font-mono">{qrCode.code}</span>
            </div>
            <div>
              <span className="font-medium text-gray-700 dark:text-gray-300">Business:</span>
              <span className="ml-2">{qrCode.business_name || 'N/A'}</span>
            </div>
            <div>
              <span className="font-medium text-gray-700 dark:text-gray-300">Status:</span>
              <span className={cn(
                'ml-2 inline-flex px-2 py-1 text-xs font-semibold rounded-full',
                qrCode.is_active
                  ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                  : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
              )}>
                {qrCode.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
            <div>
              <span className="font-medium text-gray-700 dark:text-gray-300">Scans:</span>
              <span className="ml-2 font-semibold">{qrCode.scan_count.toLocaleString()}</span>
            </div>
            <div className="col-span-2">
              <span className="font-medium text-gray-700 dark:text-gray-300">URL:</span>
              <div className="flex items-center mt-1">
                <span className="text-blue-600 dark:text-blue-400 text-sm break-all">
                  {qrCode.full_url}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCopyUrl}
                  className="ml-2 p-1"
                  title="Copy URL"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </Button>
              </div>
            </div>
            <div className="col-span-2">
              <span className="font-medium text-gray-700 dark:text-gray-300">Target URL:</span>
              <div className="text-sm text-gray-600 dark:text-gray-400 break-all mt-1">
                {qrCode.target_url}
              </div>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center space-x-2">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Format:
            </label>
            <select
              value={selectedFormat}
              onChange={(e) => setSelectedFormat(e.target.value as 'png' | 'svg')}
              className="px-3 py-1 border border-gray-300 rounded text-sm dark:bg-dark-800 dark:border-dark-600"
            >
              <option value="png">PNG</option>
              <option value="svg">SVG</option>
            </select>
          </div>

          <div className="flex items-center space-x-2">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Size:
            </label>
            <select
              value={selectedSize}
              onChange={(e) => setSelectedSize(parseInt(e.target.value))}
              className="px-3 py-1 border border-gray-300 rounded text-sm dark:bg-dark-800 dark:border-dark-600"
            >
              <option value={128}>128px</option>
              <option value={256}>256px</option>
              <option value={512}>512px</option>
              <option value={1024}>1024px</option>
            </select>
          </div>
        </div>

        {/* QR Code Display */}
        <div className="flex justify-center">
          <div className="bg-white p-8 rounded-lg shadow-inner">
            {loading ? (
              <div className="flex items-center justify-center" style={{ width: selectedSize, height: selectedSize }}>
                <LoadingSpinner size="lg" />
              </div>
            ) : error ? (
              <div className="flex items-center justify-center text-red-600 dark:text-red-400" style={{ width: selectedSize, height: selectedSize }}>
                <div className="text-center">
                  <svg className="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-sm">{error}</p>
                </div>
              </div>
            ) : images ? (
              selectedFormat === 'png' ? (
                <Image
                  src={images.png}
                  alt={`QR Code ${qrCode.code}`}
                  width={selectedSize}
                  height={selectedSize}
                  className="block"
                />
              ) : (
                <div
                  dangerouslySetInnerHTML={{ __html: images.svg }}
                  style={{ width: selectedSize, height: selectedSize }}
                />
              )
            ) : null}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="primary"
            onClick={() => handleDownload('png')}
            disabled={!images}
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Download PNG
          </Button>

          <Button
            variant="secondary"
            onClick={() => handleDownload('svg')}
            disabled={!images}
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Download SVG
          </Button>

          <Button
            variant="secondary"
            onClick={handleCopyImage}
            disabled={!images?.png}
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            Copy Image
          </Button>

          <Button
            variant="secondary"
            onClick={() => generateImages()}
            disabled={loading}
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Regenerate
          </Button>
        </div>
      </div>

      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </ModalFooter>
    </Modal>
  );
}