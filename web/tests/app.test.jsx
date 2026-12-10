import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../src/api/client', async (importOriginal) => ({
  ...(await importOriginal()),
  api: { login: vi.fn(), me: vi.fn() },
}));

import { api, ApiError, tokenStore } from '../src/api/client';
import { AuthProvider } from '../src/auth/AuthContext';
import App from '../src/App';

const engineer = { id: 1, email: 'engineer@bomtrace.dev', role: 'ENGINEER' };

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
});

describe('login and protected routes', () => {
  it('sends a visitor without a token to the login page', async () => {
    renderApp('/');

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByText(/Welcome/)).not.toBeInTheDocument();
  });

  it('logs in, stores the token and shows the app with the user and role', async () => {
    api.login.mockResolvedValue({ user: engineer, token: 'tok' });
    renderApp('/');

    await userEvent.type(await screen.findByLabelText('Email'), 'engineer@bomtrace.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'secret-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Welcome')).toBeInTheDocument();
    expect(screen.getByText('ENGINEER')).toBeInTheDocument();
    expect(api.login).toHaveBeenCalledWith('engineer@bomtrace.dev', 'secret-password');
    expect(tokenStore.get()).toBe('tok');
  });

  it('shows the server message for a wrong password and stays on the form', async () => {
    api.login.mockRejectedValue(new ApiError('Invalid email or password', 401));
    renderApp('/');

    await userEvent.type(await screen.findByLabelText('Email'), 'engineer@bomtrace.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(tokenStore.get()).toBeNull();
  });

  it('fills the form with the demo approver login', async () => {
    renderApp('/login');

    await userEvent.click(await screen.findByRole('button', { name: 'Demo approver' }));

    expect(screen.getByLabelText('Email')).toHaveValue('approver@bomtrace.dev');
    expect(screen.getByLabelText('Password')).toHaveValue('BomTrace-App-2026');
  });

  it('restores the session from a stored token without showing the login page', async () => {
    tokenStore.set('tok');
    api.me.mockResolvedValue({ user: engineer });
    renderApp('/');

    expect(await screen.findByText('Welcome')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  it('drops a stored token the server no longer accepts', async () => {
    tokenStore.set('stale');
    api.me.mockRejectedValue(new ApiError('Invalid or expired token', 401));
    renderApp('/');

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
  });

  it('logs out and returns to the login page', async () => {
    tokenStore.set('tok');
    api.me.mockResolvedValue({ user: engineer });
    renderApp('/');

    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
  });
});