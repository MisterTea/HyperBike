extends SceneTree

func _initialize():
    call_deferred("run_checks")

func run_checks():
    var game = load("res://main.tscn").instantiate()
    root.add_child(game)
    game.load_track()
    assert(game.rivals.size() == 19, "Quick Race needs 19 opponents")
    var grid_bike: ArticulatedBike = game.physical_bike
    assert(is_equal_approx(grid_bike.chassis.position.y, 255.0), "The original grid uses a fixed starting height")
    assert(is_equal_approx(grid_bike.chassis.rotation, float(grid_bike.pose["Body"][1]))
        and is_equal_approx(grid_bike.wheels[1].rotation, float(grid_bike.pose["FrontWheel"][1])),
        "Grid bodies must preserve their authored starting angles")
    assert(game.player_rank == 15, "Grid ties must retain the original rider ID ordering")
    var tied_rival: Dictionary = game.rivals[game.PLAYER_INDEX]
    tied_rival.x -= 1.0
    game._update_race_rank()
    assert(game.player_rank == 14, "A pass must advance the displayed rank")
    tied_rival.x += 1.0
    game._update_race_rank()
    assert(game.player_rank == 14, "Equal lap and x must retain the last established order")
    var lane_input := {"id": 2, "input_lane_delta": 0, "pending_lane_tick": -1, "pending_lane_delta": 0}
    game._queue_ai_lane_input(lane_input, 100)
    assert(lane_input.input_lane_delta == 0 and lane_input.pending_lane_delta == 1
        and lane_input.pending_lane_tick == 106, "AI lane presses must use the legacy input delay")
    lane_input.input_lane_delta = 1
    game._queue_ai_lane_input(lane_input, 120)
    assert(lane_input.pending_lane_delta == -1 and lane_input.pending_lane_tick == 126,
        "AI lane releases must use the same delay")
    var input_tick: int = game.comparison_tick
    press_key(game, KEY_X, true)
    press_key(game, KEY_DOWN, true)
    while game.comparison_tick < input_tick + game.LEGACY_INPUT_DELAY:
        await physics_frame
    assert(game.physical_bike.throttle == 0, "A live press must wait for the legacy latency")
    press_key(game, KEY_DOWN, false)
    await physics_frame
    assert(game.physical_bike.throttle == 1, "A live press must apply on the next tick")
    assert(not game.grounded and game.lane_position == 0.0, "Airborne steering must wait for ground contact")
    game.get_window().focus_exited.emit()
    input_tick = game.comparison_tick
    while game.comparison_tick < input_tick + game.LEGACY_INPUT_DELAY:
        await physics_frame
    assert(game.physical_bike.throttle == 1, "Focus loss must release the key through the same queue")
    await physics_frame
    assert(game.physical_bike.throttle == 0)
    while game.comparison_tick < 90:
        await physics_frame
    assert(game.lane_position == 0.0, "A tap released midair must not steer after landing")

    # Exercise the normal C input and the two-second driver recovery in race.
    input_tick = game.comparison_tick
    press_key(game, KEY_C, true)
    while game.comparison_tick < input_tick + game.LEGACY_INPUT_DELAY:
        await physics_frame
    assert(not game.physical_bike.ragdoll, "Bail must wait in the input queue")
    await physics_frame
    assert(game.physical_bike.ragdoll and game.physical_bike.driver.size() == 12, "C must bail into the articulated rider")
    for i in 140:
        await physics_frame
    assert(not game.physical_bike.ragdoll and game.lane == 1, "Rider must recover into the next lane")
    check_stunt(game)
    game.call_deferred("restart")
    await process_frame
    press_key(game, KEY_S, true)
    input_tick = game.comparison_tick
    while game.comparison_tick < input_tick + game.LEGACY_INPUT_DELAY + 1:
        await physics_frame
    assert(game.stunt_tick == 1 and not game.physical_bike.riding_pose.is_empty(), "S must start the animated stunt through the live queue")
    while not game.physical_bike.ragdoll and game.comparison_tick < 90:
        await physics_frame
    assert(game.physical_bike.ragdoll and game.stunt_tick == -1, "The starting-grid landing must interrupt the stunt")
    game.comparison_drive = true
    game.call_deferred("restart")
    await process_frame
    for i in 300:
        await physics_frame
    assert(is_finite(game.x) and game.x > -2000.0, "Grid simulation must remain valid")
    var tick = 300
    while not game.finished and tick < 10000:
        await physics_frame
        tick += 1
        if tick % 60 == 0:
            assert(game.physical_bike.chassis.linear_velocity.is_finite(), "Player velocity must stay finite")
            for rival in game.rivals:
                assert(rival.physical.chassis.linear_velocity.is_finite(), "Rival velocity must stay finite")
    assert(game.finished and game.lap == 3, "Player must finish all three laps")
    var after_finish_x = game.x
    var first_rival: Dictionary = game.rivals[0]
    var rival_finish_x: float = first_rival.x
    var finish_tick: int = game.finish_tick
    assert(game.post_finish_rider.physical == game.physical_bike, "The finish must hand the player bike to AI")
    for i in 120:
        await physics_frame
    assert(not game.race_ended, "The race must keep running after the line")
    assert(absf(first_rival.x - rival_finish_x) > 1.0, "Opponent state must keep updating after the finish")
    assert(game.post_finish_rider.x == game.x, "AI must keep updating the player position after the finish")
    assert(game.finish_tick == finish_tick, "The recorded finish time must be kept during the runout")
    for i in 190:
        await physics_frame
    assert(game.race_ended and game.x != after_finish_x, "Race must continue after the line and return to the menu")
    assert(game.comparison_tick - finish_tick == 301, "Return to the menu after the legacy five-second timer has elapsed")
    print("PASS physical quick race: finished at tick %d and returned to menu" % tick)
    game.free()
    await process_frame
    quit()

