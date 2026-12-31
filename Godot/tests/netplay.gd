extends SceneTree

func _initialize():
    call_deferred("run_checks")

func run_checks():
    # 1. Input packet binary codec round-trip (7 bytes).
    var held := NetplayManager.BIT_X | NetplayManager.BIT_DOWN | NetplayManager.BIT_LEFT
    var edges := NetplayManager.EDGE_BOOST | NetplayManager.EDGE_STUNT
    var in_pkt := NetplayManager.encode_input_packet(1234, held, edges, 17)
    assert(in_pkt.size() == NetplayManager.INPUT_PACKET_SIZE, "Input packet must be 7 bytes")
    var decoded_in := NetplayManager.decode_input_packet(in_pkt)
    assert(decoded_in.tick == 1234 and decoded_in.held == held and decoded_in.edges == edges and decoded_in.peer_id == 17,
        "Input packet must round-trip losslessly")

    # 2. 100-rider chunked snapshot binary codec round-trip (2 MTU-safe chunks of 50 riders).
    var riders_in: Array = []
    for i in 100:
        riders_in.append({
            "x": 1500.0 + i * 200.0,
            "y": 480.0 - (i % 20) * 3.0,
            "angle": -0.25 + (i % 20) * 0.02,
            "lane_pos": float(i % 5) + 0.125,
            "vx": 720.0 + (i % 20) * 10.0,
            "vy": -40.0 + (i % 20) * 2.0,
            "lap": i % 3,
            "ragdoll": i == 5,
            "boosting": i == 2,
            "rear_contact": true,
            "front_contact": i % 2 == 0,
            "finished": i == 0,
            "boost": 5000 + (i % 20) * 250,
            "rank": 100 - i,
            "wheel_rot": 1.75,
        })
    var chunks := NetplayManager.encode_snapshot_chunks(4500, riders_in, false)
    assert(chunks.size() == 2, "100 riders must split into 2 MTU-safe chunks of 50")
    assert(chunks[0].size() == 7 + 22 * 50 and chunks[1].size() == 7 + 22 * 50, "Each 50-rider chunk must be 1107 bytes (< 1200B MTU)")
    var snap0 := NetplayManager.decode_snapshot_packet(chunks[0])
    var snap1 := NetplayManager.decode_snapshot_packet(chunks[1])
    assert(snap0.tick == 4500 and snap0.total == 100 and snap0.start_index == 0 and snap0.riders.size() == 50)
    assert(snap1.tick == 4500 and snap1.total == 100 and snap1.start_index == 50 and snap1.riders.size() == 50)
    var r5: Dictionary = snap0.riders[5]
    assert(int(r5.slot) == 5 and is_equal_approx(float(r5.x), 2500.0) and r5.ragdoll and int(r5.rank) == 95, "Rider 5 fields must round-trip")
    var r99: Dictionary = snap1.riders[49]
    assert(int(r99.slot) == 99 and is_equal_approx(float(r99.x), 1500.0 + 99 * 200.0) and int(r99.rank) == 1, "Rider 99 fields must round-trip")
    var snap := snap0

    # Verify Cloudflare TURN ICE config detection.
    var np_ice := NetplayManager.new()
    assert(not np_ice.turn_enabled, "Default STUN config should not mark turn_enabled")
    np_ice.set_ice_config({"iceServers": [{"urls": ["turn:turn.cloudflare.com:3478"], "username": "u", "credential": "c"}]})
    assert(np_ice.turn_enabled, "TURN credentials must enable turn_enabled")

    # 3. Client snapshot application in game.gd.
    var game = load("res://main.tscn").instantiate()
    root.add_child(game)
    await process_frame
    game._on_main_menu_button("multiplayer")
    assert(game.menu_screen == game.MenuScreen.MULTIPLAYER, "Multiplayer button must open lobby")
    game.netplay.peer_id = 3
    game.mp_peer_slots = {1: 0, 3: 10}
    game.mp_is_client = true
    game.game_mode = game.GameMode.MULTIPLAYER
    game.load_track()
    game.apply_net_snapshot(snap)
    assert(is_equal_approx(game.x, 3500.0) and game.player_rank == 90, "Client must apply host snapshot to its assigned slot")
    assert(is_equal_approx(game.rivals[0].x, 1500.0), "Client must apply host snapshot to remote riders")

    # 4. Live 100-player (1 Host + 99 Clients) WebSocket signaling test against server.mjs.
    var server_path := ProjectSettings.globalize_path("res://web_server/server.mjs")
    var node_bin := "/opt/homebrew/bin/node" if FileAccess.file_exists("/opt/homebrew/bin/node") else "node"
    var port := 18765
    var pid := OS.create_process(node_bin, [server_path, "--port", str(port)])
    assert(pid > 0, "Signaling server must launch")
    await create_timer(0.9).timeout
    var url := "ws://127.0.0.1:%d/signal" % port
    var host := NetplayManager.new()
    host.host_room(url, "TEST100", "HOST", 0, 100)
    var clients: Array[NetplayManager] = []
    for t in 60:
        host.poll()
        if host.connected_to_room: break
        await create_timer(0.025).timeout
    if not (host.connected_to_room and host.is_host and host.peer_id == 1):
        OS.kill(pid)
        push_error("Host failed to create room TEST100: " + host.status_text)
        quit(1)
        return

    for i in 99:
        var c := NetplayManager.new()
        c.join_room(url, "TEST100", "P%d" % (i + 2))
        clients.append(c)
    for t in 160:
        host.poll()
        for c in clients: c.poll()
        if host.players.size() == 100: break
        await create_timer(0.025).timeout
    if host.players.size() != 100:
        OS.kill(pid)
        push_error("Room must hold 100 simultaneous players (Host + 99 Clients), got %d" % host.players.size())
        quit(1)
        return

    var started := [0]
    for c in clients:
        c.race_started.connect(func(_tr, _rc, _sl, _pl): started[0] += 1)
    host.send_start_race(6, 100, {"1": 0})
    for t in 120:
        host.poll()
        for c in clients: c.poll()
        if started[0] == 99: break
        await create_timer(0.025).timeout
    if started[0] != 99:
        OS.kill(pid)
        push_error("All 99 clients must receive start_race broadcast, got %d" % started[0])
        quit(1)
        return

    host.close()
    for c in clients: c.close()

    # 5. Continuous match lifecycle: auto-host, mid-race spectate, AI takeover on leave, spectator slotting, host migration.
    var c_host := NetplayManager.new()
    var c_active := NetplayManager.new()
    var c_late := NetplayManager.new()
    c_host.join_continuous(url, "GLOBAL", "ALPHA", 6, 100)
    for t in 60:
        c_host.poll()
        if c_host.connected_to_room: break
        await create_timer(0.025).timeout
    assert(c_host.is_host and c_host.is_continuous and not c_host.is_spectating, "First continuous player must become Host")

    c_active.join_continuous(url, "GLOBAL", "BRAVO", 6, 100)
    for t in 60:
        c_host.poll(); c_active.poll()
        if c_host.players.size() == 2: break
        await create_timer(0.025).timeout
    assert(not c_active.is_spectating, "Intermission joiner must enter as active player")

    c_host.send_start_race(6, 20, {"1": 0, "2": 1})
    for t in 40:
        c_host.poll(); c_active.poll()
        if c_host.room_phase == "racing" and c_active.room_phase == "racing": break
        await create_timer(0.025).timeout
    assert(c_host.room_phase == "racing", "Round 1 must enter racing phase")

    # Late joiner during active race must enter Spectate Mode.
    var spectate_fired := [false]
    c_late.spectate_started.connect(func(_tr, _rc, _sl, _pl): spectate_fired[0] = true)
    c_late.join_continuous(url, "GLOBAL", "CHARLIE", 6, 100)
    for t in 60:
        c_host.poll(); c_active.poll(); c_late.poll()
        if spectate_fired[0]: break
        await create_timer(0.025).timeout
    assert(c_late.is_spectating and spectate_fired[0], "Mid-race joiner must enter Spectate Mode")

    # Active human leaves mid-race -> Host swaps their slot back to AI.
    game.mp_peer_slots = {1: 0, 2: 1}
    game.mp_slot_to_peer = {0: 1, 1: 2}
    var left_id := [0]
    c_host.peer_left_race.connect(func(gid):
        left_id[0] = gid
        game._on_net_peer_left_race(gid)
    )
    c_active.close()
    for t in 60:
        c_host.poll(); c_late.poll()
        if left_id[0] == 2: break
        await create_timer(0.025).timeout
    assert(left_id[0] == 2 and not game.mp_slot_to_peer.has(1), "Disconnected human's slot must swap back to AI")

    # Round ends -> Spectator is promoted into next round replacing an AI.
    var next_round_seen := [0]
    c_late.next_round_queued.connect(func(_tr, rnum, _rc, slots, _pl):
        next_round_seen[0] = rnum
        assert(slots.has(str(c_late.peer_id)), "Promoted spectator must receive a human slot in next round")
    )
    c_host.send_race_ended()
    for t in 60:
        c_host.poll(); c_late.poll()
        if next_round_seen[0] == 2: break
        await create_timer(0.025).timeout
    assert(next_round_seen[0] == 2 and not c_late.is_spectating, "Spectator must be promoted for Round 2")

    # Host leaves -> remaining player is automatically promoted to Host.
    var migrated := [false]
    c_late.host_migrated.connect(func(_nh, is_me, _tr, _rn, _rc, _sl, _pl): migrated[0] = is_me)
    c_host.close()
    for t in 60:
        c_late.poll()
        if migrated[0]: break
        await create_timer(0.025).timeout
    assert(migrated[0] and c_late.is_host, "Remaining player must become Host when original Host leaves")

    c_late.close()
    OS.kill(pid)
    game.free()
    await process_frame
    print("PASS WebRTC netplay: 100-player signaling, MTU snapshots, TURN ICE, continuous spectate, AI swap, and host migration")
    quit()
