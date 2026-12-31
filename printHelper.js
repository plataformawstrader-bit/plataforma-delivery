function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBRL(value) {
  return (Number(value) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatDateTime(iso) {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toLocaleString('pt-BR');
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function openPrintWindow(title, bodyHtml) {
  const win = window.open('', '_blank', 'width=420,height=640');
  if (!win) {
    window.alert('Não foi possível abrir a janela de impressão. Verifique o bloqueador de pop-ups.');
    return;
  }

  win.document.open();
  win.document.write(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Courier New', Courier, monospace;
      color: #000;
      margin: 0;
      padding: 12px;
      width: 300px;
      font-size: 13px;
      line-height: 1.4;
    }
    h1, h2, h3, p { margin: 0 0 6px; }
    .center { text-align: center; }
    .divider { border-top: 1px dashed #000; margin: 8px 0; }
    .item-row { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
    .obs-box {
      border: 1px solid #000;
      padding: 6px;
      margin-top: 8px;
      font-weight: bold;
    }
    .badge {
      display: inline-block;
      border: 1px solid #000;
      padding: 2px 6px;
      font-weight: bold;
      margin: 4px 0;
    }
    @media print {
      body { width: auto; padding: 0; }
    }
  </style>
</head>
<body>
  ${bodyHtml}
  <script>
    window.onload = function() {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`);
  win.document.close();
}

/**
 * Imprime a comanda de produção para a cozinha.
 */
export function printKitchenTicket(order) {
  if (!order) return;
  const items = Array.isArray(order.items) ? order.items : [];
  const itemsHtml = items
    .map((item) => {
      const name = item.product_name || item.name || `Produto #${item.product_id}`;
      const qty = item.quantity || 1;
      return `<div class="item-row"><span><strong>${escapeHtml(qty)}x</strong> ${escapeHtml(name)}</span></div>`;
    })
    .join('');

  const deliveryTypeLabel =
    order.is_delivery || order.delivery_type === 'entrega' ? 'ENTREGA' : 'BALCÃO';

  const html = `
    <div class="center">
      <h2>COMANDA COZINHA</h2>
      <h3>Pedido #${escapeHtml(order.id)}</h3>
    </div>
    <div class="divider"></div>
    <p><strong>Data/Hora:</strong> ${escapeHtml(formatDateTime(order.created_at))}</p>
    <p><strong>Origem:</strong> ${escapeHtml((order.origin || 'balcao').toUpperCase())} (${deliveryTypeLabel})</p>
    <p><strong>Cliente:</strong> ${escapeHtml(order.customer_name || 'Cliente')}</p>
    <div class="divider"></div>
    <p><strong>ITENS DO PEDIDO:</strong></p>
    ${itemsHtml || '<p>Sem itens listados</p>'}
    ${
      order.notes
        ? `<div class="obs-box">OBS: ${escapeHtml(order.notes)}</div>`
        : ''
    }
    <div class="divider"></div>
  `;

  openPrintWindow(`Comanda Cozinha #${order.id}`, html);
}

/**
 * Imprime a etiqueta de identificação para entrega.
 */
export function printDeliveryLabel(order, storeName = 'Plataforma de Delivery') {
  if (!order) return;
  const items = Array.isArray(order.items) ? order.items : [];
  const itemsHtml = items
    .map((item) => {
      const name = item.product_name || item.name || `Produto #${item.product_id}`;
      const qty = item.quantity || 1;
      return `<div class="item-row"><span>${escapeHtml(qty)}x ${escapeHtml(name)}</span></div>`;
    })
    .join('');

  const payMethod = (order.payment_method || 'pix').toUpperCase();
  const isPaid = (order.payment_status || 'pendente').toLowerCase() === 'pago';
  const payBadge = isPaid ? 'PAGO' : 'COBRAR NA ENTREGA';
  const total = formatBRL(order.total_amount ?? order.total ?? 0);

  const html = `
    <div class="center">
      <h3>${escapeHtml(storeName)}</h3>
      <h2>ETIQUETA DE ENTREGA</h2>
      <h3>Pedido #${escapeHtml(order.id)}</h3>
    </div>
    <div class="divider"></div>
    <p><strong>Cliente:</strong> ${escapeHtml(order.customer_name || 'Cliente')}</p>
    ${
      order.customer_phone
        ? `<p><strong>Telefone:</strong> ${escapeHtml(order.customer_phone)}</p>`
        : ''
    }
    <p><strong>Endereço:</strong> ${escapeHtml(order.delivery_address || 'Retirada no Balcão')}</p>
    ${
      order.customer_cep
        ? `<p><strong>CEP:</strong> ${escapeHtml(order.customer_cep)}</p>`
        : ''
    }
    <div class="divider"></div>
    <p><strong>Pagamento:</strong> ${escapeHtml(payMethod)}</p>
    <div class="badge">${escapeHtml(payBadge)}</div>
    <p style="font-size: 15px; margin-top: 4px;"><strong>TOTAL: ${escapeHtml(total)}</strong></p>
    <div class="divider"></div>
    <p><strong>Resumo dos Itens:</strong></p>
    ${itemsHtml || '<p>Sem itens</p>'}
    <div class="divider"></div>
  `;

  openPrintWindow(`Etiqueta Entrega #${order.id}`, html);
}
