extends SceneTree

func _initialize():
    call_deferred("run_checks")

func run_case(rear_lane: float) -> float:
    var track: Array[Vector2] = [Vector2(-2000, 500), Vector2(5000, 500)]
    var front = load("res://articulated_bike.gd").new()
    var rear = load("res://articulated_bike.gd").new()
    root.add_child(front)
    front.setup(track, Vector2(200, 255))
    root.add_child(rear)
    var no_obstacles: Array[Dictionary] = []
    rear.setup(track, Vector2(0, 255), no_obstacles, false)
    front.set_rider_index(0)
    rear.set_rider_index(1)
    rear.set_player_lane(rear_lane)
    if front.bike_depths_overlap(0.0, rear_lane):
        front.set_nearby_riders(rear.rider_layer)
        rear.set_nearby_riders(front.rider_layer)
    for i in 100:
        await physics_frame
    var start = front.chassis.position.x
    rear.throttle = 1
    for i in 180:
        await physics_frame
    var displacement = front.chassis.position.x - start
    rear.free()
    front.free()
    await process_frame
    return displacement

func run_checks():
    var touching = await run_case(0.25)
    var separated = await run_case(0.30)
    var adjacent = await run_case(1.0)
    print("Touching depth intervals: %.1f, 5-unit gap: %.1f, adjacent lane: %.1f" % [touching, separated, adjacent])
    assert(touching > 20.0 and absf(separated) < 10.0 and absf(adjacent) < 10.0,
        "Riders should collide only when their depth intervals touch or overlap")
    await check_mounted_head_contact()
    print("PASS lane-aware rider collision")
    quit()

func check_mounted_head_contact() -> void:
    var rider := ArticulatedBike.new()
    root.add_child(rider)
    rider.setup([Vector2(-2000, 500), Vector2(5000, 500)], Vector2(0, 255))
    rider.set_rider_index(0)
    var striker := RigidBody2D.new()
    striker.position = rider.head_body.position + Vector2(-50, 0)
    striker.gravity_scale = 0.0
    striker.collision_layer = 0
    striker.collision_mask = rider.rider_layer
    var collider := CollisionShape2D.new()
    var circle := CircleShape2D.new()
    circle.radius = 8.0
    collider.shape = circle
    striker.add_child(collider)
    root.add_child(striker)
    striker.linear_velocity = Vector2(400, 0)
    for i in 12:
        await physics_frame
        if rider.ragdoll: break
    assert(rider.ragdoll and rider.driver["Head"] == rider.head_body, "An external head impact must bail with the same fixture")
    assert(striker.linear_velocity.x < 300.0, "The mounted head fixture must transfer an impact before bailing")
    striker.free()
    rider.free()
