'use client';

import { useState, useEffect, useCallback } from 'react';
import { UserWithRole, UserFilters, PaginatedApiResponse } from '@/types/database';

interface UseUsersOptions extends UserFilters {
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}

interface CreateUserData {
  name: string;
  email: string;
  password: string;
  role: UserWithRole['role'];
}

interface UpdateUserData {
  name?: string;
  email?: string;
  password?: string;
  role?: UserWithRole['role'];
}

export function useUsers(options: UseUsersOptions = {}) {
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [pagination, setPagination] = useState<PaginatedApiResponse['pagination'] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildQueryString = useCallback((opts: UseUsersOptions) => {
    const params = new URLSearchParams();
    
    Object.entries(opts).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, String(value));
      }
    });

    return params.toString();
  }, []);

  const fetchUsers = useCallback(async (opts: UseUsersOptions = {}) => {
    setIsLoading(true);
    setError(null);

    try {
      const queryString = buildQueryString({ page: 1, limit: 20, ...opts });
      const response = await fetch(`/api/users?${queryString}`);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data: PaginatedApiResponse<UserWithRole> = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch users');
      }
      
      setUsers(data.data || []);
      setPagination(data.pagination || null);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch users';
      setError(errorMessage);
      console.error('Fetch users error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [buildQueryString]);

  const createUser = useCallback(async (userData: CreateUserData): Promise<UserWithRole> => {
    setError(null);

    try {
      const response = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to create user');
      }

      // Refresh the users list
      await fetchUsers(options);
      
      return data.data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to create user';
      setError(errorMessage);
      throw err;
    }
  }, [fetchUsers, options]);

  const updateUser = useCallback(async (userId: string, userData: UpdateUserData): Promise<UserWithRole> => {
    setError(null);

    try {
      const response = await fetch(`/api/users/${userId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to update user');
      }

      // Refresh the users list
      await fetchUsers(options);
      
      return data.data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update user';
      setError(errorMessage);
      throw err;
    }
  }, [fetchUsers, options]);

  const deleteUser = useCallback(async (userId: string): Promise<void> => {
    setError(null);

    try {
      const response = await fetch(`/api/users/${userId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to delete user');
      }

      // Refresh the users list
      await fetchUsers(options);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to delete user';
      setError(errorMessage);
      throw err;
    }
  }, [fetchUsers, options]);

  const refresh = useCallback(() => {
    fetchUsers(options);
  }, [fetchUsers, options]);

  // Fetch users when options change
  useEffect(() => {
    fetchUsers(options);
  }, [fetchUsers, options]);

  return {
    users,
    pagination,
    isLoading,
    error,
    createUser,
    updateUser,
    deleteUser,
    refresh,
  };
}