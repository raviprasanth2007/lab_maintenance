import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  FlaskConical,
  Package,
  ClipboardList,
  AlertTriangle,
  BarChart3,
  Bell,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  User as UserIcon,
  Shield,
  PlusSquare,
  ListChecks,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/api/client';
import { cn, humanizeEnum } from '@/lib/utils';
import { can, Permission } from '@/lib/permissions';
import { LabSphereLogo, getLabIdentity } from '@/components/shared/BrandMark';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: Permission;
  end?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

function getInitials(name?: string): string {
  if (!name) return 'LS';
  return name
    .replace(/^(Dr\.|Prof\.|Er\.|Ms\.|Mr\.|CA)\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdmin = can(user, 'dashboard:admin');
  const labIdentity = getLabIdentity(user?.laboratory?.code);

  const { data: notifData } = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: async () => (await api.get('/notifications')).data.data as { unreadCount: number },
    refetchInterval: 30000,
    enabled: Boolean(user),
  });

  // Strict centralized role-based navigation (zero unauthorized links rendered)
  const navGroups: NavGroup[] = [
    {
      label: 'WORKSPACE',
      items: [
        { to: '/dashboard/admin', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard:admin' },
        { to: '/admin/laboratories', label: 'Laboratories', icon: FlaskConical, permission: 'labs:view_all' },
        { to: '/inventory/equipment', label: 'All Inventory', icon: Package, permission: 'inventory:view_all' },
        { to: '/requests/queue', label: 'Material Requests', icon: ClipboardList, permission: 'requests:review' },
        { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, permission: 'reports:all' },
      ],
    },
    {
      label: 'MY LABORATORY',
      items: [
        { to: '/dashboard/lab', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard:lab' },
        { to: '/inventory/equipment', label: 'My Inventory', icon: Package, permission: 'inventory:view_own' },
        { to: '/maintenance/incidents', label: 'Damage & Missing', icon: AlertTriangle, permission: 'incidents:report' },
        { to: '/requests', label: 'Request Materials', icon: PlusSquare, permission: 'requests:create', end: true },
        { to: '/requests/queue', label: 'My Requests', icon: ListChecks, permission: 'requests:view_own' },
        { to: '/reports', label: 'My Reports', icon: BarChart3, permission: 'reports:own' },
      ],
    },
    {
      label: 'ACCOUNT',
      items: [
        { to: '/notifications', label: 'Notifications', icon: Bell, permission: 'notifications:view' },
        { to: '/profile', label: 'My Profile', icon: UserIcon, permission: 'profile:view' },
      ],
    },
  ];

  const breadcrumbs = location.pathname
    .split('/')
    .filter(Boolean)
    .map((seg) => humanizeEnum(seg));
  const currentPageTitle = breadcrumbs[breadcrumbs.length - 1] || 'Dashboard';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#363B43] text-[#F1EBE4] border-r border-[#292D34]">
      {/* Brand Area */}
      <div className="flex h-[68px] items-center justify-between border-b border-[#454B54] px-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <LabSphereLogo size={36} />
          {!collapsed && (
            <div className="truncate">
              <div className="font-display text-[17px] font-bold text-[#F1EBE4] leading-tight tracking-tight">
                LabSphere
              </div>
              <div className="text-[10px] font-medium text-[#B9BDC3] tracking-[0.06em] uppercase truncate">
                Institutional Portal
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-[8px] p-1 text-[#B9BDC3] hover:bg-[#454B54] hover:text-[#F1EBE4] lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Sections — ONLY authorized groups & items rendered */}
      <nav className="sidebar-scroll flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Main navigation">
        {navGroups.map((group) => {
          const visible = group.items.filter((item) => can(user, item.permission));
          if (!visible.length) return null;
          return (
            <div key={group.label}>
              {!collapsed && (
                <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9BDC3]">
                  {group.label}
                </div>
              )}
              <div className="space-y-1.5">
                {visible.map((item) => (
                  <NavLink
                    key={item.to + item.label}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-[9px] px-3 py-2.5 text-[13px] font-medium transition-all duration-150',
                        isActive
                          ? 'bg-[#E6A375] text-[#292D34] font-semibold shadow-sm'
                          : 'text-[#F1EBE4] hover:bg-[#454B54]',
                      )
                    }
                    title={collapsed ? item.label : undefined}
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon
                          className={cn(
                            'h-[17px] w-[17px] shrink-0',
                            isActive ? 'text-[#292D34]' : 'text-[#B9BDC3]',
                          )}
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </>
                    )}
                  </NavLink>
                ))}
                {group.label === 'ACCOUNT' && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-3 rounded-[9px] px-3 py-2.5 text-[13px] font-medium text-[#F1EBE4] transition-colors duration-150 hover:bg-[#454B54]"
                    title={collapsed ? 'Logout' : undefined}
                  >
                    <LogOut className="h-[17px] w-[17px] shrink-0 text-[#B9BDC3]" />
                    {!collapsed && <span>Logout</span>}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#D8D5D0]">
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-[width] duration-200 ease-out',
          collapsed ? 'w-[76px]' : 'w-[248px]',
        )}
      >
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden animate-fade-in">
          <div className="w-[260px] max-w-[85vw] animate-slide-in-left">{sidebarContent}</div>
          <div className="flex-1 bg-[#292D34]/55" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Navigation */}
        <header className="sticky top-0 z-30 flex h-[68px] shrink-0 items-center justify-between border-b border-[#C8C4BE] bg-[#F8F4EF] px-4 lg:px-7">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-[8px] p-1.5 text-[#363B43] hover:bg-[#E7E1D9] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex rounded-[8px] p-1.5 text-[#62666D] transition-colors hover:bg-[#E7E1D9] hover:text-[#363B43]"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <div className="font-display text-[15px] font-semibold text-[#363B43] leading-tight truncate">
                {currentPageTitle}
              </div>
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[11px] text-[#777D85] truncate">
                <span className="font-medium text-[#62666D]">LabSphere</span>
                {breadcrumbs.map((b, i) => (
                  <React.Fragment key={i}>
                    <span className="text-[#B9B4AC]">/</span>
                    <span className={cn('truncate', i === breadcrumbs.length - 1 ? 'text-[#363B43] font-medium' : '')}>
                      {b}
                    </span>
                  </React.Fragment>
                ))}
              </nav>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-[8px] border border-[#C8C4BE] bg-[#F1EBE4] px-2.5 py-1 text-[11px] font-medium text-[#363B43]">
              {isAdmin ? <Shield className="h-3.5 w-3.5 text-[#C77B4D]" /> : <labIdentity.icon className="h-3.5 w-3.5 text-[#C77B4D]" />}
              {isAdmin ? 'Central Admin' : user?.laboratory?.shortName || 'Lab In-charge'}
            </span>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="relative rounded-[8px] p-2 text-[#62666D] transition-colors hover:bg-[#E7E1D9] hover:text-[#363B43]"
              aria-label="Notifications"
            >
              <Bell className="h-[18px] w-[18px]" />
              {(notifData?.unreadCount ?? 0) > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E6A375] px-1 text-[10px] font-bold text-[#292D34] ring-2 ring-[#F8F4EF]">
                  {notifData!.unreadCount > 9 ? '9+' : notifData!.unreadCount}
                </span>
              )}
            </button>

            <div className="h-6 w-px bg-[#C8C4BE] hidden sm:block" />

            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="hidden sm:flex items-center gap-2.5 rounded-[9px] px-2 py-1 text-left transition-colors hover:bg-[#E7E1D9]"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#363B43] text-[11px] font-semibold text-[#F1EBE4]">
                {getInitials(user?.fullName)}
              </div>
              <div className="leading-tight">
                <div className="text-xs font-semibold text-[#363B43]">{user?.fullName}</div>
                <div className="text-[10px] text-[#777D85]">
                  {isAdmin ? 'ADMIN' : 'LAB_INCHARGE'}
                </div>
              </div>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5 lg:p-7">
          <div key={location.pathname} className="page-enter mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
