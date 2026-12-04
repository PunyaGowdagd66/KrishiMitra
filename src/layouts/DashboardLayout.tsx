import React, { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Sprout,
  MessageSquare,
  FileUp,
  Bug,
  CloudSun,
  Compass,
  IndianRupee,
  BarChart3,
  Bell,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Farmer Dashboard', icon: LayoutDashboard },
  { to: '/farms', label: 'Farm Profiles', icon: Sprout },
  { to: '/advisor', label: 'AI Farming Advisor', icon: MessageSquare },
  { to: '/multimodal', label: 'Multimodal Hub', icon: FileUp },
  { to: '/pest-detection', label: 'Pest & Disease', icon: Bug },
  { to: '/weather-soil', label: 'Weather & Soil', icon: CloudSun },
  { to: '/recommendations', label: 'Recommendations', icon: Compass },
  { to: '/market', label: 'Market Intelligence', icon: IndianRupee },
  { to: '/analytics', label: 'Progress Analytics', icon: BarChart3 },
  { to: '/notifications', label: 'Notifications', icon: Bell },
];

export function DashboardLayout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [providerMode, setProviderMode] = useState<'LIVE' | 'DEMO MODE'>('DEMO MODE');

  useEffect(() => {
    apiRequest<{ unreadCount: number }>('/api/notifications')
      .then((res) => setUnreadCount(res.unreadCount))
      .catch(() => {});

    apiRequest<{ providers: { ibmGranite: { mode: 'LIVE' | 'DEMO MODE' } } }>('/api/health')
      .then((res) => setProviderMode(res.providers.ibmGranite.mode))
      .catch(() => {});
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F5F7F3] text-[#14231B] flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#183B2B] text-white flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <NavLink to="/" className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            KrishiMitra
          </NavLink>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-white/80 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1" aria-label="Main workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#347653] text-white'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span className="font-mono text-xs tabular-nums bg-white/15 px-1.5 py-0.5 rounded">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}

          {user?.role === 'admin' && (
            <NavLink
              to="/admin"
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap mt-3 border-t border-white/10 pt-3 ${
                  isActive
                    ? 'bg-[#347653] text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin Console</span>
            </NavLink>
          )}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-xs text-white/75 leading-relaxed">
            <div className="font-medium text-white truncate">{user?.full_name}</div>
            <div className="truncate">
              {user?.district}, {user?.state}
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#E8F3E5]">
              IBM Granite: {providerMode}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20 text-white transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-[#183B2B]/10 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#183B2B]/15 text-[#183B2B] hover:bg-[#E8F3E5]/50"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#14231B]/55 hidden sm:inline">Workspace</span>
              <span className="text-[#14231B]/35 hidden sm:inline">/</span>
              <h1 className="font-display text-base sm:text-lg font-semibold text-[#183B2B] truncate">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs font-mono text-[#347653] bg-[#E8F3E5] px-2.5 py-1 rounded-md whitespace-nowrap">
              {providerMode === 'LIVE' ? 'IBM Granite Live' : 'DEMO MODE (Sample + Local RAG)'}
            </span>
            <NavLink
              to="/advisor"
              className="px-4 py-2 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Ask Advisor
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
