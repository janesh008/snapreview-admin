import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { UserWithRole } from '@/types/database';

// Mock Next.js router
jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

// Mock theme context
jest.mock('@/contexts/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'light',
    toggleTheme: jest.fn(),
  }),
}));

const mockUser: UserWithRole = {
  id: '1',
  email: 'test@example.com',
  name: 'Test User',
  role: 'admin',
  created_at: '2023-01-01T00:00:00Z',
  updated_at: '2023-01-01T00:00:00Z',
};

describe('Layout Components', () => {
  describe('Sidebar', () => {
    it('renders sidebar with user information', () => {
      render(
        <Sidebar
          user={mockUser}
          isOpen={true}
          onClose={jest.fn()}
        />
      );

      expect(screen.getByText('QR Admin')).toBeInTheDocument();
      expect(screen.getByText('Test User')).toBeInTheDocument();
      expect(screen.getByText('admin')).toBeInTheDocument();
    });

    it('shows role-based menu items', () => {
      render(
        <Sidebar
          user={mockUser}
          isOpen={true}
          onClose={jest.fn()}
        />
      );

      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Customers')).toBeInTheDocument();
      expect(screen.getByText('QR Codes')).toBeInTheDocument();
      expect(screen.getByText('Users')).toBeInTheDocument();
      expect(screen.getByText('Settings')).toBeInTheDocument();
    });

    it('filters menu items based on user role', () => {
      const analystUser: UserWithRole = {
        ...mockUser,
        role: 'analyst',
      };

      render(
        <Sidebar
          user={analystUser}
          isOpen={true}
          onClose={jest.fn()}
        />
      );

      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Customers')).toBeInTheDocument();
      expect(screen.queryByText('QR Codes')).not.toBeInTheDocument();
      expect(screen.queryByText('Users')).not.toBeInTheDocument();
      expect(screen.queryByText('Settings')).not.toBeInTheDocument();
    });

    it('calls onClose when close button is clicked', () => {
      const onClose = jest.fn();
      render(
        <Sidebar
          user={mockUser}
          isOpen={true}
          onClose={onClose}
        />
      );

      const closeButton = screen.getByRole('button');
      fireEvent.click(closeButton);
      expect(onClose).toHaveBeenCalled();
    });

    it('applies correct responsive classes', () => {
      const { container } = render(
        <Sidebar
          user={mockUser}
          isOpen={true}
          onClose={jest.fn()}
        />
      );

      const sidebar = container.querySelector('.fixed.inset-y-0');
      expect(sidebar).toHaveClass('lg:translate-x-0', 'lg:static');
    });

    it('shows mobile overlay when open', () => {
      render(
        <Sidebar
          user={mockUser}
          isOpen={true}
          onClose={jest.fn()}
        />
      );

      // Check for overlay (it should be in the DOM)
      const overlay = document.querySelector('.bg-black.bg-opacity-50');
      expect(overlay).toBeInTheDocument();
    });
  });

  describe('Header', () => {
    it('renders header with user information', () => {
      render(
        <Header
          user={mockUser}
          onMenuClick={jest.fn()}
          onLogout={jest.fn()}
        />
      );

      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Test User')).toBeInTheDocument();
    });

    it('calls onMenuClick when menu button is clicked', () => {
      const onMenuClick = jest.fn();
      render(
        <Header
          user={mockUser}
          onMenuClick={onMenuClick}
          onLogout={jest.fn()}
        />
      );

      const menuButton = screen.getAllByRole('button')[0];
      fireEvent.click(menuButton);
      expect(onMenuClick).toHaveBeenCalled();
    });

    it('shows user dropdown when user button is clicked', () => {
      render(
        <Header
          user={mockUser}
          onMenuClick={jest.fn()}
          onLogout={jest.fn()}
        />
      );

      const userButton = screen.getByText('Test User').closest('button');
      fireEvent.click(userButton!);
      
      expect(screen.getByText('test@example.com')).toBeInTheDocument();
      expect(screen.getByText('Profile Settings')).toBeInTheDocument();
      expect(screen.getByText('Sign out')).toBeInTheDocument();
    });

    it('calls onLogout when sign out is clicked', () => {
      const onLogout = jest.fn();
      render(
        <Header
          user={mockUser}
          onMenuClick={jest.fn()}
          onLogout={onLogout}
        />
      );

      const userButton = screen.getByText('Test User').closest('button');
      fireEvent.click(userButton!);
      
      const signOutButton = screen.getByText('Sign out');
      fireEvent.click(signOutButton);
      expect(onLogout).toHaveBeenCalled();
    });

    it('has responsive design classes', () => {
      render(
        <Header
          user={mockUser}
          onMenuClick={jest.fn()}
          onLogout={jest.fn()}
        />
      );

      const header = screen.getByRole('banner');
      expect(header).toHaveClass('h-16');
      
      const menuButton = screen.getAllByRole('button')[0];
      expect(menuButton).toHaveClass('lg:hidden');
    });

    it('shows theme toggle button', () => {
      render(
        <Header
          user={mockUser}
          onMenuClick={jest.fn()}
          onLogout={jest.fn()}
        />
      );

      const themeButton = screen.getByTitle(/Switch to/);
      expect(themeButton).toBeInTheDocument();
    });
  });
});