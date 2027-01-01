// Direct Local-Wi-Fi WebRTC DataChannel transport for ultra-low-latency cursor tracking!
// Uses UDP-like unordered, zero-retransmit DataChannel with compact binary Float32Array frames
// (28 bytes cursor / 12 bytes click — zero JSON overhead!) so stale frames never queue up (~2-5ms LAN!).
// Includes optional /api/rtc-config (TURN support), rtc:ready handshake recovery, ICE candidate
// queuing, 4s open watchdog + auto-retry, sequence ordering & backpressure guard.

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

let cachedRtcConfig = null;
let rtcConfigPromise = null;

function getRtcConfigImmediate() {
  return (
    cachedRtcConfig || {
      iceServers: DEFAULT_ICE_SERVERS,
      iceCandidatePoolSize: 2,
    }
  );
}

// Non-blocking background fetch for optional server-configured TURN relay credentials
function prefetchRtcConfig() {
  if (cachedRtcConfig || rtcConfigPromise || typeof fetch !== 'function') return;
  rtcConfigPromise = fetch('/api/rtc-config')
    .then((r) => (r.ok ? r.json() : null))
    .then((cfg) => {
      if (cfg && Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
        cachedRtcConfig = {
          iceServers: cfg.iceServers,
          iceCandidatePoolSize: 2,
        };
      }
    })
    .catch(() => {})
    .finally(() => {
      rtcConfigPromise = null;
    });
}

function parseDcMessage(raw) {
  if (raw instanceof ArrayBuffer) {
    const f = new Float32Array(raw);
    if (f.length >= 7 && f[0] === 0) {
      return { type: 'cursor', seq: f[1], x: f[2], y: f[3], vx: f[4], vy: f[5], moving: f[6] > 0.5 };
    }
    if (f.length >= 3 && f[0] === 1) {
      return { type: 'click', x: f[1], y: f[2] };
    }
    return null;
  }
  if (typeof raw === 'string') {
    const msg = JSON.parse(raw);
    if (!Array.isArray(msg)) return null;
    if (msg[0] === 0 && msg.length >= 7) {
      return {
        type: 'cursor',
        seq: Number(msg[1]) || 0,
        x: Number(msg[2]) || 0.5,
        y: Number(msg[3]) || 0.5,
        vx: Number(msg[4]) || 0,
        vy: Number(msg[5]) || 0,
        moving: Boolean(msg[6]),
      };
    }
    if (msg[0] === 0 && msg.length >= 6) {
      return {
        type: 'cursor',
        seq: 0,
        x: Number(msg[1]) || 0.5,
        y: Number(msg[2]) || 0.5,
        vx: Number(msg[3]) || 0,
        vy: Number(msg[4]) || 0,
        moving: Boolean(msg[5]),
      };
    }
    if (msg[0] === 1 && msg.length >= 3) {
      return { type: 'click', x: Number(msg[1]) || 0.5, y: Number(msg[2]) || 0.5 };
    }
  }
  return null;
}

export class HostP2PManager {
  constructor({ socket, onCursor, onClick, onStatusChange }) {
    this.socket = socket;
    this.onCursor = onCursor;
    this.onClick = onClick;
    this.onStatusChange = onStatusChange;
    /** @type {Map<string, { pc: RTCPeerConnection, dc: RTCDataChannel | null, open: boolean, remoteDescSet: boolean, pendingIce: Array<any>, lastSeq: number, retries: number, retryTimer: any, watchdogTimer: any }>} */
    this.peers = new Map();
    this.destroyed = false;

    this._handleAnswer = this._handleAnswer.bind(this);
    this._handleIce = this._handleIce.bind(this);
    this._handlePlayerReady = this._handlePlayerReady.bind(this);

    prefetchRtcConfig();

    if (socket) {
      socket.on('rtc:answer', this._handleAnswer);
      socket.on('rtc:ice', this._handleIce);
      socket.on('rtc:player-ready', this._handlePlayerReady);
    }
  }

