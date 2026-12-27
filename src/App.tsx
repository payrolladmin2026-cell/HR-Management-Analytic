import React, { useEffect, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataDraftProvider } from './context/DataDraftContext';
import { getUserStorageScope } from './services/storage';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { PublicQrReportPage } from './pages/PublicQrReportPage';
import { DashboardPage } from './pages/DashboardPage';
import { UnitWilayahHousingPage } from './pages/UnitWilayahHousingPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { BuilderMapPage } from './pages/BuilderMapPage';
import { ImportExportPage } from './pages/ImportExportPage';
import { PengaturanPage } from './pages/PengaturanPage';
import { PageKey } from './types/housing';

const MainShell: React.FC = () => {
  const { user } = useAuth();
  const [page, setPage] = useState<PageKey>('dashboard');
  const [focusedWilayah, setFocusedWilayah] = useState<string | null>(null);
  const [publicQr, setPublicQr] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('qr');
  });

  useEffect(() => {
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      setPublicQr(params.get('qr'));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  if (publicQr) {
    return (
      <PublicQrReportPage
        qrCode={publicQr}
        onExit={() => {
          setPublicQr(null);
          window.history.replaceState({}, '', window.location.pathname);
        }}
      />
    );
  }

  if (!user) return <LoginPage />;
  const safePage: PageKey = page === 'excel' && user.role !== 'Admin' ? 'dashboard' : page;

  return (
    <Layout activePage={safePage} onNavigate={(p) => setPage(p === 'excel' && user.role !== 'Admin' ? 'dashboard' : p)}>
      {safePage === 'dashboard' && (
        <DashboardPage
          onNavigate={(p) => setPage(p === 'excel' && user.role !== 'Admin' ? 'dashboard' : p)}
          onSelectWilayah={(kode) => setFocusedWilayah(kode)}
        />
      )}
      {['perumahan', 'inventaris', 'kelayakan', 'penghuni'].includes(safePage) && (
        <UnitWilayahHousingPage
          initialWilayah={focusedWilayah}
          onOpenQrPublic={(qrId) => setPublicQr(qrId)}
        />
      )}
      {safePage === 'monitoring' && <MonitoringPage />}
      {safePage === 'peta' && <BuilderMapPage />}
      {safePage === 'excel' && <ImportExportPage />}
      {safePage === 'pengaturan' && <PengaturanPage />}
    </Layout>
  );
};

const UserScopedDataDraftProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const storageScope = getUserStorageScope(user);

  return (
    <DataDraftProvider key={storageScope}>
      {children}
    </DataDraftProvider>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <UserScopedDataDraftProvider>
            <MainShell />
          </UserScopedDataDraftProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
