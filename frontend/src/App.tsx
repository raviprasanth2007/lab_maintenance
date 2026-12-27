import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { getHomeRoute } from '@/types/auth';
import { can, Permission } from '@/lib/permissions';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/pages/auth/LoginPage';
import { ForgotPasswordPage, ResetPasswordPage } from '@/pages/auth/PasswordPages';
import { AdminDashboard } from '@/pages/admin/AdminDashboard';
import { LabDashboard } from '@/pages/inventory/LabDashboard';
import { AssetsQrPage, ConsumablesPage, EquipmentListPage, QrAssetDetailPage, StockMovementsPage } from '@/pages/inventory/InventoryPages';
import { ApprovalQueuePage, RequestDetailPage, RequestsListPage } from '@/pages/requests/RequestPages';
import { IncidentsPage, RepairsPage, WarrantiesPage } from '@/pages/maintenance/MaintenancePages';
import { GoodsReceiptsPage, PurchaseOrdersPage, VendorsPage } from '@/pages/procurement/ProcurementPages';
import { BudgetsPage, InvoicesPage } from '@/pages/finance/FinancePages';
import { AuditLogsPage, LaboratoriesPage, SettingsPage, UsersPage } from '@/pages/admin/AdminPages';
import { AccessDeniedPage, HelpPage, NotFoundPage, NotificationsPage, ProfilePage, ReportsPage } from '@/pages/shared/SharedPages';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 20_000, retry: 1, refetchOnWindowFocus: false } },
});

function ProtectedRoute({
  children,
  permission,
}: {
  children: React.ReactNode;
  permission?: Permission;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#D8D5D0] text-sm text-[#62666D]">
        Loading LabSphere session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (permission && !can(user, permission)) {
    return <Navigate to={getHomeRoute(user)} replace />;
  }
  return <>{children}</>;
}

function MyOrAdminRequestsRoute() {
  const { user } = useAuth();
  return user?.role === 'ADMIN' ? <ApprovalQueuePage /> : <RequestsListPage />;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomeRoute(user)} replace />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/change-password" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

            <Route path="/" element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
              <Route index element={<HomeRedirect />} />
              <Route path="dashboard/admin" element={<ProtectedRoute permission="dashboard:admin"><AdminDashboard /></ProtectedRoute>} />
              <Route path="dashboard/lab" element={<ProtectedRoute permission="dashboard:lab"><LabDashboard /></ProtectedRoute>} />

              <Route path="inventory/equipment" element={<EquipmentListPage />} />
              <Route path="inventory/assets" element={<AssetsQrPage />} />
              <Route path="inventory/qr/:token" element={<QrAssetDetailPage />} />
              <Route path="inventory/consumables" element={<ConsumablesPage />} />
              <Route path="inventory/movements" element={<StockMovementsPage />} />

              <Route path="requests" element={<ProtectedRoute permission="requests:create"><RequestsListPage /></ProtectedRoute>} />
              <Route path="requests/queue" element={<MyOrAdminRequestsRoute />} />
              <Route path="requests/:id" element={<RequestDetailPage />} />

              <Route path="maintenance/incidents" element={<IncidentsPage />} />
              <Route path="maintenance/missing" element={<IncidentsPage missingOnly />} />
              <Route path="maintenance/repairs" element={<RepairsPage />} />
              <Route path="maintenance/warranties" element={<WarrantiesPage />} />

              <Route path="procurement/vendors" element={<ProtectedRoute permission="labs:view_all"><VendorsPage /></ProtectedRoute>} />
              <Route path="procurement/orders" element={<PurchaseOrdersPage />} />
              <Route path="procurement/grn" element={<GoodsReceiptsPage />} />

              <Route path="finance/budgets" element={<ProtectedRoute permission="reports:all"><BudgetsPage /></ProtectedRoute>} />
              <Route path="finance/invoices" element={<ProtectedRoute permission="reports:all"><InvoicesPage /></ProtectedRoute>} />

              <Route path="admin/laboratories" element={<ProtectedRoute permission="labs:view_all"><LaboratoriesPage /></ProtectedRoute>} />
              <Route path="admin/users" element={<ProtectedRoute permission="labs:view_all"><UsersPage /></ProtectedRoute>} />
              <Route path="admin/settings" element={<ProtectedRoute permission="labs:view_all"><SettingsPage /></ProtectedRoute>} />
              <Route path="admin/audit" element={<ProtectedRoute permission="labs:view_all"><AuditLogsPage /></ProtectedRoute>} />

              <Route path="reports" element={<ReportsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="help" element={<HelpPage />} />
              <Route path="access-denied" element={<AccessDeniedPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <Toaster richColors position="top-right" />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
