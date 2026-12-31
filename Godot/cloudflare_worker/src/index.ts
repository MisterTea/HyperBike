import { DurableObject } from "cloudflare:workers";

export interface Env {
  ASSETS: Fetcher;
  RACE_ROOM: DurableObjectNamespace<RaceRoom>;
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
}

interface PeerAttachment {
  peerId: number;
  sessionId?: string;
  name: string;
  isHost: boolean;
  spectating: boolean;
  wins?: number;
  firstReachedMs?: number;
  lastFinishPos?: number;
  proto?: number;
}

interface RoomMeta {
  code: string;
  track: number;
  maxPlayers: number;
  nextPeerId: number;
  hostId: number;
  phase: "lobby" | "racing" | "intermission";
  round: number;
  continuous: boolean;
  riderCount: number;
  slotsJson: string;
}

const MAX_ROOM_PLAYERS = 100;
const LIVE_ROTATION_TRACKS = [6, 11, 7, 12, 8, 13, 9, 14, 10, 1, 2, 4]; // Classic circuits interleaved with Solver-Certified Easy/Medium/Hard/Extreme circuits!
function nextRotationTrack(currentTrack: number): number {
  const idx = LIVE_ROTATION_TRACKS.indexOf(currentTrack);
  return LIVE_ROTATION_TRACKS[(idx + 1 + LIVE_ROTATION_TRACKS.length) % LIVE_ROTATION_TRACKS.length];
}
const SERVER_RANDOM_NAMES = [
  "JAMES", "JOHN", "ROBERT", "MICHAEL", "WILLIAM", "DAVID", "RICHARD", "CHARLES", "JOSEPH", "THOMAS",
  "DANIEL", "PAUL", "MARK", "DONALD", "GEORGE", "KEN", "STEVEN", "EDWARD", "BRIAN", "RONALD",
  "ANTHONY", "KEVIN", "JASON", "MATTHEW", "GARY", "TIMOTHY", "JOSE", "LARRY", "JEFFREY", "FRANK",
  "SCOTT", "ERIC", "STEPHEN", "ANDREW", "RAYMOND", "GREGORY", "JOSHUA", "JERRY", "DENNIS", "WALTER",
  "PATRICK", "PETER", "HAROLD", "DOUGLAS", "HENRY", "CARL", "ARTHUR", "RYAN", "ROGER", "JOE",
  "JUAN", "JACK", "ALBERT", "JONATHAN", "JUSTIN", "TERRY", "GERALD", "KEITH", "SAMUEL", "WILLIE",
  "RALPH", "LAWRENCE", "NICHOLAS", "ROY", "BENJAMIN", "BRUCE", "BRANDON", "ADAM", "HARRY", "FRED",
  "WAYNE", "BILLY", "STEVE", "LOUIS", "JEREMY", "AARON", "RANDY", "HOWARD", "EUGENE", "CARLOS",
  "RUSSELL", "BOBBY", "VICTOR", "MARTIN", "ERNEST", "PHILLIP", "TODD", "JESSE", "CRAIG", "ALAN",
  "SHAWN", "CLARENCE", "SEAN", "PHILIP", "CHRIS", "JOHNNY", "EARL", "JIMMY", "ANTONIO", "DANNY",
  "BRYAN", "TONY", "LUIS", "MIKE", "STANLEY", "LEONARD", "NATHAN", "DALE", "MANUEL", "RODNEY",
  "CURTIS", "NORMAN", "ALLEN", "MARVIN", "VINCENT", "GLENN", "JEFFERY", "TRAVIS", "JEFF", "CHAD",
];
const FALLBACK_ICE = {
  iceServers: [
    { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] },
  ],
};

