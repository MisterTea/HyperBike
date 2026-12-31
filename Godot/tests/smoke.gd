extends SceneTree

func _initialize():
    call_deferred("run_checks")

func run_checks():
    var game = load("res://main.tscn").instantiate()
    root.add_child(game)
    for i in game.TRACKS.size():
        game.track_index = i
        game.load_track()
        assert(game.points.size() >= 2, "Track must contain terrain")
        assert(game.length > 0, "Track must have a finish")
        assert(game.physical_bike.wheels.size() == 2, "Track must instantiate a physical bike")
        if game.TRACKS[i] == "PracticeTrack":
            assert(game.obstacles.size() == 1 and game.obstacles[0].type == "Boulder")
            assert(game.ground(4500) == 500 and game.ground(4650) == 399 and game.ground(4800) == 300, "Practice hill must match the original sampled curve")
            assert(game.lane == 0 and game.boost == 0.0 and game.rivals.size() == 19, "Quick Race must start with 20 riders and no boost")
        print("PASS ", game.TRACKS[i])
    assert(game.stunt_frames.size() > 0, "Original stunt animation must load")
    var ride_boost = game.physical_bike.ride_boost
    ride_boost.update_jump(16, true, true, 0.0, 0.0)
    for tick in 120:
        var angle := wrapf(TAU * tick / 119.0, -PI, PI)
        ride_boost.update_jump(17, false, false, angle, 0.0)
    assert(ride_boost.meter == 480, "Airborne ticks must add four units each")
    assert(ride_boost.update_jump(16, true, false, 0.0, 0.0).is_empty(), "One tire must not score a landing")
    assert(ride_boost.update_jump(17, true, true, 0.0, 0.0) == "Good jump!", "A clean two-second jump scores on both tires")
    assert(ride_boost.meter == 1080, "A full rotation and a good landing each award 300 units")
    ride_boost.activate()
    assert(not ride_boost.active, "An uncharged meter must not activate")
    ride_boost.add(10000 - ride_boost.meter)
    ride_boost.activate()
    ride_boost.consume(17)
    assert(ride_boost.active and ride_boost.meter == 9983, "Boost consumes the elapsed gameplay milliseconds")
    print("PASS airtime, rotation, landing and boost")
    game.free()
    await process_frame
    quit()
