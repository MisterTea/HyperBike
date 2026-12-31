#!/usr/bin/env node
/**
 * Zero-dependency HTTP static server + RFC 6455 WebSocket signaling server
 * for HyperBike Godot WebRTC Star-Topology Multiplayer (up to 25 players/room).
 *
 * Usage:
 *   node Godot/web_server/server.mjs [--port 8080] [--dir Godot/web_build]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback;
}

const PORT = Number(getArg('--port', process.env.PORT || 8080));
const WEB_DIR = path.resolve(getArg('--dir', path.resolve(__dirname, '../web_build')));
const MAX_ROOM_PLAYERS = 100;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.pck': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

// --- Minimal RFC 6455 WebSocket wrapper ---
function encodeFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

class SimpleWS {
  constructor(socket) {
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.closed = false;
    this.onMessage = () => {};
    this.onClose = () => {};
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._handleClose());
    socket.on('error', () => this._handleClose());
  }

  sendJSON(obj) {
    if (this.closed) return;
    try {
      this.socket.write(encodeFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
    } catch {
      this._handleClose();
    }
  }

  close() {
    if (this.closed) return;
    try {
      this.socket.write(encodeFrame(0x8, Buffer.alloc(0)));
      this.socket.end();
    } catch { /* ignore */ }
    this._handleClose();
  }

  _handleClose() {
    if (this.closed) return;
    this.closed = true;
    this.onClose();
  }

  _onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;
      if (payloadLen === 126) {
        if (this.buf.length < 4) return;
        payloadLen = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buf.length < 10) return;
        payloadLen = Number(this.buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (this.buf.length < offset + maskLen + payloadLen) return;
      const payload = Buffer.allocUnsafe(payloadLen);
      if (masked) {
        const mask = this.buf.subarray(offset, offset + 4);
        const raw = this.buf.subarray(offset + 4, offset + 4 + payloadLen);
        for (let i = 0; i < payloadLen; i++) payload[i] = raw[i] ^ mask[i & 3];
      } else {
        this.buf.copy(payload, 0, offset, offset + payloadLen);
      }
      this.buf = this.buf.subarray(offset + maskLen + payloadLen);
      if (opcode === 0x8) {
        this.close();
        return;
      } else if (opcode === 0x9) {
        try { this.socket.write(encodeFrame(0xA, payload)); } catch { /* ignore */ }
      } else if (opcode === 0x1) {
        this.onMessage(payload.toString('utf8'));
      }
    }
  }
}

// --- Star-topology Room Signaling ---
const TRACK_COUNT = 11;
const rooms = new Map(); // code -> { code, track, maxPlayers, nextPeerId, hostId, phase, round, continuous, riderCount, slots, peers }

function roomRoster(room) {
  return Array.from(room.peers.values())
    .sort((a, b) => a.id - b.id)
    .map((p) => ({ id: p.id, name: p.name, spectating: Boolean(p.spectating) }));
}

function buildSlots(room) {
  const slots = {};
  let slot = 0;
  for (const p of Array.from(room.peers.values()).sort((a, b) => a.id - b.id)) {
    if (!p.spectating && slot < MAX_ROOM_PLAYERS) {
      slots[String(p.id)] = slot++;
    }
  }
  return slots;
}

function broadcastRoom(room, msg, excludeId = -1) {
  for (const peer of room.peers.values()) {
    if (peer.id !== excludeId) peer.ws.sendJSON(msg);
  }
}

function leaveRoom(client) {
  if (!client.room) return;
  const room = rooms.get(client.room);
  client.room = null;
  if (!room) return;
  room.peers.delete(client.peerId);
  if (room.peers.size === 0) {
    rooms.delete(room.code);
    return;
  }
  if (client.peerId === room.hostId) {
    if (room.continuous) {
      const remaining = Array.from(room.peers.values()).sort((a, b) => a.id - b.id);
      room.hostId = remaining[0].id;
      for (const p of remaining) p.spectating = false;
      room.phase = 'intermission';
      room.round += 1;
      room.slots = buildSlots(room);
      broadcastRoom(room, {
        type: 'host_migrated',
        host_id: room.hostId,
        track: room.track,
        round: room.round,
        rider_count: Math.min(MAX_ROOM_PLAYERS, Math.max(20, remaining.length)),
        slots: room.slots,
        players: roomRoster(room),
      });
    } else {
      broadcastRoom(room, { type: 'room_closed', reason: 'Host disconnected' });
      rooms.delete(room.code);
    }
  } else {
    broadcastRoom(room, { type: 'peer_left', peer_id: client.peerId, players: roomRoster(room) });
  }
}