func press_key(game: Node, key: Key, pressed: bool) -> void:
    var event := InputEventKey.new()
    event.keycode = key
    event.pressed = pressed
    game._unhandled_key_input(event)

func check_stunt(game: Node) -> void:
    var rig: ArticulatedBike = game.physical_bike
    var base_pose: Array = rig.pose["Head"]
    var base_head: Vector2 = (base_pose[0] - ArticulatedBike.BODY_OFFSET) * ArticulatedBike.SCALE
    var start_meter: int = rig.ride_boost.meter
    game.stunt_tick = 0
    game._advance_stunt()
    assert(rig.riding_pose == game.stunt_frames[0], "Stunt must start on the first source frame")
    game._advance_stunt()
    game._advance_stunt()
    assert(rig.riding_pose == game.stunt_frames[2], "Three simulation ticks advance two animation frames")
    while game.stunt_tick >= 0:
        game._advance_stunt()
    assert(rig.riding_pose.is_empty() and rig.chassis.to_local(rig.head_body.global_position).distance_to(base_head) < 0.001,
        "Completing a stunt restores the base head pose")
    assert(rig.ride_boost.meter == start_meter + 1500, "A completed stunt adds the original 1500 boost")

    game.stunt_tick = 15
    game._advance_stunt()
    var head_pose: Array = rig.riding_pose["Head"]
    var head_offset: Vector2 = (head_pose[0] - ArticulatedBike.BODY_OFFSET) * ArticulatedBike.SCALE
    assert(rig.chassis.to_local(rig.head_body.global_position).distance_to(head_offset) < 0.001
        and not head_offset.is_equal_approx(base_head),
        "Head contact must follow the displayed stunt frame")
    var head_position := rig.chassis.to_global(head_offset)
    var head_rotation := rig.chassis.rotation + float(head_pose[1])
    game._update_player_jump(17, true)
    var head: RigidBody2D = rig.driver.get("Head")
    assert(rig.ragdoll and game.stunt_tick == -1 and head == rig.head_body, "Touchdown must keep the same physical head")
    assert(head.global_position.is_equal_approx(head_position) and is_equal_approx(head.rotation, head_rotation),
        "The ragdoll must start from the last riding pose")
    assert(rig.ride_boost.meter == start_meter + 1500, "An interrupted stunt must not award boost")
