'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Table, TableSearch } from '@/components/ui/Table';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal, ConfirmModal } from '@/components/ui/Modal';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { QRCodeDisplay } from './QRCodeDisplay';
import { QRCodeWithBusiness, PaginatedApiResponse } from '@/types/database';
import { cn } from '@/lib/utils';

interface QRManagementProps {
  className?: string;
}

interface QRFilters {
  code?: string;
  business_name?: string;
  is_active?: boolean;
  created_from?: string;
  created_to?: string;
  min_scans?: number;
  max_scans?: number;
}

export function QRManagement({ className }: QRManagementProps) {
  const [qrCodes, setQrCodes] = useState<QRCodeWithBusiness[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedQRCodes, setSelectedQRCodes] = useState<Set<string>>(new Set());
  const [editingQR, setEditingQR] = useState<QRCodeWithBusiness | null>(null);
  const [showQRDisplay, setShowQRDisplay] = useState<QRCodeWithBusiness | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  
  // Pagination and filtering
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filters, setFilters] = useState<QRFilters>({});
  const [sortKey, setSortKey] = useState<string>('created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Fetch QR codes
  const fetchQRCodes = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const queryParams = new URLSearchParams({
        page: currentPage.toString(),
        limit: '20',
        sort_by: sortKey,
        sort_order: sortDirection,
        ...Object.fromEntries(
          Object.entries(filters).filter(([_, value]) => value !== undefined && value !== '')
        ),
      });

      const response = await fetch(`/api/qr?${queryParams}`);
      const data: PaginatedApiResponse<QRCodeWithBusiness> = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch QR codes');
      }

      setQrCodes(data.data || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  }, [currentPage, filters, sortKey, sortDirection]);

  useEffect(() => {
    fetchQRCodes();
  }, [fetchQRCodes]);

  // Handle search
  const handleSearch = (searchTerm: string) => {
    setFilters(prev => ({ ...prev, code: searchTerm }));
    setCurrentPage(1);
  };

  // Handle filter changes
  const handleFilterChange = (key: keyof QRFilters, value: any) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  // Handle sorting
  const handleSort = (key: string, direction: 'asc' | 'desc') => {
    setSortKey(key);
    setSortDirection(direction);
  };

  // Handle selection
  const handleSelectQR = (id: string) => {
    setSelectedQRCodes(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleSelectAll = () => {
    if (selectedQRCodes.size === qrCodes.length) {
      setSelectedQRCodes(new Set());
    } else {
      setSelectedQRCodes(new Set(qrCodes.map(qr => qr.id)));
    }
  };

  // Handle inline editing
  const handleEditQR = (qr: QRCodeWithBusiness) => {
    setEditingQR(qr);
  };

  const handleSaveEdit = async (updatedData: { target_url: string; is_active: boolean }) => {
    if (!editingQR) return;

    try {
      const response = await fetch(`/api/qr/${editingQR.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedData),
      });

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to update QR code');
      }

      // Update local state
      setQrCodes(prev => prev.map(qr => 
        qr.id === editingQR.id ? { ...qr, ...updatedData } : qr
      ));
      setEditingQR(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update QR code');
    }
  };

  // Handle delete
  const handleDeleteQR = async (id: string) => {
    try {
      const response = await fetch(`/api/qr/${id}`, { method: 'DELETE' });
      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to delete QR code');
      }

      setQrCodes(prev => prev.filter(qr => qr.id !== id));
      setShowDeleteConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete QR code');
    }
  };

  // Handle bulk delete
  const handleBulkDelete = async () => {
    try {
      const deletePromises = Array.from(selectedQRCodes).map(id =>
        fetch(`/api/qr/${id}`, { method: 'DELETE' })
      );

      await Promise.all(deletePromises);
      
      setQrCodes(prev => prev.filter(qr => !selectedQRCodes.has(qr.id)));
      setSelectedQRCodes(new Set());
      setShowBulkDeleteConfirm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete QR codes');
    }
  };

  // Handle bulk export
  const handleBulkExport = async (format: 'csv' | 'pdf') => {
    try {
      const selectedIds = Array.from(selectedQRCodes);
      const response = await fetch('/api/export/qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format,
          qr_code_ids: selectedIds.length > 0 ? selectedIds : undefined,
          filters: selectedIds.length === 0 ? filters : undefined,
        }),
      });

      if (!response.ok) {
        throw new Error('Export failed');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `qr-codes-${Date.now()}.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export QR codes');
    }
  };

  // Table columns
  const columns = [
    {
      key: 'select',
      header: 'Select',
      render: (_: any, row: QRCodeWithBusiness) => (
        <input
          type="checkbox"
          checked={selectedQRCodes.has(row.id)}
          onChange={() => handleSelectQR(row.id)}
          className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
        />
      ),
      width: '50px',
    },
    {
      key: 'code',
      header: 'QR Code',
      sortable: true,
      render: (value: string, row: QRCodeWithBusiness) => (
        <div className="flex items-center space-x-2">
          <span className="font-mono text-sm">{value}</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowQRDisplay(row)}
            className="p-1"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
          </Button>
        </div>
      ),
    },
    {
      key: 'business_name',
      header: 'Business',
      sortable: true,
      render: (value: string) => value || 'N/A',
    },
    {
      key: 'target_url',
      header: 'Target URL',
      render: (value: string, row: QRCodeWithBusiness) => (
        editingQR?.id === row.id ? (
          <Input
            value={editingQR.target_url}
            onChange={(e) => setEditingQR({ ...editingQR, target_url: e.target.value })}
            className="text-sm"
          />
        ) : (
          <span className="text-sm text-blue-600 hover:text-blue-800 cursor-pointer truncate max-w-xs block">
            {value}
          </span>
        )
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      sortable: true,
      render: (value: boolean, row: QRCodeWithBusiness) => (
        editingQR?.id === row.id ? (
          <select
            value={editingQR.is_active ? 'true' : 'false'}
            onChange={(e) => setEditingQR({ ...editingQR, is_active: e.target.value === 'true' })}
            className="text-sm border border-gray-300 rounded px-2 py-1"
          >
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        ) : (
          <span className={cn(
            'inline-flex px-2 py-1 text-xs font-semibold rounded-full',
            value
              ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
              : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
          )}>
            {value ? 'Active' : 'Inactive'}
          </span>
        )
      ),
    },
    {
      key: 'scan_count',
      header: 'Scans',
      sortable: true,
      align: 'center' as const,
      render: (value: number) => (
        <span className="font-semibold">{value.toLocaleString()}</span>
      ),
    },
    {
      key: 'created_at',
      header: 'Created',
      sortable: true,
      render: (value: string) => new Date(value).toLocaleDateString(),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (_: any, row: QRCodeWithBusiness) => (
        <div className="flex items-center space-x-2">
          {editingQR?.id === row.id ? (
            <>
              <Button
                size="sm"
                variant="primary"
                onClick={() => handleSaveEdit({
                  target_url: editingQR.target_url,
                  is_active: editingQR.is_active,
                })}
              >
                Save
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setEditingQR(null)}
              >
                Cancel
              </Button>
            </>
          ) : (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => handleEditQR(row)}
              >
                Edit
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => setShowDeleteConfirm(row.id)}
              >
                Delete
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className={cn('space-y-6', className)}>
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">QR Code Management</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Manage and monitor your QR code mappings
          </p>
        </div>
        
        {/* Bulk Actions */}
        {selectedQRCodes.size > 0 && (
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600 dark:text-gray-400">
              {selectedQRCodes.size} selected
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleBulkExport('csv')}
            >
              Export CSV
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleBulkExport('pdf')}
            >
              Export PDF
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => setShowBulkDeleteConfirm(true)}
            >
              Delete Selected
            </Button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 bg-gray-50 dark:bg-dark-800 rounded-lg">
        <TableSearch
          value={filters.code || ''}
          onChange={(value) => handleFilterChange('code', value)}
          placeholder="Search by QR code..."
        />
        
        <Input
          placeholder="Business name..."
          value={filters.business_name || ''}
          onChange={(e) => handleFilterChange('business_name', e.target.value)}
        />
        
        <select
          value={filters.is_active === undefined ? '' : filters.is_active.toString()}
          onChange={(e) => handleFilterChange('is_active', e.target.value === '' ? undefined : e.target.value === 'true')}
          className="px-3 py-2 border border-gray-300 rounded-md text-sm dark:bg-dark-800 dark:border-dark-600"
        >
          <option value="">All Status</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        
        <div className="flex space-x-2">
          <Input
            type="number"
            placeholder="Min scans"
            value={filters.min_scans || ''}
            onChange={(e) => handleFilterChange('min_scans', e.target.value ? parseInt(e.target.value) : undefined)}
          />
          <Input
            type="number"
            placeholder="Max scans"
            value={filters.max_scans || ''}
            onChange={(e) => handleFilterChange('max_scans', e.target.value ? parseInt(e.target.value) : undefined)}
          />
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

      {/* Select All */}
      {qrCodes.length > 0 && (
        <div className="flex items-center space-x-2 mb-4">
          <input
            type="checkbox"
            checked={selectedQRCodes.size === qrCodes.length && qrCodes.length > 0}
            onChange={handleSelectAll}
            className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
          />
          <label className="text-sm text-gray-700 dark:text-gray-300">
            Select all ({qrCodes.length} items)
          </label>
        </div>
      )}

      {/* Table */}
      <Table
        data={qrCodes}
        columns={columns}
        loading={loading}
        emptyMessage="No QR codes found"
        onSort={handleSort}
        sortKey={sortKey}
        sortDirection={sortDirection}
      />

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-between items-center">
          <div className="text-sm text-gray-600 dark:text-gray-400">
            Page {currentPage} of {totalPages}
          </div>
          <div className="flex space-x-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* QR Code Display Modal */}
      {showQRDisplay && (
        <QRCodeDisplay
          qrCode={showQRDisplay}
          isOpen={true}
          onClose={() => setShowQRDisplay(null)}
        />
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(null)}
        onConfirm={() => showDeleteConfirm && handleDeleteQR(showDeleteConfirm)}
        title="Delete QR Code"
        message="Are you sure you want to delete this QR code? This action cannot be undone."
        variant="danger"
        confirmText="Delete"
      />

      {/* Bulk Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={showBulkDeleteConfirm}
        onClose={() => setShowBulkDeleteConfirm(false)}
        onConfirm={handleBulkDelete}
        title="Delete Selected QR Codes"
        message={`Are you sure you want to delete ${selectedQRCodes.size} QR codes? This action cannot be undone.`}
        variant="danger"
        confirmText="Delete All"
      />
    </div>
  );
}