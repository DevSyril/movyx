import { vi, describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from '../ErrorBoundary';

vi.mock('antd', () => ({
  Result: vi.fn(({ title, subTitle, extra }: { title: string; subTitle: string; extra: React.ReactNode }) => (
    <div data-testid="error-result">
      <h1>{title}</h1>
      <p>{subTitle}</p>
      {extra}
    </div>
  )),
  Button: vi.fn(({ children, onClick, ...props }: { children: React.ReactNode; onClick: () => void; [key: string]: unknown }) => (
    <button onClick={onClick} {...props}>{children}</button>
  )),
}));

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    console.error = vi.fn();
  });

  it('renders children when no error', () => {
    render(
      <ErrorBoundary>
        <div data-testid="child">Child content</div>
      </ErrorBoundary>
    );
    expect(screen.getByTestId('child')).toBeInTheDocument();
    expect(screen.queryByTestId('error-result')).not.toBeInTheDocument();
  });

  it('shows error UI when child throws', () => {
    const ThrowError = () => {
      throw new Error('Test error');
    };
    
    render(
      <ErrorBoundary>
        <ThrowError />
      </ErrorBoundary>
    );
    
    expect(screen.getByTestId('error-result')).toBeInTheDocument();
    expect(screen.getByText('Test error')).toBeInTheDocument();
  });

  it('calls onReset when retry button clicked', () => {
    const onReset = vi.fn();
    const ThrowError = () => {
      throw new Error('Test error');
    };
    
    render(
      <ErrorBoundary onReset={onReset}>
        <ThrowError />
      </ErrorBoundary>
    );
    
    const retryButton = screen.getByRole('button', { name: /réessayer/i });
    fireEvent.click(retryButton);
    
    expect(onReset).toHaveBeenCalled();
  });

  it('logs error to console', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ThrowError = () => {
      throw new Error('Test error');
    };
    
    render(
      <ErrorBoundary>
        <ThrowError />
      </ErrorBoundary>
    );
    
    expect(consoleError).toHaveBeenCalledWith('ErrorBoundary caught an error:', expect.any(Error));
    consoleError.mockRestore();
  });
});
