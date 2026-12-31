import { useCallback, useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, CreditCard, QrCode, RefreshCw, X } from 'lucide-react';
import api from '../../services/api';

function formatBRL(value) {
  return (Number(value) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function normalizeList(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.pedidos)) return res.pedidos;
  if (Array.isArray(res?.orders)) return res.orders;
  if (Array.isArray(res?.items)) return res.items;
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

export default function PagamentosPage() {
  const [summary, setSummary] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Modal Pix
  const [pixModalData, setPixModalData] = useState(null);
  const [pixLoading, setPixLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/pagamentos/resumo');
      setSummary(res);
      setOrders(normalizeList(res));
    } catch (err) {
      setError(err.message || 'Erro ao carregar resumo de pagamentos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleOpenPix = async (orderId) => {
    setPixLoading(true);
    setCopied(false);
    setError('');
    try {
      const res = await api.get(`/pagamentos/pix/${orderId}`);
      setPixModalData({ orderId, ...res });
    } catch (err) {
      setError(err.message || 'Erro ao gerar dados PIX do pedido.');
    } finally {
      setPixLoading(false);
    }
  };

  const handleConfirmPayment = async (orderId) => {
    setBusyId(orderId);
    setError('');
    try {
      await api.post(`/pagamentos/confirmar/${orderId}`);
      await loadPayments();
    } catch (err) {
      setError(err.message || 'Erro ao confirmar pagamento.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyPix = async (code) => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Não foi possível copiar automaticamente.');
    }
  };

  const totalPago =
    summary?.total_pago ??
    summary?.pago ??
    orders
      .filter((o) => (o.payment_status || '').toLowerCase() === 'pago')
      .reduce((acc, o) => acc + Number(o.total_amount ?? o.total ?? 0), 0);

  const totalPendente =
    summary?.total_pendente ??
    summary?.pendente ??
    orders
      .filter((o) => (o.payment_status || 'pendente').toLowerCase() !== 'pago')
      .reduce((acc, o) => acc + Number(o.total_amount ?? o.total ?? 0), 0);

  const pixCode = pixModalData?.pix_copia_e_cola || pixModalData?.brcode || pixModalData?.payload || '';
  const pixQr = pixModalData?.pix_qr_image || pixModalData?.qr_image || '';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Pagamentos & Conciliação</h1>
          <p className="page-subtitle">
            Acompanhamento de pedidos pagos vs pendentes e geração de PIX
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={loadPayments}
          disabled={loading}
        >
          <RefreshCw size={15} />
          Atualizar
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="kpi-grid">
        <div className="card kpi-card">
          <span className="kpi-label">Total Pago</span>
          <span className="kpi-value" style={{ color: 'var(--success)' }}>
            {formatBRL(totalPago)}
          </span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Total Pendente</span>
          <span className="kpi-value accent">{formatBRL(totalPendente)}</span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Pedidos Listados</span>
          <span className="kpi-value">{orders.length}</span>
        </div>
      </div>

      <div className="card">
        <h2 style={{ margin: '0 0 1rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CreditCard size={18} color="var(--accent)" />
          Pedidos
        </h2>

        {loading && orders.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>Carregando pagamentos...</p>
        ) : orders.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>Nenhum pedido encontrado.</p>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Forma</th>
                  <th>Valor</th>
                  <th>Status Pagamento</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const isPaid = (order.payment_status || 'pendente').toLowerCase() === 'pago';
                  const isBusy = busyId === order.id;

                  return (
                    <tr key={order.id}>
                      <td>
                        <strong>#{order.id}</strong>
                      </td>
                      <td>{order.customer_name || 'Cliente'}</td>
                      <td style={{ textTransform: 'uppercase' }}>
                        {order.payment_method || 'pix'}
                      </td>
                      <td style={{ fontWeight: 700 }}>
                        {formatBRL(order.total_amount ?? order.total ?? 0)}
                      </td>
                      <td>
                        <span className={`badge-payment ${isPaid ? 'pago' : 'pendente'}`}>
                          {isPaid ? 'Pago' : 'Pendente'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={pixLoading}
                            onClick={() => handleOpenPix(order.id)}
                          >
                            <QrCode size={14} />
                            Ver Pix / QR Code
                          </button>
                          {!isPaid && (
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              disabled={isBusy}
                              onClick={() => handleConfirmPayment(order.id)}
                            >
                              <CheckCircle2 size={14} />
                              {isBusy ? 'Confirmando...' : 'Confirmar Pagamento'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pixModalData && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: '440px' }}>
            <header className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <QrCode size={18} color="var(--accent)" />
                <strong>PIX — Pedido #{pixModalData.orderId}</strong>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPixModalData(null)}
              >
                <X size={18} />
              </button>
            </header>

            <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {pixModalData.amount != null && (
                <div style={{ textAlign: 'center', fontSize: '1.25rem', fontWeight: 700, color: 'var(--accent)' }}>
                  {formatBRL(pixModalData.amount)}
                </div>
              )}

              {pixQr && (
                <div style={{ textAlign: 'center' }}>
                  <img
                    src={pixQr}
                    alt="QR Code PIX"
                    style={{
                      maxWidth: '220px',
                      maxHeight: '220px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                    }}
                  />
                </div>
              )}

              <div>
                <label className="form-label" style={{ display: 'block', marginBottom: '0.35rem' }}>
                  Pix Copia e Cola
                </label>
                <div className="pix-code-box">
                  {pixCode || 'Código PIX não configurado na loja.'}
                </div>
              </div>

              {pixCode && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleCopyPix(pixCode)}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? 'Código Copiado!' : 'Copiar Código PIX'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
