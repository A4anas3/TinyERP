import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VerifyEmailPage } from './VerifyEmailPage';
import { authService } from '@/services/auth';

describe('VerifyEmailPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('reads token once, removes it from browser history, and submits once', async () => {
    window.history.pushState(null, '', '/verify-email?token=abc-123');
    const verifySpy = vi
      .spyOn(authService, 'verifyEmail')
      .mockResolvedValue({ message: 'Verified OK' });

    render(
      <MemoryRouter>
        <VerifyEmailPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Email verified')).toBeInTheDocument();
    });

    expect(verifySpy).toHaveBeenCalledTimes(1);
    expect(verifySpy).toHaveBeenCalledWith({ token: 'abc-123' });
    expect(window.location.search).toBe('');
  });
});
