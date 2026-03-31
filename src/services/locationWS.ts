import { supabase, WS_BASE_URL } from '../config/supabase';

type LocationData = {
  userId: string;
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
  name?: string;
};

type OnlineContact = {
  userId: string;
  name: string;
};

type WSMessage =
  | ({ type: 'location_update' } & LocationData)
  | { type: 'online_contacts'; contacts: OnlineContact[] }
  | { type: 'sos_alert'; [key: string]: any }
  | { type: 'sos_resolved'; [key: string]: any }
  | { type: 'walk_invite'; [key: string]: any }
  | { type: 'walk_accepted'; [key: string]: any }
  | { type: 'walk_rejected'; [key: string]: any }
  | { type: 'walk_completed'; [key: string]: any }
  | { type: 'walk_cancelled'; [key: string]: any };

type MessageHandler = (message: WSMessage) => void;

class LocationWebSocketService {
  private ws: WebSocket | null = null;
  private userId = '';
  private userName = '';
  private handlers: Set<MessageHandler> = new Set();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isConnecting = false;
  private shouldReconnect = true;
  private clients: Set<string> = new Set();

  async connect(userId: string, userName: string, clientId = 'default') {
    this.clients.add(clientId);
    this.userId = userId;
    this.userName = userName;
    this.shouldReconnect = true;
    await this.openSocket();
  }

  disconnect(clientId = 'default', force = false) {
    if (force) {
      this.clients.clear();
    } else {
      this.clients.delete(clientId);
    }

    if (!force && this.clients.size > 0) {
      return;
    }

    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  sendLocation(lat: number, lng: number, accuracy: number) {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      return;
    }

    const msg = {
      type: 'location_update',
      userId: this.userId,
      lat,
      lng,
      accuracy,
      timestamp: Date.now(),
    };

    this.ws.send(JSON.stringify(msg));
  }

  onMessage(handler: MessageHandler) {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private async openSocket() {
    if (!this.userId || !this.userName) {
      return;
    }
    if (this.ws?.readyState === WebSocket.OPEN || this.isConnecting) {
      return;
    }

    this.isConnecting = true;
    const url = `${WS_BASE_URL}/ws/location?name=${encodeURIComponent(this.userName)}`;
    console.log('[WS] Connecting:', url);

    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        this.isConnecting = false;
        if (this.shouldReconnect && this.clients.size > 0) {
          this.scheduleReconnect();
        }
        return;
      }

      this.ws = new (WebSocket as any)(url, undefined, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }) as WebSocket;

      this.ws.onopen = () => {
        console.log('[WS] Connected');
        this.isConnecting = false;
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as WSMessage;
          this.handlers.forEach((handler) => handler(data));
        } catch (e) {
          console.error('[WS] Parse error:', e);
        }
      };

      this.ws.onerror = (error) => {
        console.error('[WS] Error:', error);
        this.isConnecting = false;
      };

      this.ws.onclose = () => {
        console.log('[WS] Disconnected');
        this.isConnecting = false;
        this.ws = null;
        if (this.shouldReconnect && this.clients.size > 0) {
          this.scheduleReconnect();
        }
      };
    } catch (error) {
      this.isConnecting = false;
      console.error('[WS] Connect failed:', error);
      if (this.shouldReconnect && this.clients.size > 0) {
        this.scheduleReconnect();
      }
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.clients.size === 0) {
      return;
    }
    console.log('[WS] Reconnecting in 3s...');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.openSocket();
    }, 3000);
  }
}

export const locationWS = new LocationWebSocketService();
