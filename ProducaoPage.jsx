import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Flame, Play, RefreshCw } from 'lucide-react';
import api from '../../services/api';
import wsClient from '../../services/ws';

function normalizeList(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.items)) return res.items;
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

function formatTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export default function ProducaoPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [advancingId, setAdvancingId] = useState(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let res;
      try {
        res = await api.get('/producao/');
      } catch (err) {
        if (err.status === 404) {
          res = await api.get('/pedidos/');
        } else {
          throw err;
        }
      }
      setOrders(normalizeList(res));
    } catch (err) {
      setError(err.message || 'Erro ao carregar fila da cozinha.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    const handleOrderEvent = (incoming) => {
      if (!incoming || !incoming.id) {
        loadQueue();
        return;
      }
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === incoming.id);
        if (exists) {
          return prev.map((o) => (o.id === incoming.id ? { ...o, ...incoming } : o));
        }
        return [incoming, ...prev];
      });
    };

    const unsubCreated = wsClient.on('pedido_criado', handleOrderEvent);
    const unsubUpdated = wsClient.on('pedido_atualizado', handleOrderEvent);
    const unsubReady = wsClient.on('pedido_pronto', handleOrderEvent);

    return () => {
      unsubCreated();
      unsubUpdated();
      unsubReady();
    };
  }, [loadQueue]);

  const handleAdvance = async (orderId) => {
    setAdvancingId(orderId);
    setError('');
    try {
      const updated = await api.patch(`/producao/${orderId}/avancar`);
      if (updated?.id) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o))
        );
      } else {
        await loadQueue();
      }
    } catch (err) {
      setError(err.message || 'Erro ao avançar pedido na produção.');
    } finally {
      setAdvancingId(null);
    }
  };

  const columns = useMemo(() => {
    return {
      aguardando: orders.filter((o) => o.status === '02_confirmado'),
      preparo: orders.filter((o) => o.status === '03_preparo'),
      pronto: orders.filter((o) => o.status === '04_pronto'),
    };
  }, [orders]);

  const renderCard = (order, stage) => {
    const isAdvancing = advancingId === order.id;

    return (
      <article
        key={order.id}
        className={`kanban-card ${stage === 'pronto' ? 'kanban-card-ready' : ''}`}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <strong style={{ fontSize: '1.1rem' }}>Pedido #{order.id}</strong>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
            <Clock size={13} />
            {formatTime(order.created_at) || '--:--'}
          </span>
        </div>

        <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          <strong>{order.customer_name || 'Cliente'}</strong>
          {order.delivery_type
            ? ` · ${order.delivery_type === 'entrega' ? 'Entrega' : 'Balcão'}`
            : ''}
        </div>

        {Array.isArray(order.items) && order.items.length > 0 && (
          <ul className="order-items-list">
            {order.items.map((item, idx) => (
              <li key={item.id || idx} className="order-item-row">
                <span>
                  <strong>{item.quantity}x</strong>{' '}
                  {item.product_name || item.name || `Produto #${item.product_id}`}
                </span>
              </li>
            ))}
          </ul>
        )}

        {order.notes && <div className="order-notes">Obs: {order.notes}</div>}

        {stage === 'aguardando' && (
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={isAdvancing}
            onClick={() => handleAdvance(order.id)}
          >
            <Play size={16} />
            {isAdvancing ? 'Iniciando...' : 'Iniciar Preparo'}
          </button>
        )}

        {stage === 'preparo' && (
          <button
            type="button"
            className="btn btn-success"
            style={{ width: '100%' }}
            disabled={isAdvancing}
            onClick={() => handleAdvance(order.id)}
          >
            <CheckCircle2 size={16} />
            {isAdvancing ? 'Finalizando...' : 'PEDIDO PRONTO'}
          </button>
        )}

        {stage === 'pronto' && (
          <div
            className="badge-status badge-status-05"
            style={{ justifyContent: 'center', width: '100%', padding: '0.45rem 0.75rem' }}
          >
            <CheckCircle2 size={15} />
            Aguardando retirada/entrega
          </div>
        )}
      </article>
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Cozinha — Produção (KDS)</h1>
          <p className="page-subtitle">
            Acompanhamento em 3 colunas com atualização automática em tempo real
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={loadQueue}
          disabled={loading}
        >
          <RefreshCw size={15} />
          Atualizar
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading && orders.length === 0 ? (
        <div className="card">Carregando fila da cozinha...</div>
      ) : (
        <div className="kanban-board">
          {/* Coluna 1: Aguardando (02_confirmado) */}
          <section className="kanban-column">
            <header className="kanban-column-header">
              <h2 className="kanban-column-title">
                <Clock size={17} color="var(--accent)" />
                Aguardando
              </h2>
              <span className="kanban-count">{columns.aguardando.length}</span>
            </header>
            {columns.aguardando.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', textAlign: 'center' }}>
                Nenhum pedido aguardando preparo.
              </p>
            ) : (
              columns.aguardando.map((order) => renderCard(order, 'aguardando'))
            )}
          </section>

          {/* Coluna 2: Em Preparo (03_preparo) */}
          <section className="kanban-column">
            <header className="kanban-column-header">
              <h2 className="kanban-column-title">
                <Flame size={17} color="var(--amber)" />
                Em Preparo
              </h2>
              <span className="kanban-count">{columns.preparo.length}</span>
            </header>
            {columns.preparo.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', textAlign: 'center' }}>
                Nenhum pedido em preparo no momento.
              </p>
            ) : (
              columns.preparo.map((order) => renderCard(order, 'preparo'))
            )}
          </section>

          {/* Coluna 3: Pronto (04_pronto) */}
          <section className="kanban-column kanban-column-ready">
            <header className="kanban-column-header">
              <h2 className="kanban-column-title" style={{ color: 'var(--success)' }}>
                <CheckCircle2 size={17} />
                Pronto
              </h2>
              <span className="kanban-count">{columns.pronto.length}</span>
            </header>
            {columns.pronto.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', textAlign: 'center' }}>
                Nenhum pedido pronto aguardando saída.
              </p>
            ) : (
              columns.pronto.map((order) => renderCard(order, 'pronto'))
            )}
          </section>
        </div>
      )}
    </div>
  );
}
