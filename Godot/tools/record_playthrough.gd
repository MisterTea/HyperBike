extends SceneTree

# Drives a complete playthrough from the Main Menu through a 3-lap Quick Race
# against 19 computer opponents to the post-race Results screen.
# Intended to be run with Godot's --write-movie and --audio-driver Dummy.

var game: Node
var phase := 0
var phase_ticks := 0
var held_keys: Dictionary = {}
var target_lane := 2

func _initialize() -> void:
    call_deferred("_run")

func _send_mouse_move(pos: Vector2) -> void:
    var ev := InputEventMouseMotion.new()
    ev.position = pos
    game._unhandled_input(ev)

func _send_mouse_click(pos: Vector2) -> void:
    _send_mouse_move(pos)
    var ev := InputEventMouseButton.new()
    ev.position = pos
    ev.button_index = MOUSE_BUTTON_LEFT
    ev.pressed = true
    game._unhandled_input(ev)

func _set_key(key: Key, pressed: bool) -> void:
    if bool(held_keys.get(key, false)) == pressed:
        return
    held_keys[key] = pressed
    var ev := InputEventKey.new()
    ev.keycode = key
    ev.pressed = pressed
    game._unhandled_key_input(ev)

func _tap_key(key: Key) -> void:
    var ev := InputEventKey.new()
    ev.keycode = key
    ev.pressed = true
    game._unhandled_key_input(ev)

func _choose_best_lane() -> int:
    # Look ahead 220..950 units for hazards to avoid or energizers to collect.
    var scores := [0.0, 0.0, 0.0, 0.0, 0.0]
    for l in 5:
        scores[l] -= absf(float(l) - game.lane_position) * 0.6
    for obs in game.obstacles:
        var dx: float = float(obs.x) - game.x
        if dx < 120.0 or dx > 950.0:
            continue
        var olane: int = int(obs.lane)
        match obs.type:
            "Boulder", "SmallBoulder":
                if olane >= 0 and olane < 5:
                    scores[olane] -= 10.0
            "Roadblock":
                for l in range(olane, mini(5, olane + 2)):
                    scores[l] -= 10.0
            "MudPit":
                if olane >= 0 and olane < 5:
                    scores[olane] -= 5.0
            "WaterHazard":
                for l in range(olane, mini(5, olane + 2)):
                    scores[l] -= 6.0
            "Energizer":
                if not obs.hit and olane >= 0 and olane < 5:
                    scores[olane] += 8.0
            "Ramp", "DoubleRamp":
                for l in range(olane, mini(5, olane + (2 if obs.type == "DoubleRamp" else 1))):
                    scores[l] += 2.5
    var best_lane: int = int(game.lane)
    var best_score := -1e9
    for l in 5:
        if scores[l] > best_score:
            best_score = scores[l]
            best_lane = l
    return best_lane

func _drive_tick() -> void:
    var bike: ArticulatedBike = game.physical_bike
    # Throttle: always hold X during race (and right before GO for Perfect Launch).
    if game.countdown_timer > 0.0:
        if game.countdown_timer < 0.25:
            _set_key(KEY_X, true)
        return
    _set_key(KEY_X, true)
    if bike.ragdoll:
        _set_key(KEY_UP, false)
        _set_key(KEY_DOWN, false)
        _set_key(KEY_LEFT, false)
        _set_key(KEY_RIGHT, false)
        return
    # Lane selection when grounded.
    if game.grounded:
        if game.comparison_tick % 12 == 0:
            target_lane = _choose_best_lane()
        if target_lane > game.lane:
            _set_key(KEY_UP, false)
            _set_key(KEY_DOWN, true)
        elif target_lane < game.lane:
            _set_key(KEY_DOWN, false)
            _set_key(KEY_UP, true)
        else:
            _set_key(KEY_UP, false)
            _set_key(KEY_DOWN, false)
        # Activate boost when full and heat is comfortable.
        if game.boost >= 100.0 and not bike.ride_boost.active and bike.heat < 60.0 and bike.wheel_contact(0) and bike.wheel_contact(1):
            _tap_key(KEY_SPACE)
        # Keep nose down on wheelies.
        var ang := wrapf(game.angle, -PI, PI)
        _set_key(KEY_LEFT, false)
        _set_key(KEY_RIGHT, bike.wheel_contact(0) and not bike.wheel_contact(1) and ang < -0.45)
    else:
        _set_key(KEY_UP, false)
        _set_key(KEY_DOWN, false)
        var ang := wrapf(game.angle, -PI, PI)
        var clearance: float = game.ground(game.x) - (game.height + 45.0)
        # Only attempt an S stunt on a big upward launch (never while falling from respawn).
        if clearance > 220.0 and game.vertical_speed < -180.0 and absf(ang) < 0.3 and absf(game.angular_velocity) < 1.8 and game.stunt_tick < 0:
            _tap_key(KEY_S)
        # Stabilize pitch for clean landings (avoid over-correcting with 5-tick latency).
        if ang > 0.35 and game.angular_velocity > -0.5:
            _set_key(KEY_LEFT, true)
            _set_key(KEY_RIGHT, false)
        elif ang < -0.35 and game.angular_velocity < 0.5:
            _set_key(KEY_RIGHT, true)
            _set_key(KEY_LEFT, false)
        else:
            _set_key(KEY_LEFT, false)
            _set_key(KEY_RIGHT, false)

func _run() -> void:
    game = load("res://main.tscn").instantiate()
    root.add_child(game)
    await process_frame
    game.enhanced_mechanics = true
    game.progression.persistence_enabled = false
    game.finished = true
    game.race_ended = true
    game.menu_screen = game.MenuScreen.MAIN
    game.queue_redraw()

    # Phase 0: Show Main Menu, hover & select CoastalRidge, then hover & click Quick Race.
    for i in 45:
        await physics_frame
    var coastal_idx: int = game.TRACKS.find("CoastalRidge")
    var track_row_pos := Vector2(200, 327 + 24 * coastal_idx)
    _send_mouse_move(track_row_pos)
    for i in 20:
        await physics_frame
    _send_mouse_click(track_row_pos)
    for i in 30:
        await physics_frame
    var quick_race_pos := Vector2(800, 102)
    _send_mouse_move(quick_race_pos)
    for i in 25:
        await physics_frame
    _send_mouse_click(quick_race_pos)
    print("PLAYTHROUGH_STARTED CoastalRidge")

    # Phase 1: Play full 3-lap Quick Race until post-finish Results screen appears.
    var max_ticks := 11000
    var ticks := 0
    while not game.race_ended and ticks < max_ticks:
        if not game.finished:
            _drive_tick()
        else:
            _set_key(KEY_X, false)
            _set_key(KEY_UP, false)
            _set_key(KEY_DOWN, false)
            _set_key(KEY_LEFT, false)
            _set_key(KEY_RIGHT, false)
        await physics_frame
        ticks += 1
        if ticks % 600 == 0:
            print("PLAYTHROUGH_PROGRESS tick=%d lap=%d x=%d rank=%d/%d skill=%d" % [
                ticks, game.lap, int(game.x), game.player_rank, game.race_order.size(), game.skill_chain.total_banked])

    print("PLAYTHROUGH_FINISHED ticks=%d rank=%d/%d time=%.2f skill=%d" % [
        ticks, game.player_rank, game.race_order.size(), game.elapsed, game.skill_chain.total_banked])

    # Phase 2: Hold on Post-Race Results screen for 3 seconds so it is clearly visible.
    for i in 180:
        await physics_frame

    game.free()
    await process_frame
    quit()
