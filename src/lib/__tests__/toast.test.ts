import { vi, describe, it, expect, beforeEach } from 'vitest';
import { message } from 'antd';

vi.mock('antd', () => ({
  message: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(),
  },
}));

describe('toast', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows success toast', async () => {
    const { toast } = await import('../toast');
    toast.success('OK');
    expect(message.success).toHaveBeenCalledWith('OK');
  });

  it('shows error toast', async () => {
    const { toast } = await import('../toast');
    toast.error('Fail');
    expect(message.error).toHaveBeenCalledWith('Fail');
  });

  it('shows info toast', async () => {
    const { toast } = await import('../toast');
    toast.info('Info');
    expect(message.info).toHaveBeenCalledWith('Info');
  });

  it('shows warning toast', async () => {
    const { toast } = await import('../toast');
    toast.warning('Warning');
    expect(message.warning).toHaveBeenCalledWith('Warning');
  });

  it('shows loading toast and returns dismiss function', async () => {
    const { toast } = await import('../toast');
    const dismiss = vi.fn();
    (message.loading as ReturnType<typeof vi.fn>).mockReturnValue(dismiss);
    
    const result = toast.loading('Loading...');
    expect(message.loading).toHaveBeenCalledWith('Loading...');
    expect(result).toBe(dismiss);
  });
});
