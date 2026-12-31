extends SceneTree

func _initialize():
    call_deferred("run_checks")

func run_checks():
    var game = load("res://main.tscn").instantiate()
    root.add_child(game)
    await process_frame

    # 1. Playtest all 5 new tracks (terrain validity + physics drive check).
    for track_name in ["CoastalRidge", "CanyonRun", "SkylineStunts", "MuddyGauntlet", "HyperFinale"]:
        var idx: int = game.TRACKS.find(track_name)
        assert(idx >= 0, "New track must be registered: " + track_name)
        game.track_index = idx
        game.game_mode = game.GameMode.PRACTICE
        game.enhanced_mechanics = true
        game.load_track()
        assert(game.points.size() >= 20 and game.obstacles.size() >= 10, "Track must have rich terrain and obstacles: " + track_name)
        assert(game.length >= 19000.0, "Track must be full length: " + track_name)
        game._queue_race_key(KEY_X, true)
        for i in 120:
            await physics_frame
        assert(is_finite(game.x) and game.x > 400.0, "Bike must drive cleanly on " + track_name)
        print("PASS track playtest: ", track_name, " x=", int(game.x))

    # 2. Progression: credits, bikes, upgrades, PI, accolades.
    var prog = Progression.new()
    prog.persistence_enabled = false
    assert(prog.level() == 1 and prog.credits == 600)
    assert(prog.buy_upgrade("engine"), "Starter credits must afford Lv.1 engine upgrade")
    assert(prog.performance_index() == 435, "Engine Lv.1 must add +15 PI")
    assert(not prog.buy_or_select_bike("baja_450"), "Cannot buy Baja 450 without enough CR")
    var reward := prog.record_race_result(1, 20, 3000, 0, 3, true, "CoastalRidge", 88.5)
    assert(reward.earned_cr > 1500 and reward.earned_xp > 500, "1st place with clean flashbacks and nemesis must pay rich rewards")
    assert(prog.buy_or_select_bike("baja_450"), "Post-race rewards must allow buying Baja 450")
    assert(prog.selected_bike == "baja_450" and prog.bike_modifiers().speed_mult > 1.1)

    # 3. SkillChain: wheelie, airtime, near miss, banking, break on ragdoll.
    var sc = SkillChain.new()
    sc.add_skill("STUNT", 500, 0.5)
    assert(sc.trigger_near_miss(), "Near miss must trigger once off cooldown")
    assert(not sc.trigger_near_miss(), "Near miss must respect cooldown")
    var banked := sc.bank()
    assert(banked > 1200 and sc.total_banked == banked and sc.pending_score == 0)
    sc.add_skill("BIG AIR", 400, 0.5)
    sc.update(0.016, false, false, 0.0, 500.0, false, true)
    assert(sc.pending_score == 0 and sc.chain_broken_timer > 0.0, "Ragdoll must break unbanked skill chain")

    # 4. Excitebike engine heat, overheat, and cooling.
    game.enhanced_mechanics = true
    game.game_mode = game.GameMode.QUICK_RACE
    game.track_index = game.TRACKS.find("CoastalRidge")
    game.load_track()
    game.countdown_timer = 0.0
    var bike: ArticulatedBike = game.physical_bike
    bike.heat_enabled = true
    bike.boosting = true
    bike.throttle = 1
    for i in 450:
        bike._update_engine_heat(1.0 / 60.0)
        if bike.overheated: break
    assert(bike.overheated, "Sustained boost must trigger Excitebike overheat")
    bike.cool_engine(80.0)
    assert(not bike.overheated and bike.heat < 30.0, "Cooling strip must clear overheat")

    # 5. Flashback rewind after bail.
    game.flashback.reset(3)
    for t in range(0, 120, 6):
        game.flashback.record(t, {"x": 800.0 + t, "y": 400.0, "vx": 500.0, "vy": 0.0, "lane_pos": 1.0, "lap": 0, "boost": 2000, "heat": 10.0})
    bike.bail()
    assert(bike.ragdoll)
    assert(game._trigger_flashback(), "Flashback must succeed when snapshots and charges exist")
    assert(not bike.ragdoll and game.flashback.remaining == 2 and game.flashback.used_count == 1, "Flashback must restore upright bike and consume 1 charge")

    # 6. Eliminator, Time Trial, Stunt Jam, and 3-race Championship Circuits.
    assert(game.circuits.size() == 4, "Circuits.dat must provide all 4 Festival Circuits")
    game._start_circuit(1)
    assert(game.game_mode == game.GameMode.SINGLEPLAYER and game.circuit_stage == 0 and game._has_next_circuit_race())
    game._advance_circuit_race()
    assert(game.circuit_stage == 1)

    game._on_main_menu_button("time_trial")
    assert(game.game_mode == game.GameMode.TIME_TRIAL and game.rivals.is_empty(), "Time Trial must run solo")
    assert(game._time_trial_targets().gold < game._time_trial_targets().silver)

    game._on_main_menu_button("stunt_jam")
    assert(game.game_mode == game.GameMode.STUNT_JAM and game.rivals.is_empty() and is_equal_approx(game.stunt_jam_timer, 60.0))

    game.configured_rider_count = 5
    game._on_main_menu_button("eliminator")
    game.countdown_timer = 0.0
    assert(game.game_mode == game.GameMode.ELIMINATOR and game.rivals.size() == 4)
    # Place player ahead so a rival is eliminated on knockout.
    game.x = 2000.0
    game._eliminate_last_rider()
    var elim_count := 0
    for r in game.rivals:
        if r.get("eliminated", false): elim_count += 1
    assert(elim_count == 1, "Eliminator must knock out the last-place rider")
    game.configured_rider_count = game.RIDER_COUNT

    print("PASS expanded gameplay: 5 new tracks, progression, skill chain, heat, flashback, circuits, time trial, stunt jam, eliminator")
    game.free()
    await process_frame
    quit()