  _notifyStatus() {
    if (!this.onStatusChange) return;
    const openIds = [];
    for (const [id, entry] of this.peers.entries()) {
      if (entry.open) openIds.push(id);
    }
    this.onStatusChange(openIds);
  }

  syncPlayers(players = []) {
    if (this.destroyed || typeof RTCPeerConnection === 'undefined' || !this.socket) return;
    const connectedPlayers = players.filter((p) => p.connected !== false);
    const activeIds = new Set(connectedPlayers.map((p) => p.id));

    for (const [id, entry] of this.peers.entries()) {
      if (!activeIds.has(id)) {
        this._closePeer(id, entry);
      }
    }

    for (const p of connectedPlayers) {
      if (!this.peers.has(p.id)) {
        this._createPeer(p.id, 0);
      }
    }
  }

  _handlePlayerReady({ playerId } = {}) {
    if (this.destroyed || typeof RTCPeerConnection === 'undefined' || !playerId) return;
    const existing = this.peers.get(playerId);
    if (existing) {
      this._closePeer(playerId, existing);
    }
    this._createPeer(playerId, 0);
  }

  _scheduleRetry(targetPlayerId, entry, delayMs = 1800) {
    if (this.destroyed || entry.retries >= 3 || entry.retryTimer) return;
    entry.retryTimer = setTimeout(() => {
      entry.retryTimer = null;
      if (this.destroyed) return;
      const current = this.peers.get(targetPlayerId);
      if (current !== entry || entry.open) return;
      const nextRetry = entry.retries + 1;
      this._closePeer(targetPlayerId, entry);
      this._createPeer(targetPlayerId, nextRetry);
    }, delayMs);
  }

