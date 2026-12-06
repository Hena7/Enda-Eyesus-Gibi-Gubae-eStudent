import { fireEvent, render, screen } from '@testing-library/react';
import { Home, BookOpen, Award } from 'lucide-react';
import { NextIntlClientProvider } from 'next-intl';

import { PortalShell } from '@/components/layout/portal-shell';
import enMessages from '@/messages/en.json';

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('next/navigation', () => ({
  usePathname: () => '/en/student/results',
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
}));

jest.mock('@/features/auth/auth-provider', () => ({
  useAuth: () => ({
    user: {
      id: 'stu-1',
      username: 'selam.student',
      phone: '+251911000001',
      email: 'selam@example.com',
      role: 'STUDENT',
    },
    logout: jest.fn(),
  }),
}));

jest.mock('@/lib/api-client', () => ({
  apiRequest: jest.fn().mockResolvedValue({ ok: true }),
}));

describe('PortalShell accessibility & responsive navigation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.clearAllMocks();
  });

  const navItems = [
    { href: '/en/student', label: 'Overview', icon: <Home className="h-4 w-4" /> },
    { href: '/en/student/courses', label: 'Courses', icon: <BookOpen className="h-4 w-4" /> },
    { href: '/en/student/results', label: 'Results', icon: <Award className="h-4 w-4" /> },
  ];

  it('renders semantic landmarks and a skip-to-main-content link', () => {
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <PortalShell
          portalTitle="Student Portal"
          navItems={navItems}
          mobileBottomNavItems={navItems}
        >
          <p>Portal Content</p>
        </PortalShell>
      </NextIntlClientProvider>,
    );

    const skipLink = screen.getByRole('link', { name: enMessages.nav.skipToContent });
    expect(skipLink).toHaveAttribute('href', '#main-content');

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(main).toHaveAttribute('tabindex', '-1');

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Student Portal' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Student Portal mobile' })).toBeInTheDocument();
  });

  it('persists desktop sidebar collapse state in localStorage', () => {
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <PortalShell portalTitle="Student Portal" navItems={navItems}>
          <p>Content</p>
        </PortalShell>
      </NextIntlClientProvider>,
    );

    const collapseBtn = screen.getByRole('button', { name: enMessages.nav.collapseSidebar });
    fireEvent.click(collapseBtn);

    expect(window.localStorage.getItem('estudent.sidebarCollapsed')).toBe('true');
    expect(screen.getByRole('button', { name: enMessages.nav.expandSidebar })).toBeInTheDocument();
  });

  it('opens the mobile drawer and closes cleanly on Escape key', () => {
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <PortalShell portalTitle="Student Portal" navItems={navItems}>
          <p>Content</p>
        </PortalShell>
      </NextIntlClientProvider>,
    );

    const toggleBtn = screen.getByRole('button', { name: enMessages.nav.toggleNavigation });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('navigation', { name: 'Student Portal drawer' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: 'Student Portal drawer' })).toBeNull();
  });
});
