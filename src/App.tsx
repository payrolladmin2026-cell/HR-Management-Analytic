import React, { useEffect, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataDraftProvider } from './context/DataDraftContext';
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

  return (
    <Layout activePage={page} onNavigate={(p) => setPage(p)}>
      {page === 'dashboard' && (
        <DashboardPage
          onNavigate={setPage}
          onSelectWilayah={(kode) => setFocusedWilayah(kode)}
        />
      )}
      {['perumahan', 'inventaris', 'kelayakan', 'penghuni'].includes(page) && (
        <UnitWilayahHousingPage
          initialWilayah={focusedWilayah}
          onOpenQrPublic={(qrId) => setPublicQr(qrId)}
        />
      )}
      {page === 'monitoring' && <MonitoringPage />}
      {page === 'peta' && <BuilderMapPage />}
      {page === 'excel' && <ImportExportPage />}
      {page === 'pengaturan' && <PengaturanPage />}
    </Layout>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <DataDraftProvider>
            <MainShell />
          </DataDraftProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
