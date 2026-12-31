import { ControlInput, NetPlayerInfo, RaceSnapshotRider } from "./types";

export interface NetCallbacks {
  onStatus: (text: string, online: boolean) => void;
  onJoined: (info: {
    peerId: number;
    isHost: boolean;
    hostId: number;
    track: number;
    phase: string;
    round: number;
    spectating: boolean;
    riderCount: number;
    slots: Record<string, number>;
    players: NetPlayerInfo[];
  }) => void;
  onPeerJoined: (peerId: number, name: string, spectating: boolean, players: NetPlayerInfo[]) => void;
  onPeerLeft: (peerId: number, players: NetPlayerInfo[]) => void;
  onStartRace: (track: number, round: number, riderCount: number, slots: Record<string, number>, players: NetPlayerInfo[]) => void;
  onNextRound: (track: number, round: number, riderCount: number, slots: Record<string, number>, players: NetPlayerInfo[]) => void;
  onHostMigrated: (hostId: number, track: number, round: number, riderCount: number, slots: Record<string, number>, players: NetPlayerInfo[]) => void;
  onRemoteInput: (peerId: number, input: ControlInput) => void;
  onSnapshot: (raceTime: number, riders: RaceSnapshotRider[], finishCountdown?: number) => void;
  onCrownUpdated?: (crownPeerId: number, crownWins: number) => void;
  onPeerRenamed?: (peerId: number, name: string, players: NetPlayerInfo[]) => void;
}

