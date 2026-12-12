import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  RotateCcw,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminNavSection,
  AdminProfile,
  WorkspaceDataMode,
} from '../types';

interface AdminLayoutProps {
  activeSection: AdminNavSection;
  onSelectSection: (section: AdminNavSection) => void;
  onRequestLogout: () => void;
  adminProfile: AdminProfile;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  dataMode: WorkspaceDataMode;
  onRefresh: () => void;
  children: React.ReactNode;
}

const SIDEBAR_ITEMS: Array<{
  id: AdminNavSection;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'students', label: 'Students', Icon: Users },
  { id: 'live-monitoring', label: 'Live Monitoring', Icon: Radio },
  { id: 'attempts-recovery', label: 'Attempts & Recovery', Icon: RotateCcw },
  { id: 'reports', label: 'Reports', Icon: FileBarChart2 },
  { id: 'diagnostics', label: 'System Diagnostics', Icon: Activity },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

const PAGE_TITLES: Record<AdminNavSection, string> = {
  overview: 'Dashboard Overview',
  students: 'Students',
  'live-monitoring': 'Live Assessment Monitoring',
  'attempts-recovery': 'Attempts & Recovery',
  reports: 'Reports',
  diagnostics: 'System Diagnostics',
  settings: 'Settings',
};

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  activeSection,
  onSelectSection,
  onRequestLogout,
  adminProfile,
  globalSearch,
  onGlobalSearchChange,
  dataMode,
  onRefresh,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleNav = (section: AdminNavSection) => {
    onSelectSection(section);
    setMobileOpen(false);
  };
  const profileInitials = adminProfile.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase() || 'AD';

  return (
    <div className="flex min-h-screen bg-[#F5F5F6] text-zinc-950">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed Warm Yellow Left Sidebar (Reference Layout) */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col border-r border-[#E5B800] bg-[#FAD02C] text-zinc-950 transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* TalentTrack Brand Header */}
        <div className="flex h-16 items-center justify-between px-5">
          <button
            type="button"
            onClick={() => handleNav('overview')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-950 font-display text-xs font-bold tracking-tight text-[#FAD02C]">
              TT
            </span>
            <span className="whitespace-nowrap font-display text-lg font-bold tracking-tight text-zinc-950">
              TalentTrack
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-zinc-900 hover:bg-[#E5B800] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 px-3 py-3">
          {SIDEBAR_ITEMS.map(({ id, label, Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNav(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                  active
                    ? 'bg-[#E5B600] font-semibold text-zinc-950 ring-1 ring-zinc-950/15'
                    : 'font-medium text-zinc-900 hover:bg-[#F2C30F]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-zinc-950" aria-hidden="true" />
                <span className="truncate whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Logout */}
        <div className="border-t border-[#E5B800] p-3">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onRequestLogout();
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-[13px] font-medium text-zinc-950 transition-colors hover:bg-[#F2C30F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
          >
            <LogOut className="h-4 w-4 shrink-0 text-zinc-950" aria-hidden="true" />
            <span className="whitespace-nowrap">Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact White Top Header: Page Title (left) — Search Bar (right) — Profile Dropdown (far right) */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-zinc-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="truncate whitespace-nowrap font-display text-lg font-bold tracking-tight text-zinc-950">
              {PAGE_TITLES[activeSection]}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-3 sm:gap-4">
            {/* Search bar towards the right */}
            <div className="relative hidden w-56 sm:block md:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search student ID or name..."
                aria-label="Search platform records"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-[#F5F5F6] pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Administrator Profile Icon & Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-50"
                aria-expanded={profileMenuOpen}
                aria-label="Administrator profile menu"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FAD02C] font-display text-[11px] font-bold text-zinc-950">
                  {profileInitials}
                </span>
                <span className="hidden whitespace-nowrap font-semibold text-zinc-900 md:inline">
                  {adminProfile.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-zinc-200 bg-white py-1 shadow-sm">
                  <div className="border-b border-zinc-100 px-3.5 py-2">
                    <p className="truncate text-xs font-semibold text-zinc-950">{adminProfile.name}</p>
                    <p className="truncate text-[11px] text-zinc-500">{adminProfile.role}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSelectSection('settings');
                    }}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs text-zinc-700 hover:bg-zinc-50"
                  >
                    <Settings className="h-3.5 w-3.5 text-zinc-500" />
                    <span>Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onRequestLogout();
                    }}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5 text-red-600" />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Backend state */}
        <div className="border-b border-zinc-200 bg-white px-4 py-2 sm:px-6">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-zinc-600">
              <strong className="text-zinc-950">
                {dataMode === 'live'
                  ? 'Live assessment data'
                  : dataMode === 'loading' ? 'Loading dashboard data' : 'Backend unavailable'}
              </strong>
              {' · '}
              {dataMode === 'live'
                ? 'Records are loaded from the TalentTrack API.'
                : dataMode === 'loading'
                  ? 'Waiting for records from the TalentTrack API.'
                  : 'No sample or placeholder records are displayed.'}
            </span>
            <button type="button" onClick={onRefresh} className="rounded-md border border-zinc-200 px-2.5 py-1 font-semibold text-zinc-700 hover:bg-zinc-50">
              Refresh data
            </button>
          </div>
        </div>

        {/* Main Content Canvas */}
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
};
