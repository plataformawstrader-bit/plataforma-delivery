/**
 * Cliente WebSocket com reconexão automática para eventos em tempo real.
 */
class WebSocketClient {
  constructor() {
    this.socket = null;
    this.listeners = new Map();
    this.anyListeners = new Set();
    this.statusListeners = new Set();
    this.reconnectDelay = 2000;
    this.maxReconnectDelay = 15000;
    this.reconnectTimer = null;
    this.shouldReconnect = false;
    this.connected = false;
  }

  _buildUrl() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = localStorage.getItem('delivery_token');
    const query = token ? `?token=${encodeURIComponent(token)}` : '';
    return `${protocol}//${window.location.host}/ws${query}`;
  }

  _notifyStatus(isConnected) {
    this.connected = isConnected;
    this.statusListeners.forEach((cb) => {
      try {
        cb(isConnected);
      } catch (err) {
        console.error('Erro no callback de status WS:', err);
      }
    });
  }

  connect() {
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.shouldReconnect = true;
    clearTimeout(this.reconnectTimer);

    try {
      this.socket = new WebSocket(this._buildUrl());
    } catch (err) {
      console.error('Falha ao iniciar WebSocket:', err);
      this._scheduleReconnect();
      return;
    }

    this.socket.onopen = () => {
      this.reconnectDelay = 2000;
      this._notifyStatus(true);
    };

    this.socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const eventName = payload?.event;
        const data = payload?.data ?? payload;

        if (eventName && this.listeners.has(eventName)) {
          this.listeners.get(eventName).forEach((cb) => cb(data, payload));
        }

        this.anyListeners.forEach((cb) => cb(eventName, data, payload));
      } catch (err) {
        console.warn('Mensagem WebSocket inválida:', event.data, err);
      }
    };

    this.socket.onerror = () => {
      // O fechamento subsequente acionará a reconexão
    };

    this.socket.onclose = () => {
      this._notifyStatus(false);
      this.socket = null;
      if (this.shouldReconnect) {
        this._scheduleReconnect();
      }
    };
  }

  _scheduleReconnect() {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (this.shouldReconnect) {
        this.connect();
      }
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(this.reconnectDelay * 1.5, this.maxReconnectDelay);
  }

  disconnect() {
    this.shouldReconnect = false;
    clearTimeout(this.reconnectTimer);
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this._notifyStatus(false);
  }

  on(eventName, callback) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(callback);
    return () => this.off(eventName, callback);
  }

  off(eventName, callback) {
    if (this.listeners.has(eventName)) {
      this.listeners.get(eventName).delete(callback);
    }
  }

  onAny(callback) {
    this.anyListeners.add(callback);
    return () => this.anyListeners.delete(callback);
  }

  onStatusChange(callback) {
    this.statusListeners.add(callback);
    callback(this.connected);
    return () => this.statusListeners.delete(callback);
  }
}

export const wsClient = new WebSocketClient();
export default wsClient;
