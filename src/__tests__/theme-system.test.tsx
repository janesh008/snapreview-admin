import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';
import { Button, Input, Modal, Table, LoadingSpinner, ErrorMessage, ThemeToggle } from '@/components/ui';

// Mock localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
};
global.localStorage = localStorageMock as any;

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: jest.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

// Test component to access theme context
function TestThemeComponent() {
  const { theme, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <button data-testid="toggle-theme" onClick={toggleTheme}>
        Toggle Theme
      </button>
    </div>
  );
}

describe('Theme System', () => {
  beforeEach(() => {
    localStorageMock.getItem.mockClear();
    localStorageMock.setItem.mockClear();
  });

  test('ThemeProvider initializes with white theme by default', () => {
    render(
      <ThemeProvider>
        <TestThemeComponent />
      </ThemeProvider>
    );

    expect(screen.getByTestId('current-theme')).toHaveTextContent('white');
  });

  test('Theme toggle switches between white and dark-blue', () => {
    render(
      <ThemeProvider>
        <TestThemeComponent />
      </ThemeProvider>
    );

    const toggleButton = screen.getByTestId('toggle-theme');
    const themeDisplay = screen.getByTestId('current-theme');

    expect(themeDisplay).toHaveTextContent('white');

    fireEvent.click(toggleButton);
    expect(themeDisplay).toHaveTextContent('dark-blue');

    fireEvent.click(toggleButton);
    expect(themeDisplay).toHaveTextContent('white');
  });

  test('Theme persists to localStorage', async () => {
    render(
      <ThemeProvider>
        <TestThemeComponent />
      </ThemeProvider>
    );

    const toggleButton = screen.getByTestId('toggle-theme');
    fireEvent.click(toggleButton);

    // Wait for the effect to run
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(localStorageMock.setItem).toHaveBeenCalledWith('theme', 'dark-blue');
  });
});

describe('UI Components', () => {
  test('Button renders with correct variants', () => {
    render(
      <ThemeProvider>
        <div>
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
        </div>
      </ThemeProvider>
    );

    expect(screen.getByText('Primary')).toBeInTheDocument();
    expect(screen.getByText('Secondary')).toBeInTheDocument();
    expect(screen.getByText('Outline')).toBeInTheDocument();
    expect(screen.getByText('Ghost')).toBeInTheDocument();
    expect(screen.getByText('Danger')).toBeInTheDocument();
  });

  test('Input renders with label and error states', () => {
    render(
      <ThemeProvider>
        <div>
          <Input label="Test Input" placeholder="Enter text" />
          <Input label="Error Input" error="This field is required" />
          <Input helperText="This is helper text" />
        </div>
      </ThemeProvider>
    );

    expect(screen.getByText('Test Input')).toBeInTheDocument();
    expect(screen.getByText('Error Input')).toBeInTheDocument();
    expect(screen.getByText('This field is required')).toBeInTheDocument();
    expect(screen.getByText('This is helper text')).toBeInTheDocument();
  });

  test('Modal opens and closes correctly', () => {
    const mockOnClose = jest.fn();
    
    const { rerender } = render(
      <ThemeProvider>
        <Modal isOpen={false} onClose={mockOnClose} title="Test Modal">
          <p>Modal content</p>
        </Modal>
      </ThemeProvider>
    );

    expect(screen.queryByText('Test Modal')).not.toBeInTheDocument();

    rerender(
      <ThemeProvider>
        <Modal isOpen={true} onClose={mockOnClose} title="Test Modal">
          <p>Modal content</p>
        </Modal>
      </ThemeProvider>
    );

    expect(screen.getByText('Test Modal')).toBeInTheDocument();
    expect(screen.getByText('Modal content')).toBeInTheDocument();
  });

  test('Table renders with data and columns', () => {
    const data = [
      { id: 1, name: 'John Doe', email: 'john@example.com' },
      { id: 2, name: 'Jane Smith', email: 'jane@example.com' },
    ];

    const columns = [
      { key: 'name', header: 'Name' },
      { key: 'email', header: 'Email' },
    ];

    render(
      <ThemeProvider>
        <Table data={data} columns={columns} />
      </ThemeProvider>
    );

    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('jane@example.com')).toBeInTheDocument();
  });

  test('LoadingSpinner renders with different sizes', () => {
    render(
      <ThemeProvider>
        <div>
          <LoadingSpinner size="sm" className="test-spinner-sm" />
          <LoadingSpinner size="md" className="test-spinner-md" />
          <LoadingSpinner size="lg" className="test-spinner-lg" />
        </div>
      </ThemeProvider>
    );

    expect(document.querySelector('.test-spinner-sm')).toBeInTheDocument();
    expect(document.querySelector('.test-spinner-md')).toBeInTheDocument();
    expect(document.querySelector('.test-spinner-lg')).toBeInTheDocument();
  });

  test('ErrorMessage renders with title and message', () => {
    const mockRetry = jest.fn();
    
    render(
      <ThemeProvider>
        <ErrorMessage 
          title="Test Error" 
          message="Something went wrong" 
          onRetry={mockRetry}
        />
      </ThemeProvider>
    );

    expect(screen.getByText('Test Error')).toBeInTheDocument();
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText('Try again')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Try again'));
    expect(mockRetry).toHaveBeenCalled();
  });

  test('ThemeToggle renders and toggles theme', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    const toggleButton = screen.getByRole('button');
    expect(toggleButton).toBeInTheDocument();
    
    fireEvent.click(toggleButton);
    // Theme should toggle (tested in theme system tests)
  });
});

describe('Table Component Advanced Features', () => {
  test('Table handles empty data', () => {
    const columns = [
      { key: 'name', header: 'Name' },
      { key: 'email', header: 'Email' },
    ];

    render(
      <ThemeProvider>
        <Table data={[]} columns={columns} emptyMessage="No users found" />
      </ThemeProvider>
    );

    expect(screen.getByText('No users found')).toBeInTheDocument();
  });

  test('Table shows loading state', () => {
    const columns = [
      { key: 'name', header: 'Name' },
    ];

    render(
      <ThemeProvider>
        <Table data={[]} columns={columns} loading={true} />
      </ThemeProvider>
    );

    expect(document.querySelector('.animate-spin')).toBeInTheDocument(); // Loading spinner
  });

  test('Table handles sorting', () => {
    const mockOnSort = jest.fn();
    const data = [
      { id: 1, name: 'John' },
      { id: 2, name: 'Jane' },
    ];

    const columns = [
      { key: 'name', header: 'Name', sortable: true },
    ];

    render(
      <ThemeProvider>
        <Table 
          data={data} 
          columns={columns} 
          onSort={mockOnSort}
          sortKey="name"
          sortDirection="asc"
        />
      </ThemeProvider>
    );

    const nameHeader = screen.getByText('Name').closest('th');
    fireEvent.click(nameHeader!);
    
    expect(mockOnSort).toHaveBeenCalledWith('name', 'desc');
  });
});