function handleSignalingMessage(client, rawText) {
  let msg;
  try { msg = JSON.parse(rawText); } catch { return; }
  const type = String(msg.type || '');

  if (type === 'join_auto') {
    leaveRoom(client);
    const code = String(msg.room || 'GLOBAL').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'GLOBAL';
    const name = String(msg.name || 'RIDER').slice(0, 18);
    const maxPlayers = Math.max(2, Math.min(MAX_ROOM_PLAYERS, Number(msg.max_players) || 100));
    let room = rooms.get(code);
    if (!room || room.peers.size === 0) {
      const track = Number.isInteger(msg.track) ? msg.track : 6;
      room = {
        code, track, maxPlayers, nextPeerId: 2, hostId: 1,
        phase: 'intermission', round: 1, continuous: true,
        riderCount: Math.max(20, Math.min(MAX_ROOM_PLAYERS, Number(msg.rider_count) || 20)),
        slots: { '1': 0 }, peers: new Map(),
      };
      room.peers.set(1, { id: 1, name, spectating: false, ws: client.ws });
      rooms.set(code, room);
      client.room = code;
      client.peerId = 1;
      client.ws.sendJSON({
        type: 'joined', room: code, peer_id: 1, is_host: true, host_id: 1,
        track: room.track, max_players: room.maxPlayers, phase: room.phase,
        round: room.round, continuous: true, spectating: false, players: roomRoster(room),
      });
      return;
    }
    if (room.peers.size >= room.maxPlayers) {
      client.ws.sendJSON({ type: 'error', message: `Room ${code} is full (${room.maxPlayers})` });
      return;
    }
    const peerId = room.nextPeerId++;
    const spectating = room.phase === 'racing';
    room.peers.set(peerId, { id: peerId, name, spectating, ws: client.ws });
    client.room = code;
    client.peerId = peerId;
    client.ws.sendJSON({
      type: 'joined', room: code, peer_id: peerId, is_host: false, host_id: room.hostId,
      track: room.track, max_players: room.maxPlayers, phase: room.phase,
      round: room.round, continuous: room.continuous, spectating,
      rider_count: room.riderCount, slots: room.slots, players: roomRoster(room),
    });
    broadcastRoom(room, {
      type: 'peer_joined', peer_id: peerId, name, spectating, players: roomRoster(room),
    }, peerId);
    return;
  }

  if (type === 'create') {
    leaveRoom(client);
    const code = String(msg.room || 'RACE').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'RACE';
    const name = String(msg.name || 'HOST').slice(0, 18);
    const track = Number.isInteger(msg.track) ? msg.track : 0;
    const maxPlayers = Math.max(2, Math.min(MAX_ROOM_PLAYERS, Number(msg.max_players) || 100));
    if (rooms.has(code)) {
      client.ws.sendJSON({ type: 'error', message: `Room ${code} already exists` });
      return;
    }
    const room = {
      code, track, maxPlayers, nextPeerId: 2, hostId: 1,
      phase: 'lobby', round: 1, continuous: Boolean(msg.continuous),
      riderCount: 20, slots: {}, peers: new Map(),
    };
    room.peers.set(1, { id: 1, name, spectating: false, ws: client.ws });
    rooms.set(code, room);
    client.room = code;
    client.peerId = 1;
    client.ws.sendJSON({
      type: 'joined', room: code, peer_id: 1, is_host: true, host_id: 1,
      track: room.track, max_players: room.maxPlayers, phase: room.phase,
      round: room.round, continuous: room.continuous, spectating: false, players: roomRoster(room),
    });
  } else if (type === 'join') {
    leaveRoom(client);
    const code = String(msg.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const room = rooms.get(code);
    if (!room) {
      client.ws.sendJSON({ type: 'error', message: `Room ${code} not found` });
      return;
    }
    if (room.peers.size >= room.maxPlayers) {
      client.ws.sendJSON({ type: 'error', message: `Room ${code} is full (${room.maxPlayers})` });
      return;
    }
    const peerId = room.nextPeerId++;
    const name = String(msg.name || `RIDER${peerId}`).slice(0, 18);
    const spectating = room.phase === 'racing';
    room.peers.set(peerId, { id: peerId, name, spectating, ws: client.ws });
    client.room = code;
    client.peerId = peerId;
    client.ws.sendJSON({
      type: 'joined', room: code, peer_id: peerId, is_host: false, host_id: room.hostId,
      track: room.track, max_players: room.maxPlayers, phase: room.phase,
      round: room.round, continuous: room.continuous, spectating,
      rider_count: room.riderCount, slots: room.slots, players: roomRoster(room),
    });
    broadcastRoom(room, {
      type: 'peer_joined', peer_id: peerId, name, spectating, players: roomRoster(room),
    }, peerId);
  } else if (type === 'signal') {
    const room = rooms.get(client.room);
    if (!room) return;
    const target = room.peers.get(Number(msg.to));
    if (!target) return;
    target.ws.sendJSON({
      type: 'signal',
      from: client.peerId,
      sdp_type: msg.sdp_type || '',
      sdp: msg.sdp || '',
      media: msg.media || '',
      index: msg.index ?? 0,
      candidate: msg.candidate || '',
    });
  } else if (type === 'lobby_update') {
    const room = rooms.get(client.room);
    if (!room || client.peerId !== room.hostId) return;
    if (Number.isInteger(msg.track)) room.track = msg.track;
    broadcastRoom(room, { type: 'lobby_update', track: room.track, players: roomRoster(room) });
  } else if (type === 'start_race') {
    const room = rooms.get(client.room);
    if (!room || client.peerId !== room.hostId) return;
    for (const p of room.peers.values()) p.spectating = false;
    if (Number.isInteger(msg.track)) room.track = msg.track;
    room.phase = 'racing';
    room.riderCount = Math.min(MAX_ROOM_PLAYERS, Math.max(20, room.peers.size, Number(msg.rider_count) || 20));
    room.slots = msg.slots && Object.keys(msg.slots).length > 0 ? msg.slots : buildSlots(room);
    broadcastRoom(room, {
      type: 'start_race',
      track: room.track,
      round: room.round,
      rider_count: room.riderCount,
      slots: room.slots,
      players: roomRoster(room),
    });
  } else if (type === 'race_ended') {
    const room = rooms.get(client.room);
    if (!room || client.peerId !== room.hostId) return;
    for (const p of room.peers.values()) p.spectating = false;
    room.phase = 'intermission';
    room.round += 1;
    room.track = (room.track + 1) % TRACK_COUNT;
    room.riderCount = Math.min(MAX_ROOM_PLAYERS, Math.max(20, room.peers.size));
    room.slots = buildSlots(room);
    broadcastRoom(room, {
      type: 'next_round',
      track: room.track,
      round: room.round,
      rider_count: room.riderCount,
      slots: room.slots,
      players: roomRoster(room),
    });
  }
}

// --- HTTP + WebSocket Server ---
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/api/ice') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }],
    }));
    return;
  }
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      rooms: rooms.size,
      players: Array.from(rooms.values()).reduce((sum, r) => sum + r.peers.size, 0),
    }));
    return;
  }
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = path.resolve(WEB_DIR, rel);
  if (!full.startsWith(WEB_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found. Export the Godot Web build to Godot/web_build/ first.');
    return;
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(full).pipe(res);
});

server.on('upgrade', (req, socket) => {
  const urlPath = (req.url || '').split('?')[0];
  if (urlPath !== '/signal') {
    socket.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  const ws = new SimpleWS(socket);
  const client = { ws, room: null, peerId: 0 };
  ws.onMessage = (text) => handleSignalingMessage(client, text);
  ws.onClose = () => leaveRoom(client);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`HyperBike Web + WebRTC Signaling Server running at http://localhost:${PORT}`);
  console.log(`WebSocket signaling endpoint: ws://localhost:${PORT}/signal`);
  console.log(`Serving web build from: ${WEB_DIR}`);
});
