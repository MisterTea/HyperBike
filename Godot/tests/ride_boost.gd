extends SceneTree

func _initialize():
    call_deferred("run_checks")

func run_checks():
    var RideBoost = load("res://ride_boost.gd")

    # Clamping and activation threshold.
    var rb = RideBoost.new()
    rb.add(-500)
    assert(rb.meter == 0, "Meter must not drop below zero")
    rb.add(9999)
    rb.activate()
    assert(not rb.active, "Boost must not activate below 10,000")
    rb.add(1)
    rb.activate()
    assert(rb.active, "Boost must activate at 10,000")
    rb.add(99999)
    assert(rb.meter == rb.MAX_METER, "Meter must cap at MAX_METER (15,000)")
    rb.consume(15000)
    assert(rb.meter == 0 and not rb.active, "Consume must deactivate boost when depleted")

    # Good jump (>= 1500 ms, clean landing) + frontflip (+300 each).
    rb = RideBoost.new()
    rb.update_jump(16, true, true, 0.0, 0.0)
    for i in 100:
        var a := wrapf(TAU * float(i) / 99.0, -PI, PI)
        rb.update_jump(16, false, false, a, 0.0)
    assert(rb.meter == 400, "100 airborne ticks at 16ms should add 400 boost")
    assert(rb.update_jump(16, false, true, 0.0, 0.0).is_empty(), "Front wheel alone must not score landing")
    assert(rb.update_jump(16, true, true, 0.0, 0.0) == "Good jump!", "Clean 1.6s jump must score Good jump!")
    assert(rb.meter == 1000, "Frontflip (+300) and Good jump (+300) must be awarded")

    # Awesome jump (>= 2500 ms, clean landing) + backflip (+600 + +300).
    rb = RideBoost.new()
    rb.update_jump(16, true, true, 0.0, 0.0)
    for i in 160:
        var a := wrapf(-TAU * float(i) / 159.0, -PI, PI)
        rb.update_jump(16, false, false, a, 0.0)
    var air_meter: int = rb.meter
    assert(rb.update_jump(16, true, true, 0.0, 0.0) == "Awesome jump!", "Clean 2.56s jump must score Awesome jump!")
    assert(rb.meter == air_meter + 900, "Backflip (+300) and Awesome jump (+600) must be awarded")

    # Bad jump (>= 1000 ms, rough landing angle > PI/4).
    rb = RideBoost.new()
    rb.update_jump(16, true, true, 0.0, 0.0)
    for i in 70:
        rb.update_jump(16, false, false, 0.0, 0.0)
    var before_bad: int = rb.meter
    rb.update_jump(16, true, false, PI * 0.4, 0.0)
    assert(rb.update_jump(16, true, true, PI * 0.4, 0.0) == "Bad jump", "Steep landing offset must score Bad jump")
    assert(rb.meter == before_bad, "Bad jump must not award bonus boost")

    # reset_jump() clears in-progress jump state (e.g. on bail).
    rb = RideBoost.new()
    rb.update_jump(16, true, true, 0.0, 0.0)
    for i in 120:
        rb.update_jump(16, false, false, 0.0, 0.0)
    var before_reset: int = rb.meter
    rb.reset_jump()
    assert(rb.update_jump(16, true, true, 0.0, 0.0).is_empty(), "Landing after reset_jump must not score")
    assert(rb.meter == before_reset, "Landing after reset_jump must not award bonus boost")

    print("PASS ride_boost clamping, flips, jump ratings, and reset")
    quit()
