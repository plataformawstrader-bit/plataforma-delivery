import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CreditCard,
  MessageSquare,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react';
import api from '../../services/api';
import wsClient from '../../services/ws';
import OrderChatModal from '../../components/common/OrderChatModal';

const STATUS_META = {
  '01_novo': { label: '01 · Novo', badgeClass: 'badge-status-01' },
  '02_confirmado': { label: '02 · Confirmado', badgeClass: 'badge-status-02' },
  '03_preparo': { label: '03 · Em Preparo', badgeClass: 'badge-status-03' },
  '04_pronto': { label: '04 · Pronto', badgeClass: 'badge-status-04' },
  '05_concluido': { label: '05 · Concluído', badgeClass: 'badge-status-05' },
};

const STATUS_FILTERS = [
  { id: 'todos', label: 'Todos' },
  { id: '01_novo', label: '01 · Novos' },
  { id: '02_confirmado', label: '02 · Confirmados' },
  { id: '03_preparo', label: '03 · Em Preparo' },
  { id: '04_pronto', label: '04 · Prontos' },
  { id: '05_concluido', label: '05 · Concluídos' },
];

const DISPATCH_ELIGIBLE_STATUSES = ['02_confirmado', '03_preparo', '04_pronto'];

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

function formatTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export default function PedidosPage() {
  const [orders, setOrders] = useState([]);
  const [menuProducts, setMenuProducts] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('todos');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBusyId, setActionBusyId] = useState(null);

  // Formulário Novo Pedido
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState('entrega');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [origin, setOrigin] = useState('balcao');
  const [paymentMethod, setPaymentMethod] = useState('pix');
  const [notes, setNotes] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [cartItems, setCartItems] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Despacho por pedido: { [orderId]: { driverId, distanceKm } }
  const [dispatchInputs, setDispatchInputs] = useState({});

  // Painel Controle de Entregas & Repasse
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [payoutMode, setPayoutMode] = useState('pagamento_unico');
  const [payoutValue, setPayoutValue] = useState('');
  const [driverShift, setDriverShift] = useState(null);
  const [driverQueue, setDriverQueue] = useState([]);
  const [savingShift, setSavingShift] = useState(false);
  const [reordering, setReordering] = useState(false);

  // Chat do Pedido
  const [chatOrderId, setChatOrderId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ordersRes, productsRes, driversRes] = await Promise.allSettled([
        api.get('/pedidos/'),
        api.get('/cardapio/produtos'),
        api.get('/entregador/entregadores'),
      ]);

      if (ordersRes.status === 'fulfilled') {
        setOrders(normalizeList(ordersRes.value));
      } else {
        throw ordersRes.reason;
      }

      if (productsRes.status === 'fulfilled') {
        const prods = normalizeList(productsRes.value).filter((p) => p.is_available !== false);
        setMenuProducts(prods);
        if (prods.length > 0 && !selectedProdId) {
          setSelectedProdId(String(prods[0].id));
        }
      }

      if (driversRes.status === 'fulfilled') {
        const list = normalizeList(driversRes.value);
        setDrivers(list);
        if (list.length > 0 && !selectedDriverId) {
          setSelectedDriverId(String(list[0].id));
        }
      }
    } catch (err) {
      setError(err.message || 'Erro ao carregar pedidos.');
    } finally {
      setLoading(false);
    }
  }, [selectedProdId, selectedDriverId]);

  const loadDriverControl = useCallback(async (driverId) => {
    if (!driverId) {
      setDriverShift(null);
      setDriverQueue([]);
      return;
    }

    const [shiftRes, queueRes] = await Promise.allSettled([
      api.get(`/entregador/expediente?driver_id=${encodeURIComponent(driverId)}`),
      api.get(`/entregador/fila?driver_id=${encodeURIComponent(driverId)}`),
    ]);

    if (shiftRes.status === 'fulfilled') {
      setDriverShift(shiftRes.value);
    }
    if (queueRes.status === 'fulfilled') {
      const list = normalizeList(queueRes.value).sort(
        (a, b) => (a.sequence_order ?? 999) - (b.sequence_order ?? 999)
      );
      setDriverQueue(list);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (selectedDriverId) {
      loadDriverControl(selectedDriverId);
    }
  }, [selectedDriverId, loadDriverControl]);

  useEffect(() => {
    const upsertOrder = (incoming) => {
      if (!incoming || !incoming.id) return;
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === incoming.id);
        if (exists) {
          return prev.map((o) => (o.id === incoming.id ? { ...o, ...incoming } : o));
        }
        return [incoming, ...prev];
      });
    };

    const unsubCreated = wsClient.on('pedido_criado', upsertOrder);
    const unsubUpdated = wsClient.on('pedido_atualizado', upsertOrder);
    const unsubReady = wsClient.on('pedido_pronto', upsertOrder);
    const unsubDelivery = wsClient.on('entrega_atualizada', () => {
      if (selectedDriverId) loadDriverControl(selectedDriverId);
    });
    const unsubShift = wsClient.on('expediente_atualizado', () => {
      if (selectedDriverId) loadDriverControl(selectedDriverId);
    });

    return () => {
      unsubCreated();
      unsubUpdated();
      unsubReady();
      unsubDelivery();
      unsubShift();
    };
  }, [selectedDriverId, loadDriverControl]);

  const handleAddItem = () => {
    const prod = menuProducts.find((p) => String(p.id) === String(selectedProdId));
    if (!prod) return;

    setCartItems((prev) => {
      const existing = prev.find((item) => item.product_id === prod.id);
      if (existing) {
        return prev.map((item) =>
          item.product_id === prod.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          product_id: prod.id,
          name: prod.name || prod.nome,
          unit_price: Number(prod.price ?? prod.preco ?? 0),
          quantity: 1,
        },
      ];
    });
  };

  const handleUpdateQty = (productId, delta) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.product_id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0),
    [cartItems]
  );

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setError('');

    if (!customerName.trim()) {
      setError('Informe o nome do cliente.');
      return;
    }
    if (cartItems.length === 0) {
      setError('Adicione pelo menos um item do cardápio ao pedido.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim() || undefined,
        delivery_type: deliveryType,
        is_delivery: deliveryType === 'entrega',
        delivery_address:
          deliveryType === 'entrega' && deliveryAddress.trim()
            ? deliveryAddress.trim()
            : undefined,
        origin,
        payment_method: paymentMethod,
        notes: notes.trim() || undefined,
        items: cartItems.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        })),
      };

      const created = await api.post('/pedidos/', payload);
      if (created?.id) {
        setOrders((prev) => {
          if (prev.some((o) => o.id === created.id)) return prev;
          return [created, ...prev];
        });
      } else {
        await loadData();
      }

      setCustomerName('');
      setCustomerPhone('');
      setDeliveryAddress('');
      setNotes('');
      setCartItems([]);
    } catch (err) {
      setError(err.message || 'Erro ao criar pedido.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (orderId, nextStatus) => {
    setActionBusyId(orderId);
    setError('');
    try {
      const updated = await api.patch(`/pedidos/${orderId}/status`, {
        status: nextStatus,
      });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, ...updated, status: updated?.status || nextStatus } : o
        )
      );
    } catch (err) {
      setError(err.message || 'Erro ao atualizar status do pedido.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleTogglePayment = async (order) => {
    const current = (order.payment_status || 'pendente').toLowerCase();
    const nextPaymentStatus = current === 'pago' ? 'pendente' : 'pago';
    setActionBusyId(order.id);
    setError('');
    try {
      const updated = await api.patch(`/pedidos/${order.id}/pagamento`, {
        payment_status: nextPaymentStatus,
      });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                ...updated,
                payment_status: updated?.payment_status || nextPaymentStatus,
              }
            : o
        )
      );
    } catch (err) {
      setError(err.message || 'Erro ao atualizar pagamento.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDispatchChange = (orderId, field, value) => {
    setDispatchInputs((prev) => ({
      ...prev,
      [orderId]: {
        driverId: prev[orderId]?.driverId ?? selectedDriverId ?? '',
        distanceKm: prev[orderId]?.distanceKm ?? '',
        [field]: value,
      },
    }));
  };

  const handleAssignDriver = async (orderId) => {
    const current = dispatchInputs[orderId] || {};
    const driverId = current.driverId || selectedDriverId;
    if (!driverId) {
      setError('Selecione um entregador para enviar o pedido.');
      return;
    }

    setActionBusyId(orderId);
    setError('');
    try {
      await api.post('/entregador/atribuir', {
        order_id: orderId,
        driver_id: Number(driverId),
        distance_km: current.distanceKm ? Number(current.distanceKm) : 2.5,
      });
      await Promise.all([loadData(), loadDriverControl(driverId)]);
    } catch (err) {
      setError(err.message || 'Erro ao atribuir pedido ao entregador.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfigureShift = async (e) => {
    e.preventDefault();
    if (!selectedDriverId) {
      setError('Selecione um entregador.');
      return;
    }
    setSavingShift(true);
    setError('');
    try {
      const res = await api.post('/entregador/expediente/configurar', {
        driver_id: Number(selectedDriverId),
        mode: payoutMode,
        rate_value: payoutValue ? Number(payoutValue) : 0,
      });
      setDriverShift(res);
      await loadDriverControl(selectedDriverId);
    } catch (err) {
      setError(err.message || 'Erro ao configurar expediente do entregador.');
    } finally {
      setSavingShift(false);
    }
  };

  const handleConfirmDriverShift = async () => {
    if (!driverShift?.id) return;
    setSavingShift(true);
    setError('');
    try {
      const res = await api.post(`/entregador/expediente/${driverShift.id}/confirmar`);
      setDriverShift((prev) => ({ ...(prev || {}), ...res, balcao_confirmado: true }));
    } catch (err) {
      setError(err.message || 'Erro ao confirmar fechamento do expediente.');
    } finally {
      setSavingShift(false);
    }
  };

  const handleMoveQueue = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= driverQueue.length) return;

    const reordered = [...driverQueue];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setDriverQueue(reordered);

    setReordering(true);
    setError('');
    try {
      await api.patch('/entregador/fila/reordenar', {
        driver_id: Number(selectedDriverId),
        ordered_assignment_ids: reordered.map((d) => d.id),
      });
    } catch (err) {
      setError(err.message || 'Erro ao reordenar fila do entregador.');
      loadDriverControl(selectedDriverId);
    } finally {
      setReordering(false);
    }
  };

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'todos') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Balcão — Central de Pedidos</h1>
          <p className="page-subtitle">
            Lançamento rápido, despacho de entregas e acompanhamento em tempo real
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

      <div className="pedidos-layout">
        {/* Coluna Esquerda: Novo Pedido */}
        <form className="card" onSubmit={handleCreateOrder}>
          <h2 style={{ margin: '0 0 1rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShoppingBag size={18} color="var(--accent)" />
            Novo Pedido
          </h2>

          <div className="form-group">
            <label className="form-label">Nome do Cliente *</label>
            <input
              type="text"
              className="form-input"
              placeholder="Ex: Maria Silva"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div className="form-group">
              <label className="form-label">Telefone</label>
              <input
                type="text"
                className="form-input"
                placeholder="(11) 99999-9999"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Tipo</label>
              <select
                className="form-input"
                value={deliveryType}
                onChange={(e) => setDeliveryType(e.target.value)}
              >
                <option value="entrega">Entrega</option>
                <option value="balcao">Balcão / Retirada</option>
              </select>
            </div>
          </div>

          {deliveryType === 'entrega' && (
            <div className="form-group">
              <label className="form-label">Endereço de Entrega</label>
              <input
                type="text"
                className="form-input"
                placeholder="Rua, número, bairro, complemento"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
              />
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div className="form-group">
              <label className="form-label">Origem</label>
              <select
                className="form-input"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
              >
                <option value="balcao">Balcão</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="cardapio">Cardápio Digital</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Pagamento</label>
              <select
                className="form-input"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="pix">PIX</option>
                <option value="cartao">Cartão</option>
                <option value="dinheiro">Dinheiro</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Adicionar Item do Cardápio</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <select
                className="form-input"
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
              >
                {menuProducts.length === 0 && (
                  <option value="">Nenhum produto disponível</option>
                )}
                {menuProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || p.nome} — {formatBRL(p.price ?? p.preco)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleAddItem}
                disabled={!selectedProdId}
                title="Adicionar item"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          {cartItems.length > 0 && (
            <div style={{ marginBottom: '1rem' }}>
              <ul className="order-items-list">
                {cartItems.map((item) => (
                  <li key={item.product_id} className="order-item-row" style={{ alignItems: 'center' }}>
                    <span>
                      <strong>{item.quantity}x</strong> {item.name}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>{formatBRL(item.unit_price * item.quantity)}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '0.2rem' }}
                        onClick={() => handleUpdateQty(item.product_id, -1)}
                      >
                        {item.quantity === 1 ? <Trash2 size={14} /> : <Minus size={14} />}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '0.2rem' }}
                        onClick={() => handleUpdateQty(item.product_id, 1)}
                      >
                        <Plus size={14} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 700,
                  marginTop: '0.5rem',
                  fontSize: '1rem',
                }}
              >
                <span>Total</span>
                <span style={{ color: 'var(--accent)' }}>{formatBRL(cartTotal)}</span>
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Observações</label>
            <input
              type="text"
              className="form-input"
              placeholder="Ex: Sem cebola, troco para 50..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Enviando pedido...' : `Criar Pedido (${formatBRL(cartTotal)})`}
          </button>
        </form>

        {/* Coluna Direita: Lista em Tempo Real */}
        <div>
          <div className="filter-pills">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`filter-pill ${statusFilter === f.id ? 'active' : ''}`}
                onClick={() => setStatusFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="card">Carregando pedidos...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              Nenhum pedido encontrado para este filtro.
            </div>
          ) : (
            filteredOrders.map((order) => {
              const statusInfo = STATUS_META[order.status] || {
                label: order.status || 'Status',
                badgeClass: 'badge-status-01',
              };
              const payStatus = (order.payment_status || 'pendente').toLowerCase();
              const isBusy = actionBusyId === order.id;
              const isDeliveryOrder =
                order.is_delivery === true || order.delivery_type === 'entrega';
              const canDispatch =
                isDeliveryOrder && DISPATCH_ELIGIBLE_STATUSES.includes(order.status);
              const dispatchState = dispatchInputs[order.id] || {
                driverId: selectedDriverId,
                distanceKm: '',
              };

              return (
                <article key={order.id} className="card order-card">
                  <div className="order-card-header">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '1.05rem' }}>Pedido #{order.id}</strong>
                        <span className={`badge-status ${statusInfo.badgeClass}`}>
                          {statusInfo.label}
                        </span>
                        <span className={`badge-payment ${payStatus}`}>
                          {payStatus === 'pago' ? 'Pago' : 'Pendente'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        <strong>{order.customer_name || 'Cliente'}</strong>
                        {order.customer_phone ? ` · ${order.customer_phone}` : ''}
                        {isDeliveryOrder ? ' · Entrega' : ' · Balcão'}
                        {order.origin ? ` · Origem: ${order.origin}` : ''}
                        {order.created_at ? ` · ${formatTime(order.created_at)}` : ''}
                      </div>
                      {order.delivery_address && (
                        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                          Endereço: {order.delivery_address}
                        </div>
                      )}
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--accent)' }}>
                        {formatBRL(order.total_amount ?? order.total)}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        {order.payment_method || 'pix'}
                      </div>
                    </div>
                  </div>

                  {Array.isArray(order.items) && order.items.length > 0 && (
                    <ul className="order-items-list">
                      {order.items.map((item, idx) => (
                        <li key={item.id || idx} className="order-item-row">
                          <span>
                            <strong>{item.quantity}x</strong>{' '}
                            {item.product_name || item.name || `Produto #${item.product_id}`}
                          </span>
                          <span>
                            {formatBRL(
                              (item.unit_price ?? item.price ?? 0) * (item.quantity || 1)
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {order.notes && <div className="order-notes">Obs: {order.notes}</div>}

                  {canDispatch && (
                    <div
                      style={{
                        display: 'flex',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        padding: '0.6rem 0.75rem',
                        backgroundColor: 'var(--bg-subtle)',
                        borderRadius: 'var(--radius-sm)',
                      }}
                    >
                      <Truck size={16} color="var(--accent)" />
                      <select
                        className="form-input"
                        style={{ flex: 1, minWidth: '150px', padding: '0.4rem 0.6rem' }}
                        value={dispatchState.driverId}
                        onChange={(e) =>
                          handleDispatchChange(order.id, 'driverId', e.target.value)
                        }
                      >
                        <option value="">Selecionar entregador...</option>
                        {drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.full_name || d.nome || d.name || d.username}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        className="form-input"
                        style={{ width: '95px', padding: '0.4rem 0.6rem' }}
                        placeholder="Dist (km)"
                        value={dispatchState.distanceKm}
                        onChange={(e) =>
                          handleDispatchChange(order.id, 'distanceKm', e.target.value)
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={isBusy}
                        onClick={() => handleAssignDriver(order.id)}
                      >
                        Enviar para Entregador
                      </button>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setChatOrderId(order.id)}
                    >
                      <MessageSquare size={15} />
                      Mensagens
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={isBusy}
                      onClick={() => handleTogglePayment(order)}
                    >
                      <CreditCard size={15} />
                      {payStatus === 'pago' ? 'Marcar Pendente' : 'Marcar Pago'}
                    </button>

                    {order.status === '01_novo' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(order.id, '02_confirmado')}
                      >
                        <CheckCircle2 size={15} />
                        Confirmar Pedido
                      </button>
                    )}

                    {order.status === '04_pronto' && (
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(order.id, '05_concluido')}
                      >
                        <CheckCircle2 size={15} />
                        Concluir Pedido
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Painel Fase 2: Controle de Entregas & Repasse */}
      <section className="dispatch-panel">
        <div className="page-header" style={{ marginBottom: '1rem' }}>
          <div>
            <h2 className="page-title" style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Truck size={20} color="var(--accent)" />
              Controle de Entregas & Repasse
            </h2>
            <p className="page-subtitle">
              Configure o modo de repasse, reordene a fila e confirme o fechamento do expediente
            </p>
          </div>

          <div style={{ minWidth: '220px' }}>
            <select
              className="form-input"
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
            >
              <option value="">Selecione um entregador...</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome || d.name || d.username}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="dispatch-grid">
          {/* Configuração do Expediente & Fechamento */}
          <form className="card" onSubmit={handleConfigureShift}>
            <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Wallet size={17} color="var(--accent)" />
              Configurar Repasse & Expediente
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <div className="form-group">
                <label className="form-label">Modo de Repasse</label>
                <select
                  className="form-input"
                  value={payoutMode}
                  onChange={(e) => setPayoutMode(e.target.value)}
                >
                  <option value="pagamento_unico">Pagamento Único (Diária)</option>
                  <option value="por_km">Modo KM (R$/km)</option>
                  <option value="taxa_unica">Taxa Única por Entrega</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Valor Base (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input"
                  placeholder="Ex: 80.00 ou 2.50"
                  value={payoutValue}
                  onChange={(e) => setPayoutValue(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={savingShift || !selectedDriverId}
              >
                {savingShift ? 'Salvando...' : 'Salvar Configuração'}
              </button>

              {driverShift?.id && !driverShift?.balcao_confirmado && (
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  disabled={savingShift}
                  onClick={handleConfirmDriverShift}
                >
                  <CheckCircle2 size={15} />
                  Confirmar Fechamento do Expediente
                </button>
              )}
            </div>

            {driverShift && (
              <div style={{ marginTop: '0.85rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-color)', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span>
                  Acumulado: <strong>{formatBRL(driverShift.total_amount ?? driverShift.valor_acumulado ?? 0)}</strong>
                </span>
                <span className={`badge-status ${driverShift.balcao_confirmado ? 'badge-status-05' : 'badge-status-03'}`}>
                  {driverShift.balcao_confirmado ? 'Fechamento Confirmado' : 'Expediente Aberto'}
                </span>
              </div>
            )}
          </form>

          {/* Fila do Entregador & Reordenação */}
          <div className="card">
            <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem' }}>
              Fila do Entregador ({driverQueue.length})
            </h3>

            {!selectedDriverId ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>
                Selecione um entregador para visualizar e reordenar a rota.
              </p>
            ) : driverQueue.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>
                Nenhuma entrega na fila deste entregador.
              </p>
            ) : (
              driverQueue.map((item, idx) => (
                <div key={item.id} className="queue-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      #{idx + 1} · Pedido #{item.order_id ?? item.pedido_id ?? item.id}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {item.order?.customer_name || item.customer_name || 'Cliente'} — {item.order?.delivery_address || item.delivery_address || 'Sem endereço'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={reordering || idx === 0}
                      onClick={() => handleMoveQueue(idx, -1)}
                      title="Subir na fila"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={reordering || idx === driverQueue.length - 1}
                      onClick={() => handleMoveQueue(idx, 1)}
                      title="Descer na fila"
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {chatOrderId && (
        <OrderChatModal orderId={chatOrderId} onClose={() => setChatOrderId(null)} />
      )}
    </div>
  );
}
