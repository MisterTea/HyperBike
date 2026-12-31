class_name NetplayManager
extends RefCounted

const MSG_INPUT := 1
const MSG_SNAPSHOT := 2
const INPUT_PACKET_SIZE := 7
const RIDER_SNAPSHOT_SIZE := 22
const SNAPSHOT_HEADER_SIZE := 7
const MAX_PLAYERS := 100
const MAX_RIDERS_PER_PACKET := 50

const BIT_X := 1 << 0
const BIT_Z := 1 << 1
const BIT_LEFT := 1 << 2
const BIT_RIGHT := 1 << 3
const BIT_UP := 1 << 4
const BIT_DOWN := 1 << 5

const EDGE_BOOST := 1 << 0
const EDGE_BAIL := 1 << 1
const EDGE_STUNT := 1 << 2

const FLAG_RAGDOLL := 1 << 0
const FLAG_BOOSTING := 1 << 1
const FLAG_REAR_CONTACT := 1 << 2
const FLAG_FRONT_CONTACT := 1 << 3
const FLAG_FINISHED := 1 << 4

const DEFAULT_ICE_CONFIG := {
    "iceServers": [
        {"urls": ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"]},
    ]
}

var ice_config: Dictionary = DEFAULT_ICE_CONFIG.duplicate(true)
var turn_enabled: bool = false

signal status_changed(text: String)
signal lobby_changed()
signal race_started(track_idx: int, rider_count: int, slots: Dictionary, players: Array)
signal spectate_started(track_idx: int, rider_count: int, slots: Dictionary, players: Array)
signal next_round_queued(track_idx: int, round_num: int, rider_count: int, slots: Dictionary, players: Array)
signal peer_left_race(gone_id: int)
signal host_migrated(new_host_id: int, is_me: bool, track_idx: int, round_num: int, rider_count: int, slots: Dictionary, players: Array)
signal input_received(peer_id: int, packet: Dictionary)
signal snapshot_received(snapshot: Dictionary)
signal disconnected(reason: String)

var ws := WebSocketPeer.new()
var rtc_multiplayer: WebRTCMultiplayerPeer
var rtc_connections: Dictionary = {} # remote_peer_id -> WebRTCPeerConnection
var rtc_ready_peers: Dictionary = {} # remote_peer_id -> bool

var signal_url: String = "ws://127.0.0.1:8080/signal"
var room_code: String = "GLOBAL"
var player_name: String = "PLAYER"
var peer_id: int = 0
var host_id: int = 1
var is_host: bool = false
var is_continuous: bool = false
var is_spectating: bool = false
var room_phase: String = "lobby"
var round_number: int = 1
var connected_to_room: bool = false
var players: Array[Dictionary] = []
var room_track: int = 0
var max_players: int = 20
var status_text: String = "Idle"
var _pending_action: Dictionary = {}
var _ws_was_open := false

func _init() -> void:
    signal_url = default_signal_url()

static func default_signal_url() -> String:
    if OS.has_feature("web") and ClassDB.class_exists("JavaScriptBridge"):
        var origin = JavaScriptBridge.eval("window.location.origin", true)
        if origin is String and not origin.is_empty():
            if origin.begins_with("https://"):
                return "wss://" + origin.substr(8) + "/signal"
            elif origin.begins_with("http://"):
                return "ws://" + origin.substr(7) + "/signal"
    return "ws://127.0.0.1:8080/signal"

static func default_ice_url() -> String:
    if OS.has_feature("web") and ClassDB.class_exists("JavaScriptBridge"):
        var origin = JavaScriptBridge.eval("window.location.origin", true)
        if origin is String and not origin.is_empty():
            return origin + "/api/ice"
    return "http://127.0.0.1:8080/api/ice"

func set_ice_config(cfg: Dictionary) -> void:
    if cfg.has("iceServers") and cfg.iceServers is Array and not cfg.iceServers.is_empty():
        ice_config = cfg.duplicate(true)
        turn_enabled = false
        for s in cfg.iceServers:
            if s is Dictionary and s.has("credential"):
                turn_enabled = true
                break
        lobby_changed.emit()

func is_active() -> bool:
    return connected_to_room and peer_id > 0

func join_continuous(url: String, code: String, pname: String, track_idx: int = 6, max_p: int = 100) -> void:
    close()
    signal_url = url.strip_edges()
    room_code = code.strip_edges().to_upper()
    if room_code.is_empty(): room_code = "GLOBAL"
    player_name = pname.strip_edges()
    room_track = track_idx
    max_players = clampi(max_p, 2, MAX_PLAYERS)
    is_continuous = true
    _pending_action = {
        "type": "join_auto", "room": room_code, "name": player_name,
        "track": room_track, "max_players": max_players,
    }
    _connect_ws()

func host_room(url: String, code: String, pname: String, track_idx: int, max_p: int = 20) -> void:
    close()
    signal_url = url.strip_edges()
    room_code = code.strip_edges().to_upper()
    player_name = pname.strip_edges()
    room_track = track_idx
    max_players = clampi(max_p, 2, MAX_PLAYERS)
    _pending_action = {
        "type": "create", "room": room_code, "name": player_name,
        "track": room_track, "max_players": max_players,
    }
    _connect_ws()

func join_room(url: String, code: String, pname: String) -> void:
    close()
    signal_url = url.strip_edges()
    room_code = code.strip_edges().to_upper()
    player_name = pname.strip_edges()
    _pending_action = {"type": "join", "room": room_code, "name": player_name}
    _connect_ws()

func _connect_ws() -> void:
    ws = WebSocketPeer.new()
    _ws_was_open = false
    var target_url := signal_url
    if not room_code.is_empty() and not target_url.contains("room="):
        target_url += ("&" if target_url.contains("?") else "?") + "room=" + room_code
    _set_status("Connecting to " + target_url + "...")
    var err := ws.connect_to_url(target_url)
    if err != OK:
        _set_status("Signaling connect error: %d" % err)

func close() -> void:
    if ws.get_ready_state() != WebSocketPeer.STATE_CLOSED:
        ws.close()
    if rtc_multiplayer != null:
        rtc_multiplayer.close()
        rtc_multiplayer = null
    for conn in rtc_connections.values():
        if conn is WebRTCPeerConnection:
            conn.close()
    rtc_connections.clear()
    rtc_ready_peers.clear()
    peer_id = 0
    is_host = false
    is_continuous = false
    is_spectating = false
    room_phase = "lobby"
    round_number = 1
    connected_to_room = false
    players.clear()
    _pending_action.clear()
    _ws_was_open = false
    _set_status("Idle")

func _set_status(text: String) -> void:
    status_text = text
    status_changed.emit(text)

func send_lobby_track(track_idx: int) -> void:
    if not is_host or not connected_to_room: return
    room_track = track_idx
    _send_ws({"type": "lobby_update", "track": track_idx})

func send_start_race(track_idx: int, rider_count: int, slots: Dictionary) -> void:
    if not is_host or not connected_to_room: return
    room_track = track_idx
    _send_ws({
        "type": "start_race",
        "track": track_idx,
        "rider_count": rider_count,
        "slots": slots,
    })

func send_race_ended() -> void:
    if not is_host or not connected_to_room: return
    _send_ws({"type": "race_ended"})

func poll() -> void:
    ws.poll()
    var state := ws.get_ready_state()
    if state == WebSocketPeer.STATE_OPEN:
        if not _ws_was_open:
            _ws_was_open = true
            if not _pending_action.is_empty():
                _send_ws(_pending_action)
                _pending_action.clear()
        while ws.get_available_packet_count() > 0:
            var raw := ws.get_packet().get_string_from_utf8()
            _handle_ws_message(raw)
    elif state == WebSocketPeer.STATE_CLOSED and _ws_was_open:
        _ws_was_open = false
        connected_to_room = false
        _set_status("Disconnected from signaling server")
        disconnected.emit("Signaling disconnected")

    if rtc_multiplayer != null:
        rtc_multiplayer.poll()
        for remote_id in rtc_connections.keys():
            var conn: WebRTCPeerConnection = rtc_connections[remote_id]
            conn.poll()
            var is_open := conn.get_connection_state() == WebRTCPeerConnection.STATE_CONNECTED
            if bool(rtc_ready_peers.get(remote_id, false)) != is_open:
                rtc_ready_peers[remote_id] = is_open
                lobby_changed.emit()
        while rtc_multiplayer.get_available_packet_count() > 0:
            var sender := rtc_multiplayer.get_packet_peer()
            var pkt := rtc_multiplayer.get_packet()
            _handle_rtc_packet(sender, pkt)

func send_client_input(tick: int, held_mask: int, edge_mask: int) -> void:
    if is_host or rtc_multiplayer == null or not is_active(): return
    if not bool(rtc_ready_peers.get(host_id, false)): return
    rtc_multiplayer.set_transfer_mode(MultiplayerPeer.TRANSFER_MODE_UNRELIABLE)
    rtc_multiplayer.set_target_peer(host_id)
    rtc_multiplayer.put_packet(encode_input_packet(tick, held_mask, edge_mask, peer_id))

func broadcast_snapshot(tick: int, riders_data: Array, race_finished: bool) -> void:
    if not is_host or rtc_multiplayer == null or not is_active(): return
    var packets := encode_snapshot_chunks(tick, riders_data, race_finished)
    rtc_multiplayer.set_transfer_mode(MultiplayerPeer.TRANSFER_MODE_UNRELIABLE)
    for remote_id in rtc_ready_peers.keys():
        if bool(rtc_ready_peers[remote_id]):
            rtc_multiplayer.set_target_peer(int(remote_id))
            for pkt in packets:
                rtc_multiplayer.put_packet(pkt)

func _send_ws(obj: Dictionary) -> void:
    if ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
        ws.send_text(JSON.stringify(obj))

func _handle_ws_message(raw: String) -> void:
    var parsed = JSON.parse_string(raw)
    if parsed is not Dictionary: return
    var msg: Dictionary = parsed
    match str(msg.get("type", "")):
        "joined":
            room_code = str(msg.get("room", room_code))
            peer_id = int(msg.get("peer_id", 0))
            host_id = int(msg.get("host_id", 1))
            is_host = bool(msg.get("is_host", false))
            is_continuous = bool(msg.get("continuous", is_continuous))
            is_spectating = bool(msg.get("spectating", false))
            room_phase = str(msg.get("phase", "lobby"))
            round_number = int(msg.get("round", 1))
            room_track = int(msg.get("track", room_track))
            connected_to_room = true
            _update_players(msg.get("players", []))
            _init_rtc_peer()
            if not is_host:
                _create_rtc_connection(host_id, false)
            var role_lbl := "HOST" if is_host else ("SPECTATING" if is_spectating else "CLIENT")
            _set_status("Room %s (%s, %d/%d)" % [room_code, role_lbl, players.size(), max_players])
            lobby_changed.emit()
            if is_spectating:
                var rcount := int(msg.get("rider_count", 20))
                var slots: Dictionary = msg.get("slots", {})
                spectate_started.emit(room_track, rcount, slots, players)
        "peer_joined":
            _update_players(msg.get("players", []))
            var new_id := int(msg.get("peer_id", 0))
            if is_host and new_id > 0 and new_id != peer_id:
                _create_rtc_connection(new_id, true)
            _set_status("Room %s: %d/%d riders" % [room_code, players.size(), max_players])
            lobby_changed.emit()
        "peer_left":
            var gone_id := int(msg.get("peer_id", 0))
            if rtc_connections.has(gone_id):
                rtc_connections[gone_id].close()
                rtc_connections.erase(gone_id)
                rtc_ready_peers.erase(gone_id)
            _update_players(msg.get("players", []))
            peer_left_race.emit(gone_id)
            lobby_changed.emit()
        "signal":
            _handle_rtc_signal(msg)
        "lobby_update":
            room_track = int(msg.get("track", room_track))
            _update_players(msg.get("players", []))
            lobby_changed.emit()
        "start_race":
            room_phase = "racing"
            is_spectating = false
            room_track = int(msg.get("track", room_track))
            round_number = int(msg.get("round", round_number))
            var rcount := int(msg.get("rider_count", 20))
            var slots: Dictionary = msg.get("slots", {})
            _update_players(msg.get("players", []))
            race_started.emit(room_track, rcount, slots, players)
        "next_round":
            room_phase = "intermission"
            is_spectating = false
            room_track = int(msg.get("track", room_track))
            round_number = int(msg.get("round", round_number + 1))
            var rcount := int(msg.get("rider_count", 20))
            var slots: Dictionary = msg.get("slots", {})
            _update_players(msg.get("players", []))
            next_round_queued.emit(room_track, round_number, rcount, slots, players)
        "host_migrated":
            host_id = int(msg.get("host_id", 1))
            is_host = (peer_id == host_id)
            is_spectating = false
            room_phase = "intermission"
            room_track = int(msg.get("track", room_track))
            round_number = int(msg.get("round", round_number + 1))
            var rcount := int(msg.get("rider_count", 20))
            var slots: Dictionary = msg.get("slots", {})
            _update_players(msg.get("players", []))
            # Rebuild star WebRTC topology around the new host.
            if rtc_multiplayer != null:
                rtc_multiplayer.close()
                rtc_multiplayer = null
            for conn in rtc_connections.values():
                if conn is WebRTCPeerConnection:
                    conn.close()
            rtc_connections.clear()
            rtc_ready_peers.clear()
            _init_rtc_peer()
            if is_host:
                for p in players:
                    if int(p.id) != peer_id:
                        _create_rtc_connection(int(p.id), true)
            else:
                _create_rtc_connection(host_id, false)
            _set_status("New Host #%d (Round %d)" % [host_id, round_number])
            host_migrated.emit(host_id, is_host, room_track, round_number, rcount, slots, players)
            lobby_changed.emit()
        "room_closed":
            var reason := str(msg.get("reason", "Room closed"))
            close()
            _set_status(reason)
            disconnected.emit(reason)
        "error":
            _set_status("Error: " + str(msg.get("message", "Unknown")))

func _update_players(raw_list: Array) -> void:
    players.clear()
    for p in raw_list:
        if p is Dictionary:
            players.append({
                "id": int(p.get("id", 0)),
                "name": str(p.get("name", "RIDER")),
                "spectating": bool(p.get("spectating", false)),
            })

func _init_rtc_peer() -> void:
    # Browser Web exports provide native WebRTC directly; desktop requires an optional webrtc-native GDExtension.
    if not OS.has_feature("web"):
        return
    if not ClassDB.class_exists("WebRTCMultiplayerPeer") or not ClassDB.class_exists("WebRTCPeerConnection"):
        return
    rtc_multiplayer = WebRTCMultiplayerPeer.new()
    if is_host:
        rtc_multiplayer.create_server()
    else:
        rtc_multiplayer.create_client(peer_id)

func _create_rtc_connection(remote_id: int, create_offer: bool) -> void:
    if rtc_multiplayer == null: return
    var conn := WebRTCPeerConnection.new()
    if conn.initialize(ice_config) != OK:
        _set_status("WebRTC unavailable on this build (use Web export)")
        return
    conn.session_description_created.connect(func(sdp_type: String, sdp: String):
        conn.set_local_description(sdp_type, sdp)
        _send_ws({"type": "signal", "to": remote_id, "sdp_type": sdp_type, "sdp": sdp})
    )
    conn.ice_candidate_created.connect(func(media: String, index: int, candidate: String):
        _send_ws({"type": "signal", "to": remote_id, "media": media, "index": index, "candidate": candidate})
    )
    rtc_connections[remote_id] = conn
    rtc_ready_peers[remote_id] = false
    rtc_multiplayer.add_peer(conn, remote_id)
    if create_offer:
        conn.create_offer()

func _handle_rtc_signal(msg: Dictionary) -> void:
    var from_id := int(msg.get("from", 0))
    if not rtc_connections.has(from_id):
        if not is_host and from_id == host_id:
            _create_rtc_connection(host_id, false)
        else:
            return
    var conn: WebRTCPeerConnection = rtc_connections[from_id]
    var sdp_type := str(msg.get("sdp_type", ""))
    if not sdp_type.is_empty():
        conn.set_remote_description(sdp_type, str(msg.get("sdp", "")))
    elif not str(msg.get("candidate", "")).is_empty():
        conn.add_ice_candidate(str(msg.get("media", "")), int(msg.get("index", 0)), str(msg.get("candidate", "")))

func _handle_rtc_packet(sender: int, data: PackedByteArray) -> void:
    if data.is_empty(): return
    match data[0]:
        MSG_INPUT:
            var parsed := decode_input_packet(data)
            if not parsed.is_empty():
                input_received.emit(sender if sender > 0 else int(parsed.peer_id), parsed)
        MSG_SNAPSHOT:
            var snap := decode_snapshot_packet(data)
            if not snap.is_empty():
                snapshot_received.emit(snap)

# --- Compact Binary Packet Codecs (Low-Bandwidth 16-25 Player Netcode) ---
static func encode_input_packet(tick: int, held_mask: int, edge_mask: int, pid: int) -> PackedByteArray:
    var buf := StreamPeerBuffer.new()
    buf.put_u8(MSG_INPUT)
    buf.put_u16(tick & 0xFFFF)
    buf.put_u8(held_mask & 0xFF)
    buf.put_u8(edge_mask & 0xFF)
    buf.put_u16(pid & 0xFFFF)
    return buf.data_array

static func decode_input_packet(data: PackedByteArray) -> Dictionary:
    if data.size() < INPUT_PACKET_SIZE or data[0] != MSG_INPUT:
        return {}
    var buf := StreamPeerBuffer.new()
    buf.data_array = data
    buf.get_u8()
    return {
        "tick": buf.get_u16(),
        "held": buf.get_u8(),
        "edges": buf.get_u8(),
        "peer_id": buf.get_u16(),
    }

static func encode_snapshot_chunks(tick: int, riders_data: Array, race_finished: bool) -> Array[PackedByteArray]:
    var total := mini(MAX_PLAYERS, riders_data.size())
    var packets: Array[PackedByteArray] = []
    var start := 0
    while start < total or (total == 0 and start == 0):
        var chunk_count := mini(MAX_RIDERS_PER_PACKET, total - start)
        packets.append(encode_snapshot_packet(tick, riders_data, race_finished, start, chunk_count))
        start += chunk_count
        if total == 0: break
    return packets

static func encode_snapshot_packet(tick: int, riders_data: Array, race_finished: bool, start_index: int = 0, chunk_count: int = -1) -> PackedByteArray:
    var buf := StreamPeerBuffer.new()
    var total := mini(MAX_PLAYERS, riders_data.size())
    var count := mini(MAX_RIDERS_PER_PACKET, total - start_index) if chunk_count < 0 else mini(chunk_count, total - start_index)
    buf.put_u8(MSG_SNAPSHOT)
    buf.put_u16(tick & 0xFFFF)
    buf.put_u8(total)
    buf.put_u8(start_index)
    buf.put_u8(count)
    buf.put_u8(1 if race_finished else 0)
    for offset in count:
        var i := start_index + offset
        var r: Dictionary = riders_data[i]
        buf.put_32(int(round(float(r.x))))
        buf.put_16(clampi(int(round(float(r.y))), -32768, 32767))
        buf.put_16(clampi(int(round(float(r.angle) * 1000.0)), -32768, 32767))
        buf.put_u16(clampi(int(round(float(r.lane_pos) * 1000.0)), 0, 65535))
        buf.put_16(clampi(int(round(float(r.vx))), -32768, 32767))
        buf.put_16(clampi(int(round(float(r.vy))), -32768, 32767))
        buf.put_8(clampi(int(r.lap), -128, 127))
        var flags := 0
        if bool(r.get("ragdoll", false)): flags |= FLAG_RAGDOLL
        if bool(r.get("boosting", false)): flags |= FLAG_BOOSTING
        if bool(r.get("rear_contact", false)): flags |= FLAG_REAR_CONTACT
        if bool(r.get("front_contact", false)): flags |= FLAG_FRONT_CONTACT
        if bool(r.get("finished", false)): flags |= FLAG_FINISHED
        buf.put_u8(flags)
        buf.put_u16(clampi(int(r.get("boost", 0)), 0, 65535))
        buf.put_u8(clampi(int(r.get("rank", i + 1)), 0, 255))
        buf.put_u8(0)
        buf.put_16(clampi(int(round(float(r.get("wheel_rot", 0.0)) * 100.0)), -32768, 32767))
    return buf.data_array

static func decode_snapshot_packet(data: PackedByteArray) -> Dictionary:
    if data.size() < SNAPSHOT_HEADER_SIZE or data[0] != MSG_SNAPSHOT:
        return {}
    var buf := StreamPeerBuffer.new()
    buf.data_array = data
    buf.get_u8()
    var tick := buf.get_u16()
    var total := buf.get_u8()
    var start_index := buf.get_u8()
    var count := buf.get_u8()
    var header_flags := buf.get_u8()
    if data.size() < SNAPSHOT_HEADER_SIZE + count * RIDER_SNAPSHOT_SIZE:
        return {}
    var riders: Array[Dictionary] = []
    for i in count:
        var rx := float(buf.get_32())
        var ry := float(buf.get_16())
        var rang := float(buf.get_16()) / 1000.0
        var rlane := float(buf.get_u16()) / 1000.0
        var rvx := float(buf.get_16())
        var rvy := float(buf.get_16())
        var rlap := buf.get_8()
        var flags := buf.get_u8()
        var rboost := buf.get_u16()
        var rrank := buf.get_u8()
        buf.get_u8()
        var wrot := float(buf.get_16()) / 100.0
        riders.append({
            "slot": start_index + i,
            "x": rx, "y": ry, "angle": rang, "lane_pos": rlane,
            "vx": rvx, "vy": rvy, "lap": rlap,
            "ragdoll": (flags & FLAG_RAGDOLL) != 0,
            "boosting": (flags & FLAG_BOOSTING) != 0,
            "rear_contact": (flags & FLAG_REAR_CONTACT) != 0,
            "front_contact": (flags & FLAG_FRONT_CONTACT) != 0,
            "finished": (flags & FLAG_FINISHED) != 0,
            "boost": rboost, "rank": rrank, "wheel_rot": wrot,
        })
    return {
        "tick": tick,
        "total": total,
        "start_index": start_index,
        "race_finished": (header_flags & 1) != 0,
        "riders": riders,
    }
