extends SceneTree

func _initialize():
    call_deferred("run_checks")

func run_checks():
    var game = load("res://main.tscn").instantiate()
    root.add_child(game)
    await process_frame

    # Surface hazards: WaterHazard covers lane..lane+1, WideWaterHazard covers all lanes.
    game.obstacles.assign([
        {"type": "WaterHazard", "x": 1000.0, "lane": 1, "hit": false},
        {"type": "WideWaterHazard", "x": 2000.0, "lane": 0, "hit": false},
    ])
    game._apply_surface_hazard(game.physical_bike, 1000.0, 1)
    assert(is_equal_approx(game.physical_bike.motor_speed_limit, 10.0), "WaterHazard must slow motor in its primary lane")
    game._apply_surface_hazard(game.physical_bike, 1000.0, 2)
    assert(is_equal_approx(game.physical_bike.motor_speed_limit, 10.0), "WaterHazard must slow motor in its second lane")
    game._apply_surface_hazard(game.physical_bike, 1000.0, 3)
    assert(is_equal_approx(game.physical_bike.motor_speed_limit, 50.0), "WaterHazard must not affect non-overlapping lanes")
    game._apply_surface_hazard(game.physical_bike, 2000.0, 4)
    assert(is_equal_approx(game.physical_bike.motor_speed_limit, 10.0), "WideWaterHazard must slow motor across all lanes")
    game._apply_surface_hazard(game.physical_bike, 500.0, 1)
    assert(is_equal_approx(game.physical_bike.motor_speed_limit, 50.0), "Clear track must restore full motor speed")

    # Practice vs Quick Race recovery rules.
    game._on_main_menu_button("practice")
    game.physical_bike.reset_at(Vector2(2500, 300))
    game.lane = 2
    game.lane_position = 2.0
    game.physical_bike.bail()
    game._recover_player(game.physical_bike)
    assert(game.lane == 2 and game.x <= 1505.0, "Practice recovery must move backward 1000 units in the same lane")

    game._on_main_menu_button("quick_race")
    game.physical_bike.reset_at(Vector2(2500, 300))
    game.lane = 2
    game.lane_position = 2.0
    game.physical_bike.bail()
    game._recover_player(game.physical_bike)
    assert(game.lane == 3 and game.x >= 2700.0, "Quick Race recovery must advance 200 units and shift to the next lane")

    # Camera projection, dynamic zoom, and ragdoll chest tracking.
    game.camera_x = 100.0
    game.camera_y = 200.0
    game.camera_zoom = 1.0
    var projected: Vector2 = game.world_to_screen(356.0, 584.0, 0.0)
    assert(projected.is_equal_approx(Vector2(256.0, 384.0)), "world_to_screen must match 1:1 orthographic projection at zoom 1.0")
    game.speed = 1500.0
    for i in 120:
        game._update_camera(1.0 / 60.0)
    assert(game.camera_zoom > 1.5 and game.camera_zoom <= 2.0, "High speed must smoothly zoom camera out toward 2.0")

    # Particles emit and expire cleanly.
    game.particles.clear()
    game.comparison_tick = 3
    game._update_particles(1.0 / 60.0)
    assert(game.particles.size() > 0, "Active bikes must emit exhaust particles")
    for i in 60:
        game.comparison_tick = 1
        game._update_particles(1.0 / 60.0)
    assert(game.particles.is_empty(), "Emitted particles must expire after their lifetime")

    print("PASS hazards, recovery rules, camera projection/zoom, and particles")
    game.free()
    await process_frame
    quit()