  async _createPeer(targetPlayerId, retries = 0) {
    try {
      const pc = new RTCPeerConnection(getRtcConfigImmediate());
      const entry = {
        pc,
        dc: null,
        open: false,
        remoteDescSet: false,
        pendingIce: [],
        lastSeq: 0,
        retries,
        retryTimer: null,
        watchdogTimer: null,
      };
      this.peers.set(targetPlayerId, entry);

      // 4-second open watchdog auto-retries if stuck in new/connecting
      entry.watchdogTimer = setTimeout(() => {
        entry.watchdogTimer = null;
        if (this.destroyed || this.peers.get(targetPlayerId) !== entry || entry.open) return;
        const st = entry.pc.connectionState;
        if (st === 'new' || st === 'connecting' || st === 'disconnected' || st === 'failed') {
          this._scheduleRetry(targetPlayerId, entry, 100);
        }
      }, 4000);

      const dc = pc.createDataChannel('cursor', {
        ordered: false,
        maxRetransmits: 0,
      });
      dc.binaryType = 'arraybuffer';
      entry.dc = dc;

      dc.onopen = () => {
        if (this.destroyed || this.peers.get(targetPlayerId) !== entry) return;
        if (entry.retryTimer) {
          clearTimeout(entry.retryTimer);
          entry.retryTimer = null;
        }
        if (entry.watchdogTimer) {
          clearTimeout(entry.watchdogTimer);
          entry.watchdogTimer = null;
        }
        entry.open = true;
        entry.retries = 0;
        this._notifyStatus();
      };
      dc.onclose = () => {
        if (this.peers.get(targetPlayerId) !== entry) return;
        entry.open = false;
        this._notifyStatus();
      };
      dc.onerror = () => {
        if (this.peers.get(targetPlayerId) !== entry) return;
        entry.open = false;
        this._notifyStatus();
      };
      dc.onmessage = (ev) => {
        try {
          const parsed = parseDcMessage(ev.data);
          if (!parsed) return;
          if (parsed.type === 'cursor') {
            const seq = parsed.seq || 0;
            if (seq > 0 && seq <= entry.lastSeq && entry.lastSeq - seq < 1000) {
              return;
            }
            if (seq > 0) entry.lastSeq = seq;
            this.onCursor?.({
              playerId: targetPlayerId,
              seq,
              x: parsed.x,
              y: parsed.y,
              vx: parsed.vx,
              vy: parsed.vy,
              moving: parsed.moving,
              transport: 'p2p',
            });
          } else if (parsed.type === 'click') {
            this.onClick?.({
              playerId: targetPlayerId,
              x: parsed.x,
              y: parsed.y,
              transport: 'p2p',
            });
          }
        } catch {}
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate && !this.destroyed && this.peers.get(targetPlayerId) === entry) {
          this.socket.emit('rtc:ice', {
            targetPlayerId,
            candidate: ev.candidate,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (this.peers.get(targetPlayerId) !== entry) return;
        const state = pc.connectionState;
        if (state === 'failed' || state === 'closed' || state === 'disconnected') {
          entry.open = false;
          this._notifyStatus();
          if (state === 'failed' || state === 'disconnected') {
            this._scheduleRetry(targetPlayerId, entry);
          }
        }
      };

      const offer = await pc.createOffer();
      if (this.destroyed || this.peers.get(targetPlayerId) !== entry) {
        this._closePeer(targetPlayerId, entry);
        return;
      }
      await pc.setLocalDescription(offer);
      this.socket.emit('rtc:offer', {
        targetPlayerId,
        sdp: pc.localDescription,
      });
    } catch {
      const existing = this.peers.get(targetPlayerId);
      if (existing) this._closePeer(targetPlayerId, existing);
    }
  }

  async _handleAnswer({ playerId, sdp } = {}) {
    if (this.destroyed || !playerId || !sdp) return;
    const entry = this.peers.get(playerId);
    if (!entry) return;
    try {
      await entry.pc.setRemoteDescription(new RTCSessionDescription(sdp));
      entry.remoteDescSet = true;
      const queued = entry.pendingIce;
      entry.pendingIce = [];
      for (const candidate of queued) {
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {}
      }
    } catch {}
  }

  async _handleIce({ playerId, candidate } = {}) {
    if (this.destroyed || !playerId || !candidate) return;
    const entry = this.peers.get(playerId);
    if (!entry) return;
    if (!entry.remoteDescSet) {
      entry.pendingIce.push(candidate);
      return;
    }
    try {
      await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {}
  }

  _closePeer(id, entry) {
    if (entry.retryTimer) {
      clearTimeout(entry.retryTimer);
      entry.retryTimer = null;
    }
    if (entry.watchdogTimer) {
      clearTimeout(entry.watchdogTimer);
      entry.watchdogTimer = null;
    }
    try {
      entry.dc?.close();
    } catch {}
    try {
      entry.pc?.close();
    } catch {}
    if (this.peers.get(id) === entry) {
      this.peers.delete(id);
    }
    this._notifyStatus();
  }

  destroy() {
    this.destroyed = true;
    if (this.socket) {
      this.socket.off('rtc:answer', this._handleAnswer);
      this.socket.off('rtc:ice', this._handleIce);
      this.socket.off('rtc:player-ready', this._handlePlayerReady);
    }
    for (const [id, entry] of Array.from(this.peers.entries())) {
      this._closePeer(id, entry);
    }
  }
}

export class PlayerP2PClient {
  constructor({ socket, onStatusChange }) {
    this.socket = socket;
    this.onStatusChange = onStatusChange;
    this.pc = null;
    this.dc = null;
    this.open = false;
    this.remoteDescSet = false;
    this.pendingIce = [];
    this.destroyed = false;

    // Reusable zero-allocation typed-array send buffers (28 bytes cursor, 12 bytes click)
    this._cursorBuf = new Float32Array(7);
    this._clickBuf = new Float32Array(3);

    this._handleOffer = this._handleOffer.bind(this);
    this._handleIce = this._handleIce.bind(this);

    prefetchRtcConfig();

    if (socket) {
      socket.on('rtc:offer', this._handleOffer);
      socket.on('rtc:ice', this._handleIce);
    }
  }

  requestHandshake() {
    if (this.destroyed || !this.socket || !this.socket.connected) return;
    if (this.open) return;
    this._resetPeer();
    this.socket.emit('rtc:ready');
  }

  async _handleOffer({ sdp } = {}) {
    if (this.destroyed || typeof RTCPeerConnection === 'undefined' || !sdp) return;
    try {
      this._resetPeer();
      const pc = new RTCPeerConnection(getRtcConfigImmediate());
      this.pc = pc;

      pc.onicecandidate = (ev) => {
        if (ev.candidate && !this.destroyed && this.pc === pc) {
          this.socket.emit('rtc:ice', { candidate: ev.candidate });
        }
      };

      pc.ondatachannel = (ev) => {
        if (this.pc !== pc) return;
        const dc = ev.channel;
        dc.binaryType = 'arraybuffer';
        this.dc = dc;
        dc.onopen = () => {
          if (this.destroyed || this.dc !== dc) return;
          this.open = true;
          this.onStatusChange?.(true);
        };
        dc.onclose = () => {
          if (this.dc !== dc) return;
          this.open = false;
          this.onStatusChange?.(false);
        };
        dc.onerror = () => {
          if (this.dc !== dc) return;
          this.open = false;
          this.onStatusChange?.(false);
        };
      };

      pc.onconnectionstatechange = () => {
        if (this.pc !== pc) return;
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
          this.open = false;
          this.onStatusChange?.(false);
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      this.remoteDescSet = true;
      const queued = this.pendingIce;
      this.pendingIce = [];
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {}
      }

      const answer = await pc.createAnswer();
      if (this.destroyed || this.pc !== pc) {
        this._resetPeer();
        return;
      }
      await pc.setLocalDescription(answer);
      this.socket.emit('rtc:answer', { sdp: pc.localDescription });
    } catch {
      this._resetPeer();
    }
  }

  async _handleIce({ candidate } = {}) {
    if (this.destroyed || !candidate) return;
    if (!this.pc || !this.remoteDescSet) {
      this.pendingIce.push(candidate);
      return;
    }
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {}
  }

  sendCursor(seq, x, y, vx, vy, moving) {
    if (!this.open || !this.dc || this.dc.readyState !== 'open') return false;
    // Backpressure guard: drop frame without falling back to TCP Socket.IO when P2P buffer is congested
    if (this.dc.bufferedAmount > 2048) return true;
    try {
      const f = this._cursorBuf;
      f[0] = 0;
      f[1] = Number(seq) || 0;
      f[2] = x;
      f[3] = y;
      f[4] = vx;
      f[5] = vy;
      f[6] = moving ? 1 : 0;
      this.dc.send(f.buffer);
      return true;
    } catch {
      return false;
    }
  }

  sendClick(x, y) {
    if (!this.open || !this.dc || this.dc.readyState !== 'open') return false;
    try {
      const f = this._clickBuf;
      f[0] = 1;
      f[1] = x;
      f[2] = y;
      this.dc.send(f.buffer);
      return true;
    } catch {
      return false;
    }
  }

  _resetPeer() {
    this.open = false;
    this.remoteDescSet = false;
    this.pendingIce = [];
    this.onStatusChange?.(false);
    try {
      this.dc?.close();
    } catch {}
    try {
      this.pc?.close();
    } catch {}
    this.dc = null;
    this.pc = null;
  }

  destroy() {
    this.destroyed = true;
    if (this.socket) {
      this.socket.off('rtc:offer', this._handleOffer);
      this.socket.off('rtc:ice', this._handleIce);
    }
    this._resetPeer();
  }
}
