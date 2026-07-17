// WebSocket multiplayer client

export interface RemotePlayer {
  id: string;
  name: string;
  x: number; y: number; z: number;
  rotY: number;
  biome: string;
  anim: string; // 'idle' | 'walk' | 'run' | 'horse'
  color: number;
}

export type MPEvent =
  | { type: 'joined'; players: RemotePlayer[]; selfId: string }
  | { type: 'player_join'; player: RemotePlayer }
  | { type: 'player_leave'; id: string }
  | { type: 'player_move'; id: string; x: number; y: number; z: number; rotY: number; biome: string; anim: string }
  | { type: 'chat'; id: string; name: string; text: string }
  | { type: 'error'; msg: string };

export type MPEventHandler = (event: MPEvent) => void;

const PLAYER_COLORS = [0xFF6633, 0x33AAFF, 0x44DD66, 0xFFCC00, 0xFF44AA, 0x00EEFF, 0xFF9900, 0xBB44FF];

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private handler: MPEventHandler | null = null;
  public selfId = '';
  public playerName = '';
  public roomCode = '';
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private connected = false;
  private sendQueue: string[] = [];

  connect(wsUrl: string, roomCode: string, playerName: string, onEvent: MPEventHandler) {
    this.roomCode = roomCode;
    this.playerName = playerName;
    this.handler = onEvent;
    this._open(wsUrl);
  }

  private _open(wsUrl: string) {
    try {
      this.ws = new WebSocket(wsUrl);
      this.ws.onopen = () => {
        this.connected = true;
        // Flush queue
        for (const msg of this.sendQueue) this.ws!.send(msg);
        this.sendQueue = [];
        // Join room
        this._send({ type: 'join', roomCode: this.roomCode, playerName: this.playerName });
        // Heartbeat
        this.pingInterval = setInterval(() => this._send({ type: 'ping' }), 8000);
      };
      this.ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          this.handler?.(data as MPEvent);
        } catch { /* ignore */ }
      };
      this.ws.onerror = () => { /* silent */ };
      this.ws.onclose = () => {
        this.connected = false;
        if (this.pingInterval) clearInterval(this.pingInterval);
        // Reconnect after 3s
        this.reconnectTimeout = setTimeout(() => this._open(wsUrl), 3000);
      };
    } catch { /* WebSocket not available */ }
  }

  sendMove(x: number, y: number, z: number, rotY: number, biome: string, anim: string) {
    this._send({ type: 'move', x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), rotY: +rotY.toFixed(3), biome, anim });
  }

  sendChat(text: string) {
    this._send({ type: 'chat', text });
  }

  private _send(data: object) {
    const str = JSON.stringify(data);
    if (this.ws && this.connected && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(str);
    } else {
      this.sendQueue.push(str);
      if (this.sendQueue.length > 50) this.sendQueue.shift();
    }
  }

  disconnect() {
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    if (this.pingInterval) clearInterval(this.pingInterval);
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }

  static getPlayerColor(id: string): number {
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
    return PLAYER_COLORS[Math.abs(hash) % PLAYER_COLORS.length];
  }
}