export class RaceRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS meta_v2 (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          code TEXT NOT NULL,
          track INTEGER NOT NULL,
          max_players INTEGER NOT NULL,
          next_peer_id INTEGER NOT NULL,
          host_id INTEGER NOT NULL,
          phase TEXT NOT NULL,
          round INTEGER NOT NULL,
          continuous INTEGER NOT NULL,
          rider_count INTEGER NOT NULL,
          slots_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS session_wins (
          session_id TEXT PRIMARY KEY,
          wins INTEGER NOT NULL DEFAULT 0,
          first_reached_ms INTEGER NOT NULL DEFAULT 0,
          updated_ms INTEGER NOT NULL DEFAULT 0
        );
      `);
    });
  }

  private getMeta(): RoomMeta | null {
    const rows = this.ctx.storage.sql
      .exec<{
        code: string;
        track: number;
        max_players: number;
        next_peer_id: number;
        host_id: number;
        phase: string;
        round: number;
        continuous: number;
        rider_count: number;
        slots_json: string;
      }>("SELECT * FROM meta_v2 WHERE id = 1")
      .toArray();
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      code: r.code,
      track: r.track,
      maxPlayers: r.max_players,
      nextPeerId: r.next_peer_id,
      hostId: r.host_id,
      phase: (r.phase as RoomMeta["phase"]) || "lobby",
      round: r.round,
      continuous: r.continuous !== 0,
      riderCount: r.rider_count,
      slotsJson: r.slots_json || "{}",
    };
  }

  private saveMeta(meta: RoomMeta): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO meta_v2 (id, code, track, max_players, next_peer_id, host_id, phase, round, continuous, rider_count, slots_json)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         code = excluded.code,
         track = excluded.track,
         max_players = excluded.max_players,
         next_peer_id = excluded.next_peer_id,
         host_id = excluded.host_id,
         phase = excluded.phase,
         round = excluded.round,
         continuous = excluded.continuous,
         rider_count = excluded.rider_count,
         slots_json = excluded.slots_json`,
      meta.code,
      meta.track,
      meta.maxPlayers,
      meta.nextPeerId,
      meta.hostId,
      meta.phase,
      meta.round,
      meta.continuous ? 1 : 0,
      meta.riderCount,
      meta.slotsJson
    );
  }

  private clearMeta(): void {
    this.ctx.storage.sql.exec("DELETE FROM meta_v2");
    // Prune stale session_wins older than 12 hours while preserving recent browser-tab sessions across reconnects
    const cutoff = Date.now() - 12 * 3600 * 1000;
    this.ctx.storage.sql.exec("DELETE FROM session_wins WHERE updated_ms < ?", cutoff);
  }

  private resolveSessionForSocket(requestedSessionId: unknown, currentWs: WebSocket): {
    sessionId: string;
    wins: number;
    firstReachedMs: number;
  } {
    const cleaned = String(requestedSessionId || "")
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 64);

    // Ensure two simultaneously open tabs never share a sessionId (e.g. via Duplicate Tab)
    let sessionId = cleaned;
    if (sessionId) {
      for (const otherWs of this.ctx.getWebSockets()) {
        if (otherWs === currentWs) continue;
        const oAtt = otherWs.deserializeAttachment() as PeerAttachment | null;
        if (oAtt && oAtt.peerId > 0 && oAtt.sessionId === sessionId) {
          sessionId = "";
          break;
        }
      }
    }
    if (!sessionId) {
      sessionId = `sess_${crypto.randomUUID().replace(/-/g, "")}`;
    }

    const rows = this.ctx.storage.sql
      .exec<{ wins: number; first_reached_ms: number }>(
        "SELECT wins, first_reached_ms FROM session_wins WHERE session_id = ?",
        sessionId
      )
      .toArray();
    if (rows.length > 0) {
      return {
        sessionId,
        wins: rows[0].wins || 0,
        firstReachedMs: rows[0].first_reached_ms || 0,
      };
    }
    return { sessionId, wins: 0, firstReachedMs: 0 };
  }

  private recordWinForPeer(winnerPeerId: number, roundNum: number): void {
    if (!Number.isInteger(winnerPeerId) || winnerPeerId <= 0) return;
    const winnerWs = this.findSocketByPeerId(winnerPeerId);
    if (!winnerWs) return;
    const att = winnerWs.deserializeAttachment() as PeerAttachment | null;
    if (!att || att.peerId <= 0 || att.spectating) return;

    const sessionId = att.sessionId || `sess_peer_${att.peerId}`;
    const nextWins = (att.wins || 0) + 1;
    const now = Date.now();

    // Persist first to SQLite, then update socket attachment cache
    this.ctx.storage.sql.exec(
      `INSERT INTO session_wins (session_id, wins, first_reached_ms, updated_ms)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         wins = excluded.wins,
         first_reached_ms = excluded.first_reached_ms,
         updated_ms = excluded.updated_ms`,
      sessionId,
      nextWins,
      now,
      now
    );

    att.sessionId = sessionId;
    att.wins = nextWins;
    att.firstReachedMs = now;
    winnerWs.serializeAttachment(att);

    console.log(
      JSON.stringify({
        event: "race_win_recorded",
        peerId: att.peerId,
        name: att.name,
        sessionId,
        wins: nextWins,
        round: roundNum,
      })
    );
  }

  private getCrownState(): { crownPeerId: number; crownWins: number } {
    let bestPeerId = 0;
    let bestWins = 0;
    let bestReachedMs = Infinity;

    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (!att || att.peerId <= 0) continue;
      const w = att.wins || 0;
      if (w <= 0) continue;
      const reached = att.firstReachedMs || Infinity;
      if (w > bestWins || (w === bestWins && (reached < bestReachedMs || (reached === bestReachedMs && att.peerId < bestPeerId)))) {
        bestWins = w;
        bestPeerId = att.peerId;
        bestReachedMs = reached;
      }
    }
    return { crownPeerId: bestPeerId, crownWins: bestWins };
  }

  private getRoster(): Array<{ id: number; name: string; spectating: boolean; wins: number; lastFinishPos?: number }> {
    const list: Array<{ id: number; name: string; spectating: boolean; wins: number; lastFinishPos?: number }> = [];
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (att && att.peerId > 0) {
        list.push({
          id: att.peerId,
          name: att.name,
          spectating: Boolean(att.spectating),
          wins: att.wins || 0,
          lastFinishPos: att.lastFinishPos,
        });
      }
    }
    list.sort((a, b) => a.id - b.id);
    return list;
  }

  private pickUniquePlayerName(requested: unknown, existing: Array<{ name: string }>): string {
    const used = new Set(existing.map((p) => p.name.toUpperCase()));
    const raw = String(requested || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9 _-]/g, "")
      .slice(0, 18);
    const isGeneric =
      !raw ||
      raw === "PLAYER" ||
      raw === "HOST" ||
      raw === "RIDER" ||
      /^RIDER\d+$/.test(raw) ||
      /^PLAYER\d*$/.test(raw);
    if (!isGeneric && !used.has(raw)) {
      return raw;
    }
    const start = Math.floor(Math.random() * SERVER_RANDOM_NAMES.length);
    for (let i = 0; i < SERVER_RANDOM_NAMES.length; i++) {
      const candidate = SERVER_RANDOM_NAMES[(start + i) % SERVER_RANDOM_NAMES.length];
      if (!used.has(candidate)) return candidate;
    }
    return SERVER_RANDOM_NAMES[start];
  }

  private promoteAllSpectators(): void {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (att && att.peerId > 0 && att.spectating) {
        att.spectating = false;
        ws.serializeAttachment(att);
      }
    }
  }

  private buildSlotsForRoster(
    roster: Array<{ id: number; spectating: boolean; lastFinishPos?: number }>,
    riderCount = MAX_ROOM_PLAYERS
  ): Record<string, number> {
    const totalSlots = Math.max(1, Math.min(MAX_ROOM_PLAYERS, riderCount));
    const slots: Record<string, number> = {};
    const usedSlots = new Set<number>();

    const activePlayers = roster.filter((p) => !p.spectating).slice(0, totalSlots);

    // Pass 1: Returning racers start at the exact position they finished in the previous race (pos 1..100 -> slot 0..99)!
    const ranked = activePlayers
      .filter((p) => typeof p.lastFinishPos === "number" && p.lastFinishPos >= 1)
      .sort((a, b) => (a.lastFinishPos! - b.lastFinishPos!) || (a.id - b.id));

    for (const p of ranked) {
      const desired = Math.max(0, Math.min(totalSlots - 1, Math.round(p.lastFinishPos!) - 1));
      let chosen = desired;
      if (usedSlots.has(chosen)) {
        for (let d = 1; d < totalSlots; d++) {
          if (desired + d < totalSlots && !usedSlots.has(desired + d)) {
            chosen = desired + d;
            break;
          }
          if (desired - d >= 0 && !usedSlots.has(desired - d)) {
            chosen = desired - d;
            break;
          }
        }
      }
      slots[String(p.id)] = chosen;
      usedSlots.add(chosen);
    }

    // Pass 2: First-race joiners / newly promoted spectators start in unoccupied mid-pack slots near 48..
    const anchor = Math.min(totalSlots - 1, 48);
    for (const p of activePlayers) {
      if (slots[String(p.id)] !== undefined) continue;
      let chosen = anchor;
      if (usedSlots.has(chosen)) {
        for (let d = 1; d < totalSlots; d++) {
          if (anchor + d < totalSlots && !usedSlots.has(anchor + d)) {
            chosen = anchor + d;
            break;
          }
          if (anchor - d >= 0 && !usedSlots.has(anchor - d)) {
            chosen = anchor - d;
            break;
          }
        }
      }
      slots[String(p.id)] = chosen;
      usedSlots.add(chosen);
    }

    return slots;
  }

  private sendJSON(ws: WebSocket, obj: Record<string, unknown>): void {
    try {
      ws.send(JSON.stringify(obj));
    } catch {
      // Broken socket handled by webSocketClose.
    }
  }

  private broadcast(obj: Record<string, unknown>, excludePeerId = -1): void {
    const text = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (!att || att.peerId <= 0 || att.peerId === excludePeerId) continue;
      try {
        ws.send(text);
      } catch {
        // Ignore broken socket.
      }
    }
  }

  private findSocketByPeerId(peerId: number): WebSocket | null {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (att && att.peerId === peerId) return ws;
    }
    return null;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      const crown = this.getCrownState();
      return Response.json({
        meta: this.getMeta(),
        crown,
        players: this.getRoster(),
      });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ peerId: 0, name: "", isHost: false, spectating: false } satisfies PeerAttachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string") return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(message);
    } catch {
      return;
    }
    const type = String(msg.type || "");
    const att = (ws.deserializeAttachment() as PeerAttachment | null) || {
      peerId: 0,
      name: "",
      isHost: false,
      spectating: false,
    };

    if (type === "join_auto") {
      const clientProto = Number(msg.proto || 1);
      // Evict any lingering sockets from older protocol versions so stale tabs never send incompatible snapshots
      if (clientProto >= 3) {
        let evictedAny = false;
        for (const oldWs of this.ctx.getWebSockets()) {
          if (oldWs === ws) continue;
          const oldAtt = oldWs.deserializeAttachment() as PeerAttachment | null;
          if (oldAtt && oldAtt.peerId > 0 && (oldAtt.proto || 1) < clientProto) {
            oldWs.serializeAttachment({ peerId: 0, name: "", isHost: false, spectating: false, proto: 0 });
            try { oldWs.close(4001, "Protocol upgraded"); } catch {}
            evictedAny = true;
          }
        }
        if (evictedAny && this.getRoster().length === 0) {
          this.clearMeta();
        }
      }

      const code =
        String(msg.room || "GLOBAL")
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, 8) || "GLOBAL";
      const maxPlayers = Math.max(2, Math.min(MAX_ROOM_PLAYERS, Number(msg.max_players) || 100));
      let meta = this.getMeta();
      const active = this.getRoster();
      const name = this.pickUniquePlayerName(msg.name, active);

      const sess = this.resolveSessionForSocket(msg.session_id, ws);

      if (!meta || active.length === 0) {
        // First player initializes the continuous instance as Host.
        const track = Number.isInteger(msg.track) ? Number(msg.track) : 6; // CoastalRidge default
        meta = {
          code,
          track,
          maxPlayers,
          nextPeerId: 2,
          hostId: 1,
          phase: "intermission",
          round: 1,
          continuous: true,
          riderCount: Math.max(20, Math.min(MAX_ROOM_PLAYERS, Number(msg.rider_count) || 100)),
          slotsJson: JSON.stringify({ "1": 48 }),
        };
        this.saveMeta(meta);
        ws.serializeAttachment({
          peerId: 1,
          sessionId: sess.sessionId,
          name,
          isHost: true,
          spectating: false,
          wins: sess.wins,
          firstReachedMs: sess.firstReachedMs,
          proto: clientProto,
        } satisfies PeerAttachment);
        const roster = this.getRoster();
        const crown = this.getCrownState();
        this.sendJSON(ws, {
          type: "joined",
          room: code,
          peer_id: 1,
          your_name: name,
          your_session_id: sess.sessionId,
          is_host: true,
          host_id: 1,
          track: meta.track,
          max_players: meta.maxPlayers,
          rider_count: meta.riderCount,
          phase: meta.phase,
          round: meta.round,
          continuous: true,
          spectating: false,
          slots: { "1": 48 },
          crown_peer_id: crown.crownPeerId,
          crown_wins: crown.crownWins,
          players: roster,
        });
        return;
      }

      if (active.length >= meta.maxPlayers) {
        this.sendJSON(ws, {
          type: "room_full",
          room: meta.code,
          max_players: meta.maxPlayers,
          message: `Room ${meta.code} is full (${meta.maxPlayers})`,
        });
        return;
      }

      const peerId = meta.nextPeerId;
      meta.nextPeerId += 1;
      meta.riderCount = Math.max(MAX_ROOM_PLAYERS, meta.riderCount || MAX_ROOM_PLAYERS);
      // Any non-host joining mid-session spectates until the next authoritative start_race promotes everyone atomically!
      const isSpectating = true;
      this.saveMeta(meta);
      ws.serializeAttachment({
        peerId,
        sessionId: sess.sessionId,
        name,
        isHost: false,
        spectating: isSpectating,
        wins: sess.wins,
        firstReachedMs: sess.firstReachedMs,
        proto: clientProto,
      } satisfies PeerAttachment);
      const updatedRoster = this.getRoster();
      const crown = this.getCrownState();
      let slots: Record<string, number> = {};
      try {
        slots = JSON.parse(meta.slotsJson || "{}");
      } catch {
        slots = {};
      }
      this.sendJSON(ws, {
        type: "joined",
        room: meta.code,
        peer_id: peerId,
        your_name: name,
        your_session_id: sess.sessionId,
        is_host: false,
        host_id: meta.hostId,
        track: meta.track,
        max_players: meta.maxPlayers,
        phase: meta.phase,
        round: meta.round,
        continuous: meta.continuous,
        spectating: isSpectating,
        rider_count: meta.riderCount,
        slots,
        crown_peer_id: crown.crownPeerId,
        crown_wins: crown.crownWins,
        players: updatedRoster,
      });
      this.broadcast(
        {
          type: "peer_joined",
          peer_id: peerId,
          name,
          spectating: isSpectating,
          crown_peer_id: crown.crownPeerId,
          crown_wins: crown.crownWins,
          players: updatedRoster,
        },
        peerId
      );
      return;
    }

    if (type === "create") {
      const existing = this.getMeta();
      const activeSockets = this.getRoster();
      if (existing && activeSockets.length > 0) {
        this.sendJSON(ws, { type: "error", message: `Room ${existing.code} already exists` });
        return;
      }
      const code =
        String(msg.room || "RACE")
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, 8) || "RACE";
      const name = String(msg.name || "HOST").slice(0, 18);
      const track = Number.isInteger(msg.track) ? Number(msg.track) : 0;
      const maxPlayers = Math.max(2, Math.min(MAX_ROOM_PLAYERS, Number(msg.max_players) || 100));
      const meta: RoomMeta = {
        code,
        track,
        maxPlayers,
        nextPeerId: 2,
        hostId: 1,
        phase: "lobby",
        round: 1,
        continuous: Boolean(msg.continuous),
        riderCount: 100,
        slotsJson: "{}",
      };
      this.saveMeta(meta);
      ws.serializeAttachment({ peerId: 1, name, isHost: true, spectating: false } satisfies PeerAttachment);
      this.sendJSON(ws, {
        type: "joined",
        room: code,
        peer_id: 1,
        is_host: true,
        host_id: 1,
        track,
        max_players: maxPlayers,
        phase: meta.phase,
        round: meta.round,
        continuous: meta.continuous,
        spectating: false,
        players: this.getRoster(),
      });
    } else if (type === "join") {
      const meta = this.getMeta();
      const roster = this.getRoster();
      if (!meta || roster.length === 0) {
        this.sendJSON(ws, { type: "error", message: "Room not found" });
        return;
      }
      if (roster.length >= meta.maxPlayers) {
        this.sendJSON(ws, { type: "error", message: `Room ${meta.code} is full (${meta.maxPlayers})` });
        return;
      }
      const peerId = meta.nextPeerId;
      meta.nextPeerId += 1;
      meta.riderCount = Math.max(MAX_ROOM_PLAYERS, meta.riderCount || MAX_ROOM_PLAYERS);
      const isSpectating = meta.phase === "racing";
      this.saveMeta(meta);
      const name = String(msg.name || `RIDER${peerId}`).slice(0, 18);
      ws.serializeAttachment({ peerId, name, isHost: false, spectating: isSpectating } satisfies PeerAttachment);
      const updatedRoster = this.getRoster();
      let slots: Record<string, number> = {};
      try {
        slots = JSON.parse(meta.slotsJson || "{}");
      } catch {
        slots = {};
      }
      this.sendJSON(ws, {
        type: "joined",
        room: meta.code,
        peer_id: peerId,
        is_host: false,
        host_id: meta.hostId,
        track: meta.track,
        max_players: meta.maxPlayers,
        phase: meta.phase,
        round: meta.round,
        continuous: meta.continuous,
        spectating: isSpectating,
        rider_count: meta.riderCount,
        slots,
        players: updatedRoster,
      });
      this.broadcast(
        { type: "peer_joined", peer_id: peerId, name, spectating: isSpectating, players: updatedRoster },
        peerId
      );
    } else if (type === "signal") {
      if (att.peerId <= 0) return;
      const targetId = Number(msg.to);
      const targetWs = this.findSocketByPeerId(targetId);
      if (!targetWs) return;
      this.sendJSON(targetWs, {
        type: "signal",
        from: att.peerId,
        sdp_type: msg.sdp_type || "",
        sdp: msg.sdp || "",
        media: msg.media || "",
        index: msg.index ?? 0,
        candidate: msg.candidate || "",
      });
    } else if (type === "relay") {
      if (att.peerId <= 0) return;
      const targetId = Number(msg.to || 0);
      const targetList = Array.isArray(msg.to_list) ? (msg.to_list as unknown[]).map((v) => Number(v)) : null;
      const out = { type: "relay", from: att.peerId, payload: msg.payload };
      if (targetList && targetList.length > 0) {
        const text = JSON.stringify(out);
        const targetSet = new Set(targetList);
        for (const clientWs of this.ctx.getWebSockets()) {
          const cAtt = clientWs.deserializeAttachment() as PeerAttachment | null;
          if (!cAtt || cAtt.peerId <= 0 || cAtt.peerId === att.peerId || !targetSet.has(cAtt.peerId)) continue;
          try {
            clientWs.send(text);
          } catch {}
        }
      } else if (targetId > 0) {
        const targetWs = this.findSocketByPeerId(targetId);
        if (targetWs) this.sendJSON(targetWs, out);
      } else {
        this.broadcast(out, att.peerId);
      }
    } else if (type === "lobby_update") {
      const meta = this.getMeta();
      if (!meta || !att.isHost) return;
      if (Number.isInteger(msg.track)) {
        meta.track = Number(msg.track);
        this.saveMeta(meta);
      }
      this.broadcast({ type: "lobby_update", track: meta.track, players: this.getRoster() });
    } else if (type === "start_race") {
      const meta = this.getMeta();
      if (!meta || !att.isHost) return;
      this.promoteAllSpectators();
      if (Number.isInteger(msg.track)) {
        meta.track = Number(msg.track);
      }
      const roster = this.getRoster();
      const riderCount = Math.min(MAX_ROOM_PLAYERS, Math.max(100, roster.length, Number(msg.rider_count) || meta.riderCount || 100));
      const providedSlots = msg.slots && typeof msg.slots === "object" ? (msg.slots as Record<string, number>) : {};
      const slots = Object.keys(providedSlots).length > 0 ? providedSlots : this.buildSlotsForRoster(roster, riderCount);
      meta.phase = "racing";
      meta.riderCount = riderCount;
      meta.slotsJson = JSON.stringify(slots);
      this.saveMeta(meta);
      const crown = this.getCrownState();
      this.broadcast({
        type: "start_race",
        track: meta.track,
        round: meta.round,
        rider_count: riderCount,
        slots,
        crown_peer_id: crown.crownPeerId,
        crown_wins: crown.crownWins,
        players: roster,
      });
    } else if (type === "race_ended") {
      const meta = this.getMeta();
      if (!meta || !att.isHost) return;
      // Guard against duplicate race_ended messages in the same round
      if (meta.phase === "racing") {
        const winnerPeerId = Number(msg.winner_peer_id || 0);
        if (winnerPeerId > 0) {
          this.recordWinForPeer(winnerPeerId, meta.round);
        }
        // Persist every active racer's finishing position (1..100) so it becomes their exact starting position next race!
        const finishMap =
          msg.finish_positions && typeof msg.finish_positions === "object"
            ? (msg.finish_positions as Record<string, unknown>)
            : null;
        if (finishMap) {
          for (const clientWs of this.ctx.getWebSockets()) {
            const cAtt = clientWs.deserializeAttachment() as PeerAttachment | null;
            if (!cAtt || cAtt.peerId <= 0 || cAtt.spectating) continue;
            const rawPos = Number(finishMap[String(cAtt.peerId)]);
            if (Number.isFinite(rawPos) && rawPos >= 1) {
              cAtt.lastFinishPos = Math.max(1, Math.min(MAX_ROOM_PLAYERS, Math.round(rawPos)));
              clientWs.serializeAttachment(cAtt);
            }
          }
        }
      }
      this.promoteAllSpectators();
      meta.phase = "intermission";
      meta.round += 1;
      meta.track = nextRotationTrack(meta.track);
      const roster = this.getRoster();
      const crown = this.getCrownState();
      const riderCount = Math.min(MAX_ROOM_PLAYERS, Math.max(meta.riderCount || 100, roster.length));
      const slots = this.buildSlotsForRoster(roster, riderCount);
      meta.riderCount = riderCount;
      meta.slotsJson = JSON.stringify(slots);
      this.saveMeta(meta);
      this.broadcast({
        type: "next_round",
        track: meta.track,
        round: meta.round,
        rider_count: riderCount,
        slots,
        crown_peer_id: crown.crownPeerId,
        crown_wins: crown.crownWins,
        players: roster,
      });
    } else if (type === "rename") {
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (!att || att.peerId <= 0) return;
      const clean = String(msg.name || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9 _-]/g, "")
        .slice(0, 14);
      if (!clean) return;
      att.name = clean;
      ws.serializeAttachment(att);
      this.broadcast({
        type: "peer_renamed",
        peer_id: att.peerId,
        name: clean,
        players: this.getRoster(),
      });
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  private handleDisconnect(ws: WebSocket): void {
    const att = ws.deserializeAttachment() as PeerAttachment | null;
    if (!att || att.peerId <= 0) return;
    ws.serializeAttachment({ peerId: 0, name: "", isHost: false, spectating: false } satisfies PeerAttachment);
    const meta = this.getMeta();
    const remaining = this.getRoster();
    if (!meta || remaining.length === 0) {
      this.clearMeta();
      return;
    }
    if (att.isHost) {
      if (meta.continuous) {
        // Auto-promote the oldest remaining connected player to Host so the continuous instance never dies.
        const newHostId = remaining[0].id;
        const newHostWs = this.findSocketByPeerId(newHostId);
        if (newHostWs) {
          const newAtt = newHostWs.deserializeAttachment() as PeerAttachment;
          newAtt.isHost = true;
          newAtt.spectating = false;
          newHostWs.serializeAttachment(newAtt);
        }
        this.promoteAllSpectators();
        meta.hostId = newHostId;
        meta.phase = "intermission";
        meta.round += 1;
        const nextRoster = this.getRoster();
        const crown = this.getCrownState();
        const slots = this.buildSlotsForRoster(nextRoster);
        meta.slotsJson = JSON.stringify(slots);
        this.saveMeta(meta);
        this.broadcast({
          type: "host_migrated",
          host_id: newHostId,
          track: meta.track,
          round: meta.round,
          rider_count: Math.min(MAX_ROOM_PLAYERS, Math.max(meta.riderCount || 100, nextRoster.length)),
          slots,
          crown_peer_id: crown.crownPeerId,
          crown_wins: crown.crownWins,
          players: nextRoster,
        });
      } else {
        this.broadcast({ type: "room_closed", reason: "Host disconnected" }, att.peerId);
        this.clearMeta();
      }
    } else {
      const crown = this.getCrownState();
      this.broadcast(
        {
          type: "peer_left",
          peer_id: att.peerId,
          crown_peer_id: crown.crownPeerId,
          crown_wins: crown.crownWins,
          players: remaining,
        },
        att.peerId
      );
    }
  }
}

