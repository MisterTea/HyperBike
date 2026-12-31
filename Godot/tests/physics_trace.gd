extends SceneTree

func _initialize():
    call_deferred("run_trace")

func run_trace():
    var game = load("res://main.tscn").instantiate()
    root.add_child(game)
    var track_points: Array[Vector2] = game.points.duplicate()
    # Remove the Quick Race field before placing the isolated bike.
    game.free()
    var bike = load("res://articulated_bike.gd").new()
    root.add_child(bike)
    bike.setup(track_points, Vector2(200, 255))
    for tick in 1800:
        if tick == 300: bike.throttle = 1
        await physics_frame
        if tick % 60 == 59:
            print("PHYSICS %d %.1f %.1f %.1f %.2f %.2f %.2f" % [tick + 1, bike.chassis.position.x, bike.chassis.position.y + 45, bike.chassis.linear_velocity.x, bike.chassis.rotation, bike.wheels[0].angular_velocity, bike.chassis.to_local(bike.wheels[0].global_position).y - bike.WHEEL_OFFSETS[0].y])
    bike.free()
    quit()
