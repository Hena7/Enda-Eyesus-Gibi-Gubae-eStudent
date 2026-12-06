'use client';

import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-provider';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export interface PortalNavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'estudent.sidebarCollapsed';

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === 'true') {
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage access restriction
    }
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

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
    <div className="min-h-screen overflow-x-clip bg-[#F8F6F0] text-[#242424]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#702C36] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-30 border-b border-[#E5DFD3] bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen((v) => !v);
              }}
              aria-label={t('nav.toggleNavigation')}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5DFD3] text-[#242424] hover:border-[#702C36] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#B08D48]/50 bg-[#702C36] text-sm font-semibold text-white"
                aria-hidden="true"
              >
                eS
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#702C36] sm:text-sm">
                  {t('app.brandName')}
                </p>
                <p className="truncate text-[11px] text-[#59564F] sm:text-xs">{portalTitle}</p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {user ? (
              <span className="hidden max-w-44 truncate rounded-full border border-[#E5DFD3] bg-[#F8F6F0] px-3 py-1 text-xs font-medium text-[#242424] md:inline-block">
                {user.username ?? user.phone ?? user.email}
              </span>
            ) : null}

            <Button
              variant="outline"
              className="px-2.5 text-xs sm:px-4 sm:text-sm"
              onClick={() => void handleLanguageSwitch()}
            >
              {t('nav.switchLanguage')}
            </Button>

            <Button variant="subtle" className="px-2.5 sm:px-4" onClick={() => void handleLogout()}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">{t('nav.signOut')}</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-3 py-5 sm:px-6 sm:py-6">
        <aside
          className={cn(
            'hidden shrink-0 transition-[width] duration-200 lg:block print:hidden',
            sidebarCollapsed ? 'w-16' : 'w-60',
          )}
        >
          <div className="sticky top-20 space-y-2 rounded-xl border border-[#E5DFD3] bg-white p-2.5">
            <div className={cn('flex', sidebarCollapsed ? 'justify-center' : 'justify-end')}>
              <button
                type="button"
                onClick={toggleSidebarCollapse}
                aria-label={sidebarCollapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
                title={sidebarCollapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5DFD3] text-[#59564F] hover:border-[#702C36] hover:text-[#702C36]"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <nav aria-label={portalTitle} className="space-y-1">
              {navItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={sidebarCollapsed ? item.label : undefined}
                    aria-label={item.label}
                    className={cn(
                      'flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      sidebarCollapsed ? 'justify-center px-0' : 'gap-3',
                      active
                        ? 'bg-[#702C36] text-white'
                        : 'text-[#242424] hover:bg-[#F8F6F0] hover:text-[#702C36]',
                    )}
                  >
                    {item.icon}
                    {!sidebarCollapsed ? <span className="truncate">{item.label}</span> : null}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        {mobileMenuOpen ? (
          <div className="fixed inset-0 top-14 z-40 flex lg:hidden print:hidden">
            <button
              type="button"
              aria-label={t('nav.toggleNavigation')}
              onClick={() => {
                setMobileMenuOpen(false);
              }}
              className="fixed inset-0 top-14 bg-black/40 backdrop-blur-[1px]"
            />
            <nav
              aria-label={`${portalTitle} drawer`}
              className="relative z-10 h-full w-72 max-w-[85vw] overflow-y-auto border-r border-[#E5DFD3] bg-white p-4 shadow-xl"
            >
              <div className="space-y-1">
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
              </div>
            </nav>
          </div>
        ) : null}

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 space-y-6 pb-20 lg:pb-6">
          {children}
        </main>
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
