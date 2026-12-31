extends SceneTree

func _initialize():
    call_deferred("run_checks")

func run_checks():
    var game = load("res://main.tscn").instantiate()
    root.add_child(game)
    await process_frame

    # Verify all 3 landscapes load with background and foreground layers.
    for ls in game.LANDSCAPES:
        game.load_landscape(ls)
        assert(game.track_top_tex != null and game.track_side_tex != null, "Landscape must load track textures: " + ls)
        assert(game.landscape_bg.size() >= 5 and game.landscape_fg.size() >= 1, "Landscape must load BG and FG layers: " + ls)

    # Verify Circuits.dat and RandomNames.dat loaded cleanly.
    assert(game.circuits.size() >= 1, "Circuits.dat must load at least one circuit")
    assert(game.random_names.size() > 100 and not game.random_names[0].contains(" "), "RandomNames must parse names without weights")

    # Verify Practice mode has 1 bike and tutorial progresses through all stages.
    game.track_index = 0
    game._on_main_menu_button("practice")
    assert(game.game_mode == game.GameMode.PRACTICE and game.rivals.is_empty(), "Practice must run solo")
    assert(game.practice_stage == 1, "PracticeTrack must activate tutorial stage 1")
    game.speed = 300.0
    game._update_practice_tutorial()
    assert(game.practice_stage == 2, "Accelerating must advance tutorial to stage 2")
    game.speed = -300.0
    game._update_practice_tutorial()
    assert(game.practice_stage == 3, "Reversing must advance tutorial to stage 3")
    game.angle = -0.5
    game.angular_velocity = 0.0
    game._update_practice_tutorial()
    assert(game.practice_stage == 4, "Wheelie must advance tutorial to stage 4")
    game.angle = 0.5
    game.angular_velocity = 3.0
    game._update_practice_tutorial()
    assert(game.practice_stage == 5, "Stoppie must advance tutorial to stage 5")
    game.x = 10500.0
    game._update_practice_tutorial()
    assert(game.practice_stage == 6, "Reaching x>10000 must advance tutorial to stage 6")
    game.lane_position = 1.0
    game._update_practice_tutorial()
    assert(game.practice_stage == 7, "Changing lane must advance tutorial to stage 7")
    game.physical_bike.ride_boost.add(10000)
    game._update_practice_tutorial()
    assert(game.practice_stage == 8, "Full boost must advance tutorial to stage 8")

    # Verify Editor mode pauses physics, zooms out, places/deletes obstacles, and saves.
    game._on_main_menu_button("editor")
    assert(game.game_mode == game.GameMode.EDITOR and game.camera_zoom > 2.5, "Editor must zoom out")
    assert(not game.physical_bike.is_physics_processing(), "Editor must pause bike physics")
    var initial_obs: int = game.obstacles.size()
    var place_click := InputEventMouseButton.new()
    place_click.pressed = true
    place_click.button_index = MOUSE_BUTTON_LEFT
    place_click.position = Vector2(400, 400)
    game._handle_editor_click(place_click)
    assert(game.obstacles.size() == initial_obs + 1, "Editor left-click must place an obstacle")
    assert(game._save_editor_track(), "Editor save must succeed")
    var delete_click := InputEventMouseButton.new()
    delete_click.pressed = true
    delete_click.button_index = MOUSE_BUTTON_RIGHT
    delete_click.position = Vector2(400, 400)
    game._handle_editor_click(delete_click)
    assert(game.obstacles.size() == initial_obs, "Editor right-click must delete nearest obstacle")

    # Verify Options submenu blocks KEY_R and bike count 5..25 creates valid unique 32-bit rider layers.
    game._return_to_menu()
    assert(game.race_ended and game.menu_screen == game.MenuScreen.MAIN, "Esc must return to main menu")
    game._on_main_menu_button("options")
    assert(game.menu_screen == game.MenuScreen.OPTIONS)
    var r_key := InputEventKey.new()
    r_key.keycode = KEY_R
    r_key.pressed = true
    game._unhandled_key_input(r_key)
    assert(game.race_ended and game.menu_screen == game.MenuScreen.OPTIONS, "R must not launch a race from Options")

    for count in [5, 10, 20, 25]:
        game.configured_rider_count = count
        game._on_main_menu_button("quick_race")
        assert(game.rivals.size() == count - 1, "Configured bike count must control grid size")
        var seen_layers := {}
        seen_layers[game.physical_bike.rider_layer] = true
        assert(game.physical_bike.rider_layer > 0 and game.physical_bike.rider_layer < (1 << 32), "Player rider layer must fit 32-bit mask")
        for rival in game.rivals:
            var layer: int = rival.physical.rider_layer
            assert(layer > 0 and not seen_layers.has(layer), "Every rider must have a unique non-zero 32-bit collision layer")
            seen_layers[layer] = true
    game.configured_rider_count = game.RIDER_COUNT

    # Verify Replay records and actually plays back input events to drive the bike.
    game._on_main_menu_button("quick_race")
    game._queue_race_key(KEY_X, true)
    assert(game.last_replay_events.size() == 1, "Quick Race must record input events for Replay")
    game._on_main_menu_button("replay")
    assert(game.game_mode == game.GameMode.REPLAY, "Replay button must enter Replay mode")
    for i in 12:
        await physics_frame
    assert(game.physical_bike.throttle == 1, "Replay must execute recorded throttle event")

    print("PASS game modes, landscapes, circuits, practice tutorial, editor, options, layers and replay")
    game.free()
    await process_frame
    quit()
