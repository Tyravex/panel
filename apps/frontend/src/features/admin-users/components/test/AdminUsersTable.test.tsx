/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { AdminUsersTable } from '../AdminUsersTable';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

afterEach(() => {
  cleanup();
});

describe('AdminUsersTable navigation', () => {
  const createProps = (): ComponentProps<typeof AdminUsersTable> => ({
    search: '',
    setSearch: vi.fn(),
    status: '',
    onStatusFilter: vi.fn(),
    onSearch: vi.fn(),
    page: 1,
    setPage: vi.fn(),
    data: {
      items: [
        {
          id: 42,
          username: 'testuser',
          email: 'test@example.com',
          firstName: null,
          lastName: null,
          isActive: true,
          language: 'en',
          createdAt: '2026-01-01T00:00:00.000Z',
          roles: [],
          _count: {
            services: 0,
          },
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
      pages: 1,
    },
    loading: false,
    error: null,
    busy: false,
    canManage: true,
    canViewRoles: true,
    currentUserId: 1,
    onView: vi.fn(),
    onSelectRoles: vi.fn(),
    onEdit: vi.fn(),
    canEditDetails: true,
    onChangeStatus: vi.fn(),
  });

  it('opens user details when clicking the username', () => {
    const props = createProps();

    render(<AdminUsersTable {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'testuser' }));

    expect(props.onView).toHaveBeenCalledWith(props.data?.items[0]);
    expect(props.onSelectRoles).not.toHaveBeenCalled();
    expect(props.onEdit).not.toHaveBeenCalled();
  });

  it.each([
    [true, 'adminUsers.twoFactorEnabled', 'text-emerald-400'],
    [false, 'adminUsers.twoFactorDisabled', 'text-red-400'],
    [undefined, 'adminUsers.twoFactorUnknown', 'text-text-secondary'],
  ])('displays the 2FA status %s with an accessible label and tooltip', (enabled, label, color) => {
    const props = createProps();
    props.data!.items[0].twoFactorEnabled = enabled;
    render(<AdminUsersTable {...props} />);

    expect(screen.getByRole('columnheader', { name: 'adminUsers.twoFactor' })).toBeTruthy();
    const icon = screen.getByRole('img', { name: label });
    expect(icon.title).toBe(label);
    expect(icon.classList.contains(color)).toBe(true);
  });

  it('updates the 2FA indicator after refreshed account data', () => {
    const props = createProps();
    const user = { ...props.data!.items[0], twoFactorEnabled: false };
    const { rerender } = render(<AdminUsersTable {...props} data={{ ...props.data!, items: [user] }} />);
    expect(screen.getByRole('img', { name: 'adminUsers.twoFactorDisabled' })).toBeTruthy();

    rerender(<AdminUsersTable {...props} data={{ ...props.data!, items: [{ ...user, twoFactorEnabled: true }] }} />);
    expect(screen.getByRole('img', { name: 'adminUsers.twoFactorEnabled' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'adminUsers.twoFactorDisabled' })).toBeNull();
  });

  it('updates the photo when the user avatar changes and restores initials when removed', () => {
    const props = createProps();
    const user = props.data!.items[0];
    user.avatar = 'data:image/webp;base64,Zmlyc3Q=';
    const { rerender } = render(<AdminUsersTable {...props} />);
    expect(screen.getByRole('img', { name: user.username }).getAttribute('src')).toBe(user.avatar);

    const updated = { ...props, data: { ...props.data!, items: [{ ...user, avatar: 'data:image/webp;base64,c2Vjb25k' }] } };
    rerender(<AdminUsersTable {...updated} />);
    expect(screen.getByRole('img', { name: user.username }).getAttribute('src')).toBe(updated.data.items[0].avatar);

    rerender(<AdminUsersTable {...props} data={{ ...props.data!, items: [{ ...user, avatar: null }] }} />);
    expect(screen.queryByRole('img', { name: user.username })).toBeNull();
    expect(screen.getByText('TE')).toBeTruthy();
  });

  it('falls back to initials after an image failure and displays a new avatar afterwards', () => {
    const props = createProps();
    const user = { ...props.data!.items[0], avatar: 'https://example.com/unavailable.webp' };
    const { rerender } = render(<AdminUsersTable {...props} data={{ ...props.data!, items: [user] }} />);
    fireEvent.error(screen.getByRole('img', { name: user.username }));
    expect(screen.queryByRole('img', { name: user.username })).toBeNull();
    expect(screen.getByText('TE')).toBeTruthy();

    rerender(<AdminUsersTable {...props} data={{ ...props.data!, items: [{ ...user, avatar: 'data:image/webp;base64,bmV3' }] }} />);
    expect(screen.getByRole('img', { name: user.username }).getAttribute('src')).toBe('data:image/webp;base64,bmV3');
  });

  it('opens role management when clicking Roles', () => {
    const props = createProps();

    render(<AdminUsersTable {...props} />);

    fireEvent.click(
      screen.getByRole('button', { name: 'adminUsers.roles' }),
    );

    expect(props.onSelectRoles).toHaveBeenCalledWith(props.data?.items[0]);
    expect(props.onView).not.toHaveBeenCalled();
    expect(props.onEdit).not.toHaveBeenCalled();
  });

  it('opens user editing when clicking Edit', () => {
    const props = createProps();

    render(<AdminUsersTable {...props} />);

    fireEvent.click(
      screen.getByRole('button', { name: 'adminUsers.edit' }),
    );

    expect(props.onEdit).toHaveBeenCalledWith(props.data?.items[0]);
    expect(props.onView).not.toHaveBeenCalled();
    expect(props.onSelectRoles).not.toHaveBeenCalled();
  });
});
