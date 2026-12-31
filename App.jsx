import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout, { getAllowedTabs } from './components/common/Layout';
import LoginPage from './modules/auth/LoginPage';
import PedidosPage from './modules/pedidos/PedidosPage';
import ProducaoPage from './modules/producao/ProducaoPage';
import CardapioPage from './modules/cardapio/CardapioPage';
import EntregadorPage from './modules/entregador/EntregadorPage';
import AdmPage from './modules/adm/AdmPage';
import PagamentosPage from './modules/pagamentos/PagamentosPage';
import api from './services/api';
import wsClient from './services/ws';

function AuthenticatedApp() {
  const { user, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [storeConfig, setStoreConfig] = useState(null);

  const loadStoreConfig = useCallback(async () => {
    try {
      const cfg = await api.get('/adm/config');
      if (cfg) {
        setStoreConfig(cfg);
      }
    } catch {
      // Silencioso caso endpoint não esteja público ou disponível no momento
    }
  }, []);

  useEffect(() => {
    loadStoreConfig();
  }, [loadStoreConfig]);

  useEffect(() => {
    if (!isAuthenticated) {
      wsClient.disconnect();
      setWsConnected(false);
      return;
    }

    loadStoreConfig();
    const unsubscribeStatus = wsClient.onStatusChange(setWsConnected);
    const unsubscribeConfig = wsClient.on('config_atualizada', (cfg) => {
      if (cfg) {
        setStoreConfig((prev) => ({ ...(prev || {}), ...cfg }));
      } else {
        loadStoreConfig();
      }
    });
    wsClient.connect();

    return () => {
      unsubscribeStatus();
      unsubscribeConfig();
      wsClient.disconnect();
    };
  }, [isAuthenticated, loadStoreConfig]);

  useEffect(() => {
    if (!isAuthenticated) {
      setActiveTab('');
      return;
    }

    const allowed = getAllowedTabs(user?.role || user?.perfil);
    if (allowed.length > 0 && !allowed.some((t) => t.id === activeTab)) {
      setActiveTab(allowed[0].id);
    }
  }, [isAuthenticated, user?.role, user?.perfil, activeTab]);

  if (!isAuthenticated) {
    return <LoginPage storeConfig={storeConfig} />;
  }

  const renderTabContent = () => {
    switch (activeTab) {
      case 'pedidos':
        return <PedidosPage />;
      case 'cozinha':
        return <ProducaoPage />;
      case 'cardapio':
        return <CardapioPage />;
      case 'entregas':
        return <EntregadorPage />;
      case 'pagamentos':
        return <PagamentosPage />;
      case 'adm':
        return <AdmPage onConfigUpdated={setStoreConfig} />;
      default:
        return <PedidosPage />;
    }
  };

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      wsConnected={wsConnected}
      storeConfig={storeConfig}
    >
      {renderTabContent()}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}