async function generateIceServers(env: Env): Promise<Response> {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) {
    return Response.json(FALLBACK_ICE, {
      headers: { "Cache-Control": "no-store", "X-HyperBike-ICE": "stun-fallback" },
    });
  }
  try {
    const resp = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 3600 }),
      }
    );
    if (!resp.ok) {
      console.error(JSON.stringify({ event: "turn_fetch_failed", status: resp.status }));
      return Response.json(FALLBACK_ICE, {
        headers: { "Cache-Control": "no-store", "X-HyperBike-ICE": "stun-fallback" },
      });
    }
    const data = (await resp.json()) as { iceServers?: unknown };
    return Response.json(data, {
      headers: { "Cache-Control": "no-store", "X-HyperBike-ICE": "cloudflare-turn" },
    });
  } catch (err) {
    console.error(JSON.stringify({ event: "turn_fetch_error", error: String(err) }));
    return Response.json(FALLBACK_ICE, {
      headers: { "Cache-Control": "no-store", "X-HyperBike-ICE": "stun-fallback" },
    });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        maxPlayers: MAX_ROOM_PLAYERS,
        turnConfigured: Boolean(env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN),
      });
    }

    if (url.pathname === "/api/ice") {
      return generateIceServers(env);
    }

    if (url.pathname === "/signal") {
      const roomCode =
        (url.searchParams.get("room") || "GLOBAL")
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, 8) || "GLOBAL";
      const stub = env.RACE_ROOM.getByName(roomCode);
      return stub.fetch(request);
    }

    if (url.pathname === "/index.wasm") {
      const gzUrl = new URL("/index.wasm.gz", url.origin);
      const gzResp = await env.ASSETS.fetch(new Request(gzUrl.toString(), { method: "GET" }));
      if (!gzResp.ok || !gzResp.body) return gzResp;
      const accept = request.headers.get("Accept-Encoding") || "";
      if (accept.includes("gzip")) {
        return new Response(request.method === "HEAD" ? null : gzResp.body, {
          status: 200,
          encodeBody: "manual",
          headers: {
            "Content-Type": "application/wasm",
            "Content-Encoding": "gzip",
            "Vary": "Accept-Encoding",
            "Cache-Control": "public, max-age=0, must-revalidate",
            "Access-Control-Allow-Origin": "*",
            "X-Content-Type-Options": "nosniff",
          },
        } as ResponseInit);
      }
      const decompressed = gzResp.body.pipeThrough(new DecompressionStream("gzip"));
      return new Response(decompressed, {
        status: 200,
        headers: {
          "Content-Type": "application/wasm",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
