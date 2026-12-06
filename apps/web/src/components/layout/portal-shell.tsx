'use client';

import { LogOut, Menu, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-provider';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export interface PortalNavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

export function PortalShell({
  portalTitle,
  navItems,
  mobileBottomNavItems,
  children,
}: {
  portalTitle: string;
  navItems: PortalNavItem[];
  mobileBottomNavItems?: PortalNavItem[];
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const t = useTranslations();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const targetLocale = t('nav.targetLocale');

  const handleLanguageSwitch = async () => {
    try {
      await apiRequest('/auth/me/preferences', {
        method: 'PATCH',
        body: { preferredLocale: targetLocale },
      });
    } catch {
      // Non-blocking preference sync
    }
    const swappedPath = pathname.replace(`/${locale}/`, `/${targetLocale}/`);
    router.push(swappedPath === pathname ? `/${targetLocale}/` : swappedPath);
  };

  const handleLogout = async () => {
    await logout();
    router.replace(`/${locale}/login/`);
  };

  return (
    <div className="min-h-screen bg-[#F8F6F0] text-[#242424]">
      <header className="sticky top-0 z-30 border-b border-[#E5DFD3] bg-white print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen((v) => !v);
              }}
              aria-label="Toggle navigation"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5DFD3] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <div className="flex items-center gap-2.5">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#702C36] text-sm font-semibold text-white"
                aria-hidden="true"
              >
                eS
              </div>
              <div>
                <p className="text-sm font-semibold text-[#702C36]">{t('app.brandName')}</p>
                <p className="text-xs text-[#59564F]">{portalTitle}</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <span className="hidden rounded-full border border-[#E5DFD3] bg-[#F8F6F0] px-3 py-1 text-xs font-medium text-[#242424] sm:inline-block">
                {user.username ?? user.phone ?? user.email}
              </span>
            ) : null}

            <Button variant="outline" onClick={() => void handleLanguageSwitch()}>
              {t('nav.switchLanguage')}
            </Button>

            <Button variant="subtle" onClick={() => void handleLogout()}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">{t('nav.signOut')}</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 sm:px-6">
        <aside className="hidden w-60 shrink-0 lg:block print:hidden">
          <nav
            aria-label={portalTitle}
            className="space-y-1 rounded-xl border border-[#E5DFD3] bg-white p-3"
          >
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'bg-[#702C36] text-white'
                      : 'text-[#242424] hover:bg-[#F8F6F0] hover:text-[#702C36]',
                  )}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        {mobileMenuOpen ? (
          <div className="fixed inset-0 top-16 z-20 bg-black/30 lg:hidden">
            <nav className="w-72 max-w-full space-y-1 bg-white p-4 shadow-lg">
              {navItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      setMobileMenuOpen(false);
                    }}
                    className={cn(
                      'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                      active ? 'bg-[#702C36] text-white' : 'text-[#242424] hover:bg-[#F8F6F0]',
                    )}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ) : null}

        <main className="min-w-0 flex-1 space-y-6 pb-20 lg:pb-6">{children}</main>
      </div>

      {mobileBottomNavItems && mobileBottomNavItems.length > 0 ? (
        <nav
          aria-label={`${portalTitle} mobile`}
          className="fixed inset-x-0 bottom-0 z-20 grid border-t border-[#E5DFD3] bg-white/95 backdrop-blur lg:hidden print:hidden"
          style={{
            gridTemplateColumns: `repeat(${String(mobileBottomNavItems.length)}, minmax(0, 1fr))`,
          }}
        >
          {mobileBottomNavItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors',
                  active ? 'text-[#702C36]' : 'text-[#59564F] hover:text-[#242424]',
                )}
              >
                {item.icon}
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
