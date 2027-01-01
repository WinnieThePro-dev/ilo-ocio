// Direct Local-Wi-Fi WebRTC DataChannel transport for ultra-low-latency cursor tracking!
// Uses UDP-like unordered, zero-retransmit DataChannel so stale frames never queue up (~2-5ms LAN!).
// Gracefully falls back to Socket.IO if WebRTC is unavailable or blocked by a strict firewall.

const RTC_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export class HostP2PManager {
  constructor({ socket, onCursor, onClick, onStatusChange }) {
    this.socket = socket;
    this.onCursor = onCursor;
    this.onClick = onClick;
    this.onStatusChange = onStatusChange;
    /** @type {Map<string, { pc: RTCPeerConnection, dc: RTCDataChannel | null, open: boolean }>} */
    this.peers = new Map();
    this.destroyed = false;

    this._handleAnswer = this._handleAnswer.bind(this);
    this._handleIce = this._handleIce.bind(this);

    if (socket) {
      socket.on('rtc:answer', this._handleAnswer);
      socket.on('rtc:ice', this._handleIce);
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
    const activeIds = new Set(players.map((p) => p.id));

    // Clean up departed players
    for (const [id, entry] of this.peers.entries()) {
      if (!activeIds.has(id)) {
        this._closePeer(id, entry);
      }
    }

    // Establish peer connections for newly joined players
    for (const p of players) {
      if (!this.peers.has(p.id)) {
        this._createPeer(p.id);
      }
    }
  }

  async _createPeer(targetPlayerId) {
    try {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      const entry = { pc, dc: null, open: false };
      this.peers.set(targetPlayerId, entry);

      const dc = pc.createDataChannel('cursor', {
        ordered: false,
        maxRetransmits: 0,
      });
      entry.dc = dc;

      dc.onopen = () => {
        if (this.destroyed) return;
        entry.open = true;
        this._notifyStatus();
      };
      dc.onclose = () => {
        entry.open = false;
        this._notifyStatus();
      };
      dc.onerror = () => {
        entry.open = false;
        this._notifyStatus();
      };
      dc.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (!Array.isArray(msg)) return;
          if (msg[0] === 0 && msg.length >= 6) {
            this.onCursor?.({
              playerId: targetPlayerId,
              x: Number(msg[1]) || 0.5,
              y: Number(msg[2]) || 0.5,
              vx: Number(msg[3]) || 0,
              vy: Number(msg[4]) || 0,
              moving: Boolean(msg[5]),
            });
          } else if (msg[0] === 1 && msg.length >= 3) {
            this.onClick?.({
              playerId: targetPlayerId,
              x: Number(msg[1]) || 0.5,
              y: Number(msg[2]) || 0.5,
            });
          }
        } catch {}
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate && !this.destroyed) {
          this.socket.emit('rtc:ice', {
            targetPlayerId,
            candidate: ev.candidate,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
          entry.open = false;
          this._notifyStatus();
        }
      };

      const offer = await pc.createOffer();
      if (this.destroyed) {
        this._closePeer(targetPlayerId, entry);
        return;
      }
      await pc.setLocalDescription(offer);
      this.socket.emit('rtc:offer', {
        targetPlayerId,
        sdp: pc.localDescription,
      });
    } catch {
      this.peers.delete(targetPlayerId);
    }
  }

  async _handleAnswer({ playerId, sdp } = {}) {
    if (this.destroyed || !playerId || !sdp) return;
    const entry = this.peers.get(playerId);
    if (!entry) return;
    try {
      await entry.pc.setRemoteDescription(new RTCSessionDescription(sdp));
    } catch {}
  }

  async _handleIce({ playerId, candidate } = {}) {
    if (this.destroyed || !playerId || !candidate) return;
    const entry = this.peers.get(playerId);
    if (!entry) return;
    try {
      await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {}
  }

  _closePeer(id, entry) {
    try {
      entry.dc?.close();
    } catch {}
    try {
      entry.pc?.close();
    } catch {}
    this.peers.delete(id);
    this._notifyStatus();
  }

  destroy() {
    this.destroyed = true;
    if (this.socket) {
      this.socket.off('rtc:answer', this._handleAnswer);
      this.socket.off('rtc:ice', this._handleIce);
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
    this.destroyed = false;

    this._handleOffer = this._handleOffer.bind(this);
    this._handleIce = this._handleIce.bind(this);

    if (socket) {
      socket.on('rtc:offer', this._handleOffer);
      socket.on('rtc:ice', this._handleIce);
    }
  }

  async _handleOffer({ sdp } = {}) {
    if (this.destroyed || typeof RTCPeerConnection === 'undefined' || !sdp) return;
    try {
      this._resetPeer();
      const pc = new RTCPeerConnection(RTC_CONFIG);
      this.pc = pc;

      pc.onicecandidate = (ev) => {
        if (ev.candidate && !this.destroyed) {
          this.socket.emit('rtc:ice', { candidate: ev.candidate });
        }
      };

      pc.ondatachannel = (ev) => {
        const dc = ev.channel;
        this.dc = dc;
        dc.onopen = () => {
          if (this.destroyed) return;
          this.open = true;
          this.onStatusChange?.(true);
        };
        dc.onclose = () => {
          this.open = false;
          this.onStatusChange?.(false);
        };
        dc.onerror = () => {
          this.open = false;
          this.onStatusChange?.(false);
        };
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
          this.open = false;
          this.onStatusChange?.(false);
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      if (this.destroyed) {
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
    if (this.destroyed || !this.pc || !candidate) return;
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {}
  }

  sendCursor(x, y, vx, vy, moving) {
    if (!this.open || !this.dc || this.dc.readyState !== 'open') return false;
    try {
      this.dc.send(JSON.stringify([
        0,
        Number(x.toFixed(4)),
        Number(y.toFixed(4)),
        Number(vx.toFixed(4)),
        Number(vy.toFixed(4)),
        moving ? 1 : 0,
      ]));
      return true;
    } catch {
      return false;
    }
  }

  sendClick(x, y) {
    if (!this.open || !this.dc || this.dc.readyState !== 'open') return false;
    try {
      this.dc.send(JSON.stringify([
        1,
        Number(x.toFixed(4)),
        Number(y.toFixed(4)),
      ]));
      return true;
    } catch {
      return false;
    }
  }

  _resetPeer() {
    this.open = false;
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
