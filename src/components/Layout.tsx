import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BatteryCharging,
  Cpu,
  Home,
  Leaf,
  Menu,
  Monitor,
  Moon,
  RotateCcw,
  Sliders,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { useCampusCharge } from '../context/CampusChargeContext';
import type { AppPage, ColorSchemePreference } from '../types/campusCharge';
import { ConfirmDialog } from './ConfirmDialog';

interface NavItem {
  id: AppPage;
  label: string;
  Icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'landing', label: 'Overview', Icon: Home },
  { id: 'student', label: 'Request Charging', Icon: BatteryCharging },
  { id: 'admin', label: 'Admin Dashboard', Icon: BarChart3 },
  { id: 'allocation', label: 'Allocation Engine', Icon: Cpu },
  { id: 'planner', label: 'Infrastructure Planner', Icon: Sliders },
  { id: 'sustainability', label: 'Sustainability', Icon: Leaf },
];

const PAGE_TITLES: Record<AppPage, string> = {
  landing: 'Overview | CampusCharge',
  student: 'Request Charging | CampusCharge',
  admin: 'Admin Dashboard | CampusCharge',
  planner: 'Infrastructure Planner | CampusCharge',
  allocation: 'Allocation Engine | CampusCharge',
  sustainability: 'Sustainability | CampusCharge',
};

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    currentPage,
    setCurrentPage,
    colorScheme,
    resolvedTheme,
    setColorScheme,
    resetDemoData,
    requests,
  } = useCampusCharge();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    document.title = PAGE_TITLES[currentPage];
  }, [currentPage]);

  const handleNavigate = (page: AppPage) => {
    setCurrentPage(page);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmReset = () => {
    resetDemoData();
    setConfirmResetOpen(false);
    setAnnouncement('Demo data has been reset to the initial campus baseline.');
  };

  const activeDemandCount = requests.filter(
    (r) => r.status === 'scheduled' || r.status === 'pending' || r.status === 'unfulfillable'
  ).length;

  const themeOptions: Array<{
    value: ColorSchemePreference;
    label: string;
    Icon: typeof Sun;
  }> = [
    { value: 'system', label: 'Auto', Icon: Monitor },
    { value: 'light', label: 'Light', Icon: Sun },
    { value: 'dark', label: 'Dark', Icon: Moon },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-5 text-[var(--text-primary)]">
      <div>
        <button
          type="button"
          onClick={() => handleNavigate('landing')}
          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[var(--bg-elevated)]"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#065f46] to-[#00b875] text-white shadow-sm">
            <Zap className="h-4 w-4 animate-charge-pulse" aria-hidden="true" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight">CampusCharge</div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              Green Campus EV Suite
            </div>
          </div>
        </button>

        <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-3 py-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <span className="inline-block h-2 w-2 rounded-full bg-[#00b875] active-dot-glow" aria-hidden="true" />
            <span>Simulation Prototype</span>
          </div>
          Browser-local persistence only. No live hardware connections.
        </div>

        <nav aria-label="Primary" className="mt-5">
          <ul className="space-y-1">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const isCurrent = currentPage === id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={() => handleNavigate(id)}
                    className={`flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-all duration-200 ${
                      isCurrent
                        ? 'bg-[#065f46] font-medium text-white shadow-sm dark:bg-[#059669]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="flex-1 truncate">{label}</span>
                    {id === 'admin' && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                          isCurrent
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        }`}
                      >
                        {activeDemandCount}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <div className="mt-6 space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <fieldset className="space-y-1.5">
          <legend className="text-[11px] font-medium text-[var(--text-secondary)]">
            Theme ({colorScheme === 'system' ? `System · ${resolvedTheme}` : colorScheme})
          </legend>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-1">
            {themeOptions.map(({ value, label, Icon }) => {
              const active = colorScheme === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setColorScheme(value)}
                  className={`flex min-h-8 items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-all ${
                    active
                      ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-xs border border-[var(--border-subtle)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <button
          type="button"
          onClick={() => setConfirmResetOpen(true)}
          className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Demo Data</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] lg:flex">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Glass Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--bg-surface)] lg:backdrop-blur-md">
        <div className="sticky top-0 h-screen overflow-y-auto">{renderSidebarContent()}</div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => handleNavigate('landing')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#065f46] to-[#00b875] text-white">
              <Zap className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-sm font-semibold leading-tight">CampusCharge</span>
              <span className="block text-[11px] text-[var(--text-secondary)]">
                Simulation Prototype
              </span>
            </div>
          </button>

          <button
            type="button"
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-nav-drawer"
            aria-label="Open navigation menu"
            onClick={() => setMobileNavOpen(true)}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div id="mobile-nav-drawer" className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              aria-hidden="true"
              onClick={() => setMobileNavOpen(false)}
            />
            <div className="relative z-50 h-full w-72 max-w-[85vw] overflow-y-auto border-r border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] shadow-xl">
              <div className="flex justify-end px-4 pt-3">
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              {renderSidebarContent()}
            </div>
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-6 sm:px-8 lg:px-10 lg:py-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>

        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-xs text-[var(--text-secondary)] backdrop-blur-md sm:px-8 lg:px-10">
          <div className="mx-auto flex max-w-6xl flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
            <span>CampusCharge · Campus EV Planning &amp; Allocation Prototype</span>
            <span>Browser-local simulation (localStorage) · Not connected to live hardware</span>
          </div>
        </footer>
      </div>

      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset demo data?"
        description="This restores sample student requests, simulated pilot bays, planner assumptions, and sustainability defaults in your browser."
        confirmLabel="Reset Demo Data"
        cancelLabel="Cancel"
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
