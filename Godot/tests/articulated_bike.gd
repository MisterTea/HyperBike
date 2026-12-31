extends SceneTree

var recovered = false

func _initialize():
    call_deferred("run_checks")

func run_checks():
    var bike = load("res://articulated_bike.gd").new()
    root.add_child(bike)
    var track: Array[Vector2] = [Vector2(-2000, 500), Vector2(20000, 500)]
    bike.setup(track, Vector2(0, 300))
    bike.recovery_requested.connect(func(): recovered = true)
    for i in 180:
        await physics_frame
    assert(bike.wheels.size() == 2 and bike.grooves.size() == 2, "Bike requires two independently suspended wheels")
    assert(bike.chassis.position.y > 300 and bike.chassis.position.y < 510, "Bike must fall onto the track")
    for i in 2:
        var travel: float = bike.chassis.to_local(bike.wheels[i].global_position).y - bike.WHEEL_OFFSETS[i].y
        assert(absf(travel) < 13.0, "Wheel travel must stay within suspension limits")
    # Original flat-ground trace settles near -1.3 and +1.7 world units.
    var rear_settled: float = bike.chassis.to_local(bike.wheels[0].global_position).y - bike.WHEEL_OFFSETS[0].y
    var front_settled: float = bike.chassis.to_local(bike.wheels[1].global_position).y - bike.WHEEL_OFFSETS[1].y
    assert(absf(rear_settled + 1.3) < 6.0 and absf(front_settled - 1.7) < 6.0, "Suspension must settle near the measured original ride height")
    var before = bike.chassis.position.x
    bike.throttle = 1
    for i in 180:
        await physics_frame
    assert(bike.chassis.position.x > before + 5.0, "Motor must drive the bike")
    var bail_velocity: Vector2 = bike.chassis.linear_velocity
    var bail_spin: float = bike.chassis.angular_velocity
    assert(not is_equal_approx(bail_spin, bike.wheels[0].angular_velocity), "The rear tire must be spinning independently before the bail")
    bike.bail()
    assert(bike.ragdoll and bike.driver.size() == 12 and bike.driver_joints.size() == 11, "Bail must create the articulated driver")
    for wheel in bike.wheels:
        assert(wheel.linear_velocity.is_equal_approx(bail_velocity) and is_equal_approx(wheel.angular_velocity, bail_spin), "Bail must transfer the chassis velocity to both wheels")
    var head = bike.driver["Head"]
    var initial_head = head.global_position
    for i in 130:
        await physics_frame
    assert(head.global_position.distance_to(initial_head) > 1.0, "Ragdoll must move independently")
    var foot: RigidBody2D = bike.driver["FootLeft"]
    assert(head.global_position.distance_to(foot.global_position) < 120.0, "Driver joints must keep the rider connected")
    assert(recovered, "Recovery must be requested after two seconds")
    await check_ragdoll_angle_limit(bike)
    print("PASS articulated bike, suspension, motor, ragdoll and recovery request")
    bike.free()
    quit()

func check_ragdoll_angle_limit(bike: ArticulatedBike) -> void:
    bike.reset_at(Vector2(0, 200))
    bike.bail()
    await physics_frame
    await physics_frame
    var parent: RigidBody2D = bike.driver["LowerLegLeft"]
    var foot: RigidBody2D = bike.driver["FootLeft"]
    var offset := float(bike.pose["FootLeft"][1])
    # Keep the centers fixed and change only the relative limb angle.
    var transform := Transform2D(parent.rotation + offset + PI / 2.0, foot.position)
    PhysicsServer2D.body_set_state(foot.get_rid(), PhysicsServer2D.BODY_STATE_TRANSFORM, transform)
    foot.global_transform = transform
    bike._limit_driver_joints(1.0 / 60.0)
    var foot_state := PhysicsServer2D.body_get_direct_state(foot.get_rid())
    var parent_state := PhysicsServer2D.body_get_direct_state(parent.get_rid())
    assert(foot_state.angular_velocity < parent_state.angular_velocity,
        "The ankle limit must turn overextended limbs back using their relative rotation")