export class NetplayClient {
  private ws: WebSocket | null = null;
  private iceServers: RTCIceServer[] = [
    { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] },
  ];
  private iceReady: Promise<void> = Promise.resolve();
  private pcs = new Map<number, RTCPeerConnection>();
  private dcs = new Map<number, RTCDataChannel>();
  private cb: NetCallbacks;

  public peerId = 0;
  public hostId = 0;
  public isHost = false;
  public connected = false;
  public myName = "";
  public sessionId = "";
  public crownPeerId = 0;
  public crownWins = 0;
  public rttMs = 65;
  private pingIntervalId: number | null = null;
  public players: NetPlayerInfo[] = [];
  public roomCode = "GLOBAL";
  private baseRoomCode = "GLOBAL";
  private overflowIndex = 1;
  private overflowing = false;

  constructor(cb: NetCallbacks) {
    this.cb = cb;
    try {
      const existing = sessionStorage.getItem("hb_session_id");
      if (existing) {
        this.sessionId = existing;
      } else {
        this.sessionId = `sess_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
        sessionStorage.setItem("hb_session_id", this.sessionId);
      }
    } catch {
      this.sessionId = `sess_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    }
  }

  private async fetchIceServers(): Promise<void> {
    try {
      const resp = await fetch("/api/ice", { cache: "no-store" });
      if (resp.ok) {
        const data = (await resp.json()) as { iceServers?: RTCIceServer[] };
        if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          this.iceServers = data.iceServers;
        }
      }
    } catch {
      // Keep STUN fallback
    }
  }

  public async connect(explicitRoom?: string): Promise<void> {
    this.cb.onStatus("CONNECTING...", false);
    if (explicitRoom !== undefined) {
      const clean = explicitRoom.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
      this.baseRoomCode = clean || "GLOBAL";
      this.overflowIndex = 1;
    }
    this.roomCode =
      this.overflowIndex === 1 ? this.baseRoomCode : `${this.baseRoomCode.slice(0, 6)}${this.overflowIndex}`;
    this.overflowing = false;

    // Fetch Cloudflare Realtime TURN credentials in parallel so WebSocket room join is instant even with 10+ simultaneous tabs!
    this.iceReady = Promise.race([
      this.fetchIceServers(),
      new Promise<void>((r) => setTimeout(r, 1500)),
    ]);

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${proto}//${window.location.host}/signal?room=${encodeURIComponent(this.roomCode)}`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.sendWS({
          type: "join_auto",
          room: this.roomCode,
          name: this.myName,
          session_id: this.sessionId,
          max_players: 100,
          rider_count: 100,
          track: 6,
          proto: 4,
        });
        if (this.pingIntervalId !== null) window.clearInterval(this.pingIntervalId);
        this.pingIntervalId = window.setInterval(() => this.sendPingToHost(), 1000);
      };

      ws.onmessage = (ev) => {
        if (typeof ev.data !== "string") return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        this.handleWSMessage(msg);
      };

      ws.onclose = () => {
        this.connected = false;
        if (this.pingIntervalId !== null) {
          window.clearInterval(this.pingIntervalId);
          this.pingIntervalId = null;
        }
        this.closeAllPeers();
        if (!this.overflowing) {
          this.cb.onStatus("100 RIDERS", false);
        }
      };

      ws.onerror = () => {
        this.connected = false;
      };
    } catch {
      this.cb.onStatus("100 RIDERS", false);
    }
  }

  public sendRename(newName: string): void {
    const clean = newName.trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, "").slice(0, 14);
    if (!clean) return;
    this.myName = clean;
    this.sendWS({ type: "rename", name: clean });
  }

  private sendWS(obj: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  public getOpenRtcCount(): number {
    let n = 0;
    for (const dc of this.dcs.values()) {
      if (dc.readyState === "open") n++;
    }
    return n;
  }

  public sendStartRace(track: number, riderCount: number, slots: Record<string, number> = {}): void {
    if (!this.isHost) return;
    this.sendWS({ type: "start_race", track, rider_count: riderCount, slots });
  }

  public sendRaceEnded(winnerPeerId = 0, finishPositions: Record<string, number> = {}): void {
    if (!this.isHost) return;
    this.sendWS({
      type: "race_ended",
      winner_peer_id: winnerPeerId,
      finish_positions: finishPositions,
    });
  }

  private sendDirectOrRelay(targetPeerId: number, payload: Record<string, unknown>): void {
    const dc = this.dcs.get(targetPeerId);
    if (dc && dc.readyState === "open") {
      try {
        dc.send(JSON.stringify(payload));
        return;
      } catch {
        // Fall through to WS relay
      }
    }
    this.sendWS({ type: "relay", to: targetPeerId, payload });
  }

  public sendPingToHost(): void {
    if (this.isHost || !this.connected || this.hostId <= 0) return;
    this.sendDirectOrRelay(this.hostId, { t: "ping", ts: Math.round(performance.now()) });
  }

  public sendInputToHost(input: ControlInput): void {
    if (this.isHost || !this.connected || this.hostId <= 0) return;
    const payload = { t: "in", d: input };
    const dc = this.dcs.get(this.hostId);
    if (dc && dc.readyState === "open") {
      try {
        dc.send(JSON.stringify(payload));
        return;
      } catch {
        // Fall through to WS relay
      }
    }
    this.sendWS({ type: "relay", to: this.hostId, payload });
  }

  public broadcastSnapshot(raceTime: number, riders: RaceSnapshotRider[], finishCountdown = -1): void {
    if (!this.isHost || !this.connected || this.players.length <= 1) return;
    const payload = {
      t: "snap",
      rt: Math.round(raceTime * 100) / 100,
      fc: finishCountdown >= 0 ? Math.round(finishCountdown * 10) / 10 : -1,
      r: riders,
    };
    const serialized = JSON.stringify(payload);

    const relayTargets: number[] = [];
    for (const p of this.players) {
      if (p.id === this.peerId) continue;
      const dc = this.dcs.get(p.id);
      if (dc && dc.readyState === "open") {
        try {
          dc.send(serialized);
          continue;
        } catch {
          // Fall through
        }
      }
      relayTargets.push(p.id);
    }
    if (relayTargets.length > 0) {
      this.sendWS({ type: "relay", to_list: relayTargets, payload });
    }
  }

  private syncCrownFields(msg: Record<string, unknown>): void {
    if ("crown_peer_id" in msg || "crown_wins" in msg) {
      this.crownPeerId = Number(msg.crown_peer_id || 0);
      this.crownWins = Number(msg.crown_wins || 0);
      this.cb.onCrownUpdated?.(this.crownPeerId, this.crownWins);
    }
  }

  private handleWSMessage(msg: Record<string, unknown>): void {
    const type = String(msg.type || "");
    if (type === "room_full" || (type === "error" && String(msg.message || "").includes("is full"))) {
      // Automatically spill over beyond 100 players into GLOBAL2, GLOBAL3, ... so nobody ever hits a full room!
      if (this.overflowIndex < 20) {
        this.overflowing = true;
        this.overflowIndex += 1;
        try {
          this.ws?.close();
        } catch {}
        this.ws = null;
        void this.connect();
      }
      return;
    }
    if (type === "peer_renamed") {
      const pid = Number(msg.peer_id || 0);
      const newName = String(msg.name || "");
      this.players = (msg.players as NetPlayerInfo[]) || this.players;
      if (pid === this.peerId && newName) this.myName = newName;
      this.cb.onPeerRenamed?.(pid, newName, this.players);
      return;
    }
    if (type === "joined") {
      this.peerId = Number(msg.peer_id || 0);
      if (typeof msg.your_name === "string" && msg.your_name.length > 0) {
        this.myName = msg.your_name;
      }
      if (typeof msg.your_session_id === "string" && msg.your_session_id.length > 0) {
        this.sessionId = msg.your_session_id;
        try {
          sessionStorage.setItem("hb_session_id", this.sessionId);
        } catch {}
      }
      this.hostId = Number(msg.host_id || 1);
      this.isHost = Boolean(msg.is_host);
      this.players = (msg.players as NetPlayerInfo[]) || [];
      this.syncCrownFields(msg);
      this.updateLivePill();
      this.cb.onJoined({
        peerId: this.peerId,
        isHost: this.isHost,
        hostId: this.hostId,
        track: Number(msg.track || 0),
        phase: String(msg.phase || "intermission"),
        round: Number(msg.round || 1),
        spectating: Boolean(msg.spectating),
        riderCount: Number(msg.rider_count || 100),
        slots: (msg.slots as Record<string, number>) || {},
        players: this.players,
      });

      // If we joined as client while host is already active, also proactively initiate or wait; host initiates on peer_joined,
      // and if host_migrated or reconnect happens, ensure WebRTC is established.
    } else if (type === "peer_joined") {
      const pid = Number(msg.peer_id || 0);
      this.players = (msg.players as NetPlayerInfo[]) || this.players;
      this.syncCrownFields(msg);
      this.updateLivePill();
      this.cb.onPeerJoined(pid, String(msg.name || "RIDER"), Boolean(msg.spectating), this.players);
      if (this.isHost && pid > 0 && pid !== this.peerId) {
        this.initiateWebRTC(pid);
      }
    } else if (type === "peer_left") {
      const pid = Number(msg.peer_id || 0);
      this.players = (msg.players as NetPlayerInfo[]) || this.players;
      this.syncCrownFields(msg);
      this.closePeer(pid);
      this.updateLivePill();
      this.cb.onPeerLeft(pid, this.players);
    } else if (type === "start_race") {
      this.players = (msg.players as NetPlayerInfo[]) || this.players;
      this.syncCrownFields(msg);
      this.updateLivePill();
      this.cb.onStartRace(
        Number(msg.track || 0),
        Number(msg.round || 1),
        Number(msg.rider_count || 100),
        (msg.slots as Record<string, number>) || {},
        this.players
      );
    } else if (type === "next_round") {
      this.players = (msg.players as NetPlayerInfo[]) || this.players;
      this.syncCrownFields(msg);
      this.updateLivePill();
      this.cb.onNextRound(
        Number(msg.track || 0),
        Number(msg.round || 1),
        Number(msg.rider_count || 100),
        (msg.slots as Record<string, number>) || {},
        this.players
      );
    } else if (type === "host_migrated") {
      this.hostId = Number(msg.host_id || 0);
      this.isHost = this.hostId === this.peerId;
      this.players = (msg.players as NetPlayerInfo[]) || this.players;
      this.syncCrownFields(msg);
      this.closeAllPeers();
      if (this.isHost) {
        for (const p of this.players) {
          if (p.id !== this.peerId) this.initiateWebRTC(p.id);
        }
      }
      this.updateLivePill();
      this.cb.onHostMigrated(
        this.hostId,
        Number(msg.track || 0),
        Number(msg.round || 1),
        Number(msg.rider_count || 100),
        (msg.slots as Record<string, number>) || {},
        this.players
      );
    } else if (type === "signal") {
      this.handleRTCSignal(msg).catch(() => {});
    } else if (type === "relay") {
      const from = Number(msg.from || 0);
      const payload = msg.payload as Record<string, unknown> | undefined;
      if (payload) this.handleGamePayload(from, payload);
    }
  }

  private handleGamePayload(from: number, payload: Record<string, unknown>): void {
    if (payload.t === "in" && this.isHost) {
      this.cb.onRemoteInput(from, payload.d as ControlInput);
    } else if (payload.t === "snap" && !this.isHost) {
      this.cb.onSnapshot(
        Number(payload.rt || 0),
        (payload.r as RaceSnapshotRider[]) || [],
        typeof payload.fc === "number" ? payload.fc : -1
      );
    } else if (payload.t === "ping" && this.isHost && from > 0) {
      this.sendDirectOrRelay(from, { t: "pong", ts: payload.ts });
    } else if (payload.t === "pong" && !this.isHost) {
      const sent = Number(payload.ts || 0);
      if (sent > 0) {
        const sample = Math.max(4, Math.min(600, performance.now() - sent));
        this.rttMs = this.rttMs * 0.65 + sample * 0.35;
      }
    }
  }

  private createPeerConnection(remoteId: number): RTCPeerConnection {
    this.closePeer(remoteId);
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.pcs.set(remoteId, pc);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendWS({
          type: "signal",
          to: remoteId,
          candidate: ev.candidate.candidate,
          media: ev.candidate.sdpMid || "",
          index: ev.candidate.sdpMLineIndex ?? 0,
        });
      }
    };

    pc.ondatachannel = (ev) => {
      this.bindDataChannel(remoteId, ev.channel);
    };

    return pc;
  }

  private bindDataChannel(remoteId: number, dc: RTCDataChannel): void {
    this.dcs.set(remoteId, dc);
    dc.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      try {
        const payload = JSON.parse(ev.data) as Record<string, unknown>;
        this.handleGamePayload(remoteId, payload);
      } catch {
        // Ignore malformed
      }
    };
  }

  private async initiateWebRTC(remoteId: number): Promise<void> {
    try {
      await this.iceReady;
      if (!this.connected || !this.isHost) return;
      const pc = this.createPeerConnection(remoteId);
      const dc = pc.createDataChannel("hb", { ordered: false, maxRetransmits: 0 });
      this.bindDataChannel(remoteId, dc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendWS({
        type: "signal",
        to: remoteId,
        sdp_type: "offer",
        sdp: offer.sdp || "",
      });
    } catch {
      // WS relay covers transport
    }
  }

  private async handleRTCSignal(msg: Record<string, unknown>): Promise<void> {
    const from = Number(msg.from || 0);
    if (from <= 0) return;
    const sdpType = String(msg.sdp_type || "");
    const sdp = String(msg.sdp || "");
    const candidate = String(msg.candidate || "");

    let pc = this.pcs.get(from);
    if (sdpType === "offer") {
      await this.iceReady;
      pc = this.createPeerConnection(from);
      await pc.setRemoteDescription({ type: "offer", sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.sendWS({
        type: "signal",
        to: from,
        sdp_type: "answer",
        sdp: answer.sdp || "",
      });
    } else if (sdpType === "answer" && pc) {
      await pc.setRemoteDescription({ type: "answer", sdp });
    } else if (candidate && pc) {
      await pc.addIceCandidate({
        candidate,
        sdpMid: String(msg.media || ""),
        sdpMLineIndex: Number(msg.index ?? 0),
      });
    }
  }

  private closePeer(id: number): void {
    const dc = this.dcs.get(id);
    if (dc) {
      try { dc.close(); } catch {}
      this.dcs.delete(id);
    }
    const pc = this.pcs.get(id);
    if (pc) {
      try { pc.close(); } catch {}
      this.pcs.delete(id);
    }
  }

  private closeAllPeers(): void {
    for (const id of Array.from(this.pcs.keys())) {
      this.closePeer(id);
    }
  }

  private updateLivePill(): void {
    this.cb.onStatus("LIVE · 100 RIDERS", true);
  }
}
