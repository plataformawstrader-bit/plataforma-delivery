import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageSquare,
  Navigation,
  RefreshCw,
  Truck,
  Wallet,
} from 'lucide-react';
import api from '../../services/api';
import wsClient from '../../services/ws';
import OrderChatModal from '../../components/common/OrderChatModal';

const MODE_LABELS = {
  pagamento_unico: 'Pagamento Único',
  por_km: 'Modo KM',
  taxa_unica: 'Taxa Única',
};

const DELIVERY_STATUS_META = {
  atribuida: { label: 'Atribuída', badge: 'badge-status-01' },
  aceita_em_rota: { label: 'Em Rota', badge: 'badge-status-03' },
  chegou_cliente: { label: 'No Cliente', badge: 'badge-status-04' },
  finalizada: { label: 'Finalizada', badge: 'badge-status-05' },
  concluida: { label: 'Finalizada', badge: 'badge-status-05' },
  ocorrencia: { label: 'Ocorrência', badge: 'badge-status-02' },
};

function formatBRL(value) {
  return (Number(value) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function normalizeList(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.items)) return res.items;
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

function formatPaymentLabel(method) {
  const m = (method || '').toLowerCase();
  if (m === 'pix') return 'Pix';
  if (m === 'cartao') return 'Cartão — levar máquina';
  if (m === 'dinheiro') return 'Dinheiro';
  return method || 'Não informado';
}

export default function EntregadorPage() {
  const [shift, setShift] = useState(null);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [confirmingShift, setConfirmingShift] = useState(false);

  // Registro de ocorrência inline
  const [occurrenceOrderId, setOccurrenceOrderId] = useState(null);
  const [occurrenceText, setOccurrenceText] = useState('');

  // Chat do pedido
  const [chatOrderId, setChatOrderId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [shiftRes, deliveriesRes] = await Promise.allSettled([
        api.get('/entregador/expediente'),
        api.get('/entregador/entregas'),
      ]);

      if (shiftRes.status === 'fulfilled') {
        setShift(shiftRes.value);
      }
      if (deliveriesRes.status === 'fulfilled') {
        setDeliveries(normalizeList(deliveriesRes.value));
      } else if (deliveriesRes.reason?.status === 404) {
        const fallback = await api.get('/entregador/fila');
        setDeliveries(normalizeList(fallback));
      } else if (deliveriesRes.status === 'rejected') {
        throw deliveriesRes.reason;
      }
    } catch (err) {
      setError(err.message || 'Erro ao carregar dados do entregador.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const unsubDelivery = wsClient.on('entrega_atualizada', (incoming) => {
      if (!incoming?.id) {
        loadData();
        return;
      }
      setDeliveries((prev) => {
        const exists = prev.some((d) => d.id === incoming.id);
        if (exists) {
          return prev.map((d) => (d.id === incoming.id ? { ...d, ...incoming } : d));
        }
        return [...prev, incoming];
      });
    });

    const unsubShift = wsClient.on('expediente_atualizado', (incoming) => {
      if (incoming) {
        setShift((prev) => ({ ...(prev || {}), ...incoming }));
      } else {
        loadData();
      }
    });

    const unsubMsg = wsClient.on('mensagem_pedido', () => {
      // Atualizações do modal de chat são tratadas no próprio OrderChatModal
    });

    return () => {
      unsubDelivery();
      unsubShift();
      unsubMsg();
    };
  }, [loadData]);

  const sortedDeliveries = useMemo(() => {
    return [...deliveries].sort(
      (a, b) => (a.sequence_order ?? 999) - (b.sequence_order ?? 999)
    );
  }, [deliveries]);

  const activeDeliveryId = useMemo(() => {
    const pending = sortedDeliveries.find(
      (d) => !['entregue', 'finalizada', 'concluida', 'cancelada'].includes(d.status)
    );
    return pending?.id ?? null;
  }, [sortedDeliveries]);

  const handleConfirmShift = async () => {
    if (!shift?.id) return;
    setConfirmingShift(true);
    setError('');
    try {
      const updated = await api.post(`/entregador/expediente/${shift.id}/confirmar`);
      setShift((prev) => ({ ...(prev || {}), ...updated, entregador_confirmado: true }));
    } catch (err) {
      setError(err.message || 'Erro ao confirmar recebimento do expediente.');
    } finally {
      setConfirmingShift(false);
    }
  };

  const handleDeliveryAction = async (deliveryId, endpoint, body = undefined) => {
    setBusyId(deliveryId);
    setError('');
    try {
      const updated = await api.post(`/entregador/entregas/${deliveryId}/${endpoint}`, body);
      if (updated?.id) {
        setDeliveries((prev) =>
          prev.map((d) => (d.id === deliveryId ? { ...d, ...updated } : d))
        );
      } else {
        await loadData();
      }
      if (endpoint === 'ocorrencia') {
        setOccurrenceOrderId(null);
        setOccurrenceText('');
      }
    } catch (err) {
      setError(err.message || 'Erro ao atualizar entrega.');
    } finally {
      setBusyId(null);
    }
  };

  const shiftMode = shift?.payout_mode || shift?.mode || shift?.modo_repasse || 'pagamento_unico';
  const showPerDeliveryPayout = shiftMode === 'por_km' || shiftMode === 'taxa_unica';
  const showShiftTotal = showPerDeliveryPayout || Number(shift?.rate_value || 0) > 0 || Number(shift?.total_earned || 0) > 0;
  const storeConfirmed = Boolean(
    shift?.balcao_confirmado || shift?.adm_confirmado || shift?.confirmed_by_store
  );
  const driverConfirmed = Boolean(
    shift?.entregador_confirmado || shift?.confirmed_by_driver
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Entregas — Rota do Entregador</h1>
          <p className="page-subtitle">
            Acompanhe seu expediente, sequência de entregas e repasses em tempo real
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={loadData}
          disabled={loading}
        >
          <RefreshCw size={15} />
          Atualizar
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="entregador-grid">
        {/* Resumo do Expediente */}
        <section className="card">
          <h2 style={{ margin: '0 0 1rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Wallet size={18} color="var(--accent)" />
            Resumo do Expediente
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Modo de Repasse</span>
              <strong>{MODE_LABELS[shiftMode] || shiftMode}</strong>
            </div>

            {showShiftTotal && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Acumulado no Turno
                </span>
                <strong style={{ fontSize: '1.35rem', color: 'var(--accent)' }}>
                  {formatBRL(shift?.total_earned ?? shift?.total_amount ?? shift?.valor_acumulado ?? 0)}
                </strong>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)', fontSize: '0.84rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Balcão / ADM:</span>
                <span className={`badge-status ${storeConfirmed ? 'badge-status-05' : 'badge-status-03'}`}>
                  {storeConfirmed ? 'Confirmado' : 'Aguardando confirmação'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Entregador:</span>
                <span className={`badge-status ${driverConfirmed ? 'badge-status-05' : 'badge-status-01'}`}>
                  {driverConfirmed ? 'Recebimento Confirmado' : 'Pendente'}
                </span>
              </div>
            </div>

            {shift?.id && !driverConfirmed && (
              <button
                type="button"
                className="btn btn-success"
                style={{ width: '100%', marginTop: '0.35rem' }}
                disabled={confirmingShift}
                onClick={handleConfirmShift}
              >
                <CheckCircle2 size={16} />
                {confirmingShift ? 'Confirmando...' : 'Confirmar Recebimento do Expediente'}
              </button>
            )}
          </div>
        </section>

        {/* Fila de Entregas (Rota Sequencial) */}
        <section>
          <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Truck size={18} color="var(--accent)" />
            Fila de Entregas ({sortedDeliveries.length})
          </h2>

          {loading && deliveries.length === 0 ? (
            <div className="card">Carregando rota de entregas...</div>
          ) : sortedDeliveries.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              Nenhuma entrega atribuída no momento.
            </div>
          ) : (
            sortedDeliveries.map((delivery, index) => {
              const orderData = delivery.order || {};
              const isCurrent = delivery.id === activeDeliveryId;
              const isBusy = busyId === delivery.id;
              const orderId = delivery.order_id ?? delivery.pedido_id ?? delivery.id;
              const address = orderData.delivery_address || delivery.delivery_address || delivery.address || 'Endereço não informado';
              const customer = orderData.customer_name || delivery.customer_name || 'Cliente';
              const payMethod = (orderData.payment_method || delivery.payment_method || '').toLowerCase();
              const payStatus = (orderData.payment_status || delivery.payment_status || 'pendente').toLowerCase();
              const totalAmount = orderData.total_amount ?? delivery.total_amount;
              const needsCollect =
                (payMethod === 'dinheiro' || payMethod === 'cartao') && payStatus !== 'pago';
              const statusMeta = DELIVERY_STATUS_META[delivery.status] || {
                label: delivery.status || 'Atribuída',
                badge: 'badge-status-01',
              };
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                address
              )}`;

              return (
                <article
                  key={delivery.id}
                  className={`card order-card ${isCurrent ? 'delivery-card-active' : ''}`}
                >
                  <div className="order-card-header">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '9999px',
                            backgroundColor: isCurrent ? 'var(--accent)' : 'var(--bg-subtle)',
                            color: isCurrent ? '#fff' : 'var(--text-primary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                          }}
                        >
                          {delivery.sequence_order ?? index + 1}
                        </span>
                        <strong>Pedido #{orderId}</strong>
                        <span className={`badge-status ${statusMeta.badge}`}>
                          {statusMeta.label}
                        </span>
                        {isCurrent && (
                          <span className="badge-status badge-status-02">Entrega Atual</span>
                        )}
                      </div>

                      <div style={{ marginTop: '0.4rem', fontSize: '0.9rem' }}>
                        <strong>{customer}</strong>
                        {delivery.distance_km != null && (
                          <span style={{ color: 'var(--text-muted)' }}>
                            {' '}
                            · {Number(delivery.distance_km).toFixed(1)} km
                          </span>
                        )}
                      </div>

                      <div style={{ marginTop: '0.2rem', fontSize: '0.875rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <MapPin size={14} />
                        <span>{address}</span>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      {showPerDeliveryPayout && (
                        <div style={{ fontWeight: 700, color: 'var(--success)', fontSize: '1rem' }}>
                          +{formatBRL(delivery.payout_amount ?? delivery.repasse_valor ?? 0)}
                        </div>
                      )}
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {formatPaymentLabel(payMethod)}
                      </div>
                    </div>
                  </div>

                  {delivery.status === 'chegou_cliente' && (delivery.payment_alert || needsCollect) && (
                    <div className="payment-alert-box">
                      <AlertTriangle size={18} />
                      <span>
                        {delivery.payment_alert ||
                          `Atenção: Cobrar ${formatPaymentLabel(payMethod)} na entrega${totalAmount ? ` (${formatBRL(totalAmount)})` : ''}!`}
                      </span>
                    </div>
                  )}

                  {occurrenceOrderId === delivery.id && (
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        className="form-input"
                        style={{ flex: 1, minWidth: '200px' }}
                        placeholder="Descreva a ocorrência (ex: cliente ausente)..."
                        value={occurrenceText}
                        onChange={(e) => setOccurrenceText(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={isBusy || !occurrenceText.trim()}
                        onClick={() =>
                          handleDeliveryAction(delivery.id, 'ocorrencia', {
                            reason: occurrenceText.trim(),
                            notes: occurrenceText.trim(),
                          })
                        }
                      >
                        Enviar Ocorrência
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setOccurrenceOrderId(null);
                          setOccurrenceText('');
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                        style={{ textDecoration: 'none' }}
                      >
                        <ExternalLink size={14} />
                        Abrir no Mapa
                      </a>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setChatOrderId(orderId)}
                      >
                        <MessageSquare size={14} />
                        Chat do Pedido
                      </button>
                    </div>

                    {isCurrent && (
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {delivery.status === 'atribuida' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={isBusy}
                            onClick={() => handleDeliveryAction(delivery.id, 'aceitar')}
                          >
                            <Navigation size={14} />
                            Aceitar e Iniciar Entrega
                          </button>
                        )}

                        {delivery.status === 'aceita_em_rota' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={isBusy}
                              onClick={() => setOccurrenceOrderId(delivery.id)}
                            >
                              <AlertTriangle size={14} />
                              Registrar Ocorrência
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={isBusy}
                              onClick={() => handleDeliveryAction(delivery.id, 'cheguei')}
                            >
                              <MapPin size={14} />
                              Cheguei no Cliente
                            </button>
                          </>
                        )}

                        {delivery.status === 'chegou_cliente' && (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            disabled={isBusy}
                            onClick={() => handleDeliveryAction(delivery.id, 'finalizar')}
                          >
                            <CheckCircle2 size={14} />
                            Confirmar Entrega Concluída
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      </div>

      {chatOrderId && (
        <OrderChatModal orderId={chatOrderId} onClose={() => setChatOrderId(null)} />
      )}
    </div>
  );
}
