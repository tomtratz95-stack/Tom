// Multiplayer-ready networking interface.
//
// The game logic is written so that remote players can be dropped in as extra
// "entities" alongside bots. This class defines the transport contract; a real
// deployment would back it with WebRTC data channels (peer-to-peer LAN / private
// rooms) or a WebSocket relay (public matchmaking). Until a signalling server is
// available it runs in OFFLINE mode and the Game fills empty slots with AI bots.
export class NetworkManager {
  constructor() {
    this.mode = 'offline';       // 'offline' | 'host' | 'client'
    this.peers = new Map();      // id -> peer connection
    this.listeners = {};
    this.roomCode = null;
    this.localId = 'p_' + Math.random().toString(36).slice(2, 8);
  }

  on(evt, fn) { (this.listeners[evt] ||= []).push(fn); }
  _emit(evt, data) { (this.listeners[evt] || []).forEach((f) => f(data)); }

  // --- Lobby lifecycle (stubbed) ---
  async hostRoom(code) {
    this.mode = 'host';
    this.roomCode = code;
    // TODO: open WebRTC offer / register room with signalling server.
    this._emit('lobby', { role: 'host', code });
    return code;
  }

  async joinRoom(code) {
    this.mode = 'client';
    this.roomCode = code;
    // TODO: exchange SDP with host via signalling server.
    this._emit('lobby', { role: 'client', code });
    return true;
  }

  async quickMatch() {
    // TODO: query matchmaker for an open public room, else host one.
    this.mode = 'host';
    this._emit('lobby', { role: 'host', public: true });
  }

  // --- State replication (stubbed) ---
  // Host broadcasts authoritative snapshots; clients send input intents.
  broadcastSnapshot(snapshot) { if (this.mode === 'host') { /* send to peers */ } }
  sendInput(intent) { if (this.mode === 'client') { /* send to host */ } }

  isOnline() { return this.mode !== 'offline'; }
  leave() { this.mode = 'offline'; this.peers.clear(); this.roomCode = null; }
}
