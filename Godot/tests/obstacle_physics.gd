extends SceneTree

func _initialize():
    call_deferred("run_checks")

func run_case(lane: float) -> float:
    var bike = load("res://articulated_bike.gd").new()
    root.add_child(bike)
    var track: Array[Vector2] = [Vector2(-2000, 500), Vector2(5000, 500)]
    var obstacles: Array[Dictionary] = [{"type": "Boulder", "x": 600.0, "lane": 0}]
    bike.setup(track, Vector2(0, 255), obstacles)
    bike.set_player_lane(lane)
    for i in 100:
        await physics_frame
    bike.throttle = 1
    for i in 300:
        await physics_frame
    var position_x = bike.chassis.position.x
    bike.free()
    await process_frame
    return position_x

func run_checks():
    var game = load("res://main.tscn").instantiate()
    root.add_child(game)
    var bike: ArticulatedBike = game.physical_bike
    bike.reset_at(Vector2(13900, 470))
    assert(not game._can_move_sideways(bike, 1.0, 0.5), "A lane change must not enter an overlapping boulder")
    assert(game._can_move_sideways(bike, 0.5, 1.0), "A lane change must let riders leave an overlapping boulder")
    game.free()
    await process_frame
    var blocked = await run_case(0.0)
    var clear = await run_case(1.0)
    print("Boulder lane: %.1f, adjacent lane: %.1f" % [blocked, clear])
    assert(clear > blocked + 300.0, "The boulder must physically block its lane and leave the adjacent lane clear")
    print("PASS lane-aware obstacle collision")
    quit()
