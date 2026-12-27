import { ClientMessage, ServerMessage } from '../shared/protocol';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private lastRoomCode: string | null = null;
  private lastPlayerId: string | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private manualClose = false;
  public rttMs = 0;

  onStatusChange: (s: ConnectionStatus, detail?: string) => void = () => {};
  onMessage: (msg: ServerMessage) => void = () => {};

  connect(): Promise<boolean> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(true);
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve) => {
        const check = window.setInterval(() => {
          if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
            clearInterval(check);
            resolve(false);
          } else if (this.ws.readyState === WebSocket.OPEN) {
            clearInterval(check);
            resolve(true);
          }
        }, 80);
      });
    }

    this.manualClose = false;
    this.setStatus('connecting');

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    return new Promise((resolve) => {
      try {
        const socket = new WebSocket(url);
        this.ws = socket;

        const timeout = window.setTimeout(() => {
          if (socket.readyState !== WebSocket.OPEN) {
            socket.close();
            this.setStatus('error', 'Server javob bermadi.');
            resolve(false);
          }
        }, 5000);

        socket.onopen = () => {
          clearTimeout(timeout);
          this.setStatus('connected');
          this.startPinging();
          if (this.lastRoomCode && this.lastPlayerId) {
            this.send({
              type: 'reconnect',
              code: this.lastRoomCode,
              playerId: this.lastPlayerId,
            });
          }
          resolve(true);
        };

        socket.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as ServerMessage;
            if (msg.type === 'pong') {
              this.rttMs = Math.max(1, Math.round(Date.now() - msg.t));
              return;
            }
            if (msg.type === 'welcome') {
              this.lastRoomCode = msg.room.code;
              this.lastPlayerId = msg.playerId;
            }
            this.onMessage(msg);
          } catch {
            // Ignore malformed packets
          }
        };

        socket.onerror = () => {
          clearTimeout(timeout);
          this.setStatus('error', 'Multiplayer serverga ulanib bo‘lmadi.');
          resolve(false);
        };

        socket.onclose = () => {
          clearTimeout(timeout);
          this.stopPinging();
          this.ws = null;
          if (!this.manualClose) {
            this.setStatus('disconnected', 'Aloqa uzildi. Qayta ulanilmoqda...');
            this.scheduleReconnect();
          } else {
            this.setStatus('disconnected');
          }
        };
      } catch {
        this.setStatus('error', 'WebSocket xatoligi.');
        resolve(false);
      }
    });
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null || this.manualClose) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualClose && this.lastRoomCode && this.lastPlayerId) {
        void this.connect();
      }
    }, 2500);
  }

  private startPinging() {
    this.stopPinging();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping', t: Date.now() });
      }
    }, 4000);
  }

  private stopPinging() {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private setStatus(s: ConnectionStatus, detail?: string) {
    this.status = s;
    this.onStatusChange(s, detail);
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  send(msg: ClientMessage): boolean {
    if (msg.type === 'leave_room') {
      this.lastRoomCode = null;
      this.lastPlayerId = null;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  disconnect() {
    this.manualClose = true;
    this.stopPinging();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.lastRoomCode = null;
    this.lastPlayerId = null;
  }
}
