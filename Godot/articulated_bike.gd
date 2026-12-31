class_name ArticulatedBike
extends Node2D

# Original Box2D units are meters at 100 game units/meter. Bike art and
# collision geometry use the original scale of 0.25.
const SCALE = 0.25
const UNITS_PER_METER = 100.0
const WHEEL_RADIUS = 142.0 * SCALE / 2.0
const WHEEL_OFFSETS = [Vector2(-134, 83) * SCALE, Vector2(145, 80) * SCALE]
const BODY_OFFSET = Vector2(0, -180)
const BIKE_DEPTH = 25.0
const FIRST_RIDER_LAYER = 6
const RAGDOLL_ANGLE_SLOP := deg_to_rad(2.0)
const RAGDOLL_MAX_ANGULAR_CORRECTION := deg_to_rad(8.0)
# Vertices and Z widths from Gfx/Obstacles/Obstacles.physics, after
# subtracting each sprite's declared origin.
const OBSTACLE_SHAPES = {
    "Boulder": [100.0, [Vector2(21, -140), Vector2(144, -131), Vector2(165, 47), Vector2(11, 31)]],
    "SmallBoulder": [100.0, [Vector2(8, -47), Vector2(48, -41), Vector2(54, 14), Vector2(2, 12)]],
    "Ramp": [100.0, [Vector2(0, 0), Vector2(326, -120), Vector2(326, 0)]],
    "DoubleRamp": [200.0, [Vector2(0, 0), Vector2(326, -120), Vector2(326, 0)]],
    "LogRamp": [500.0, [Vector2(0, 0), Vector2(395, -140), Vector2(395, 0)]],
    "Roadblock": [200.0, [Vector2(0, -84), Vector2(30, -84), Vector2(30, -54), Vector2(0, -54)]],
    "Trunks2": [500.0, [Vector2(4, -134), Vector2(34, -134), Vector2(34, -104), Vector2(4, -104)]],
}
const DRIVER_PARTS = [
    # name, shape size, mass, parent, anchor offset, limit enabled, angle range
    ["Head", Vector2(70, 0), 7.1, "", Vector2.ZERO, false, 0.0, 0.0],
    ["Chest", Vector2(53, 119), 96.6, "Head", Vector2(35, -47), true, -PI / 8, PI / 8],
    ["UpperLegLeft", Vector2(43, 109), 10.5, "Chest", Vector2(-28, -5), true, -PI / 4, PI / 2],
    ["UpperLegRight", Vector2(43, 109), 10.5, "Chest", Vector2(-28, -5), true, -PI / 4, PI / 2],
    ["LowerLegLeft", Vector2(26, 102), 4.5, "UpperLegLeft", Vector2(13, -35), true, 0.0, 3 * PI / 4],
    ["LowerLegRight", Vector2(26, 102), 4.5, "UpperLegRight", Vector2(13, -35), true, 0.0, 3 * PI / 4],
    ["FootLeft", Vector2(47, 21), 1.5, "LowerLegLeft", Vector2(-1, -10), true, -PI / 8, PI / 8],
    ["FootRight", Vector2(47, 21), 1.5, "LowerLegRight", Vector2(-1, -10), true, -PI / 8, PI / 8],
    ["UpperArmLeft", Vector2(32, 76), 3.3, "Chest", Vector2(-10, -18), false, 0.0, 0.0],
    ["UpperArmRight", Vector2(32, 76), 3.3, "Chest", Vector2(-10, -18), false, 0.0, 0.0],
    ["LowerArmLeft", Vector2(26, 91), 2.5, "UpperArmLeft", Vector2(-40, 6), true, 0.0, PI / 2],
    ["LowerArmRight", Vector2(26, 91), 2.5, "UpperArmRight", Vector2(-40, 6), true, 0.0, PI / 2],
]

var ride_boost = preload("res://ride_boost.gd").new()

var chassis: RigidBody2D
var wheels: Array[RigidBody2D] = []
var grooves: Array[GrooveJoint2D] = []
var ground_body: StaticBody2D
var head_body: RigidBody2D
var lane_mask = 2
var rider_layer = 0
var recovery_delay_ms := 2002
var nearby_rider_layers = 0
var obstacle_bodies: Array[Dictionary] = []
var driver: Dictionary = {}
var driver_joints: Array[PinJoint2D] = []
var pose: Dictionary = {}
var riding_pose: Dictionary = {}
var ragdoll = false
var ragdoll_elapsed_ms := 0
var elapsed_ticks := 0
var throttle: int = 0
var jets: int = 0
var lane_delta: int = 0
var boosting: bool = false
var motor_speed_limit := 50.0
var speed_mult := 1.0
var accel_mult := 1.0
var turbo_mult := 1.0
var air_mult := 1.0
var cool_mult := 1.0
var heat := 0.0
var overheated := false
var overheat_timer := 0.0
var heat_enabled := false
var draft_bonus := 0.0
var native_world: Object
var native_index := -1
var native_depth := 50.0
var native_state: Dictionary = {}
signal recovery_requested

func setup(track_points: Array[Vector2], start: Vector2, obstacles: Array[Dictionary] = [], create_terrain: bool = true) -> void:
    _read_pose()
    if create_terrain or not obstacles.is_empty():
        setup_environment(track_points, obstacles, create_terrain)
    head_body = _body("Head", start, Vector2(70, 0) * SCALE, 7.1)
    _set_driver_material(head_body)
    head_body.contact_monitor = true
    head_body.max_contacts_reported = 8
    head_body.body_entered.connect(_on_head_hit)
    var chassis_size := Vector2(200, 50) * SCALE
    chassis = _body("Chassis", start, chassis_size, 100.0)
    _reset_body(chassis, start, float(pose["Body"][1]))
    chassis.inertia = chassis.mass * chassis_size.length_squared() / 12.0
    # The legacy builds the front wheel and its joint first. Preserve rear
    # and front indices for drive, contact, and suspension code.
    for i in [1, 0]:
        var wheel = _body("RearWheel" if i == 0 else "FrontWheel", start + WHEEL_OFFSETS[i], Vector2(WHEEL_RADIUS * 2, 0), 15.0)
        var wheel_name := "BackWheel" if i == 0 else "FrontWheel"
        _reset_body(wheel, start + WHEEL_OFFSETS[i], float(pose[wheel_name][1]))
        wheels.push_front(wheel)
        wheel.contact_monitor = true
        wheel.max_contacts_reported = 4
        wheel.add_collision_exception_with(chassis)
        chassis.add_collision_exception_with(wheel)
        var groove = GrooveJoint2D.new()
        groove.name = "RearSuspension" if i == 0 else "FrontSuspension"
        groove.position = wheel.position - Vector2(0, 10)
        groove.length = 20.0
        groove.initial_offset = 10.0
        add_child(groove)
        groove.node_a = groove.get_path_to(chassis)
        groove.node_b = groove.get_path_to(wheel)
        grooves.push_front(groove)
    wheels[0].add_collision_exception_with(wheels[1])
    wheels[1].add_collision_exception_with(wheels[0])
    _set_mounted_head_exceptions(true)
    _update_collision_filters()
    _sync_mounted_head()
    if native_world != null:
        var centers := PackedVector2Array()
        var angles := PackedFloat32Array()
        for definition in DRIVER_PARTS:
            centers.append(pose[definition[0]][0])
            angles.append(pose[definition[0]][1])
        for name in ["Body", "FrontWheel", "BackWheel"]:
            centers.append(pose[name][0])
            angles.append(pose[name][1])
        native_index = native_world.add_rider(start - BODY_OFFSET * SCALE, 50.0, centers, angles)
        set_physics_process(false)
        _read_native_state()

func setup_environment(track_points: Array[Vector2], obstacles: Array[Dictionary], create_terrain := true) -> void:
    var ground_material = PhysicsMaterial.new()
    # Godot combines these non-rough materials by taking the lower friction.
    # Ground 3 and tire 10 yield the original tire/ground pair's sqrt(10 * 0.9).
    ground_material.friction = 3.0
    if create_terrain:
        _create_terrain(track_points, ground_material)
    for obstacle in obstacles:
        if not OBSTACLE_SHAPES.has(obstacle.type): continue
        var body = StaticBody2D.new()
        body.name = "Obstacle_" + str(obstacle_bodies.size())
        body.position = Vector2(obstacle.x, _track_height(track_points, obstacle.x))
        var first_lane: int = obstacle.lane
        var last_lane = mini(4, first_lane + ceili(OBSTACLE_SHAPES[obstacle.type][0] / 100.0) - 1)
        body.collision_layer = 0
        for l in range(first_lane, last_lane + 1): body.collision_layer |= 2 << l
        body.collision_mask = 0
        body.physics_material_override = ground_material
        var shape = CollisionPolygon2D.new()
        shape.polygon = PackedVector2Array(OBSTACLE_SHAPES[obstacle.type][1])
        body.add_child(shape)
        add_child(body)
        var bounds := Rect2(body.position + shape.polygon[0], Vector2.ZERO)
        for vertex in shape.polygon:
            bounds = bounds.expand(body.position + vertex)
        obstacle_bodies.append({"bounds": bounds, "z": float(obstacle.lane) * 100.0,
            "width": OBSTACLE_SHAPES[obstacle.type][0]})

func _create_terrain(track_points: Array[Vector2], material: PhysicsMaterial) -> void:
    ground_body = StaticBody2D.new()
    ground_body.name = "Terrain"
    ground_body.collision_layer = 1
    ground_body.collision_mask = 0
    add_child(ground_body)
    # The legacy terrain uses one solid four-sided fixture per track segment.
    for i in range(1, track_points.size()):
        var left := track_points[i - 1]
        var right := track_points[i]
        if right.x <= left.x:
            continue
        var collision := CollisionShape2D.new()
        var shape := ConvexPolygonShape2D.new()
        shape.points = PackedVector2Array([left, right, Vector2(right.x, 1000), Vector2(left.x, 1000)])
        collision.shape = shape
        ground_body.add_child(collision)
    ground_body.physics_material_override = material

func _track_height(track_points: Array[Vector2], at_x: float) -> float:
    if track_points.is_empty():
        return 500.0
    if at_x <= track_points[0].x:
        return track_points[0].y
    for i in range(1, track_points.size()):
        if at_x < track_points[i].x:
            var a = track_points[i - 1]
            var b = track_points[i]
            return lerpf(a.y, b.y, (at_x - a.x) / maxf(1.0, b.x - a.x))
    return track_points[-1].y

static func bike_depths_overlap(first_lane: float, second_lane: float) -> bool:
    # A lane is 100 world units wide. Box2D accepts touching depth intervals.
    return absf(first_lane - second_lane) * 100.0 <= BIKE_DEPTH + 0.0001

func set_rider_index(index: int) -> void:
    # Godot 2D physics provides 32 collision layers (bits 0..31); layers 6..31 hold up to 26 riders.
    rider_layer = 1 << (FIRST_RIDER_LAYER + (index % 26))
    # The legacy ID is one-based and staggers recovery by two ms per bike.
    recovery_delay_ms = 2000 + (index + 1) * 2
    _update_collision_filters()

func set_nearby_riders(mask: int) -> void:
    if nearby_rider_layers == mask: return
    nearby_rider_layers = mask
    _update_collision_filters()

func obstacle_contacts_at(at: Vector2, depth: float) -> int:
    # The legacy lane guard probes a small AABB around the chassis center.
    const PROBE_RADIUS := 0.1 * SCALE * UNITS_PER_METER
    var probe := Rect2(at - Vector2.ONE * PROBE_RADIUS, Vector2.ONE * (2.0 * PROBE_RADIUS))
    var z := depth * 100.0 + 50.0
    var contacts := 0
    for obstacle in obstacle_bodies:
        if z + BIKE_DEPTH / 2.0 < obstacle.z or z - BIKE_DEPTH / 2.0 > obstacle.z + obstacle.width:
            continue
        if probe.intersects(obstacle.bounds, true):
            contacts += 1
    return contacts

func set_player_lane(lane: float) -> void:
    var z = lane * 100.0 + 50.0
    if native_index >= 0 and not is_equal_approx(native_depth, z):
        native_depth = z
        native_world.set_depth(native_index, z)
    var first_lane = clampi(floori((z - BIKE_DEPTH / 2.0) / 100.0), 0, 4)
    var last_lane = clampi(floori((z + BIKE_DEPTH / 2.0) / 100.0), 0, 4)
    var mask = 0
    for l in range(first_lane, last_lane + 1): mask |= 2 << l
    if lane_mask == mask: return
    lane_mask = mask
    _update_collision_filters()

func _update_collision_filters() -> void:
    if not is_instance_valid(chassis): return
    if native_world != null: return
    # Obstacle layers remain independent of the rider layers.
    var layer = rider_layer if rider_layer != 0 else lane_mask
    var mask = 1 | lane_mask | nearby_rider_layers
    var bike_mask = mask | rider_layer if ragdoll else mask
    chassis.collision_layer = layer
    chassis.collision_mask = bike_mask
    for wheel in wheels:
        wheel.collision_layer = layer
        wheel.collision_mask = bike_mask
    head_body.collision_layer = layer
    head_body.collision_mask = bike_mask
    for part_name in driver:
        var part: RigidBody2D = driver[part_name]
        part.collision_layer = layer if part_name in ["Head", "Chest"] else 0
        part.collision_mask = mask | rider_layer if part_name in ["Head", "Chest"] else (1 | lane_mask)

func _body(body_name: String, at: Vector2, size: Vector2, mass: float) -> RigidBody2D:
    var body = RigidBody2D.new()
    body.name = body_name
    body.position = at
    body.mass = mass
    body.can_sleep = false
    body.collision_layer = lane_mask
    body.collision_mask = 1 | lane_mask
    if native_world != null:
        body.freeze = true
        body.collision_layer = 0
        body.collision_mask = 0
    var material = PhysicsMaterial.new()
    material.friction = 10.0 if size.y == 0 else 0.5
    body.physics_material_override = material
    var shape = CollisionShape2D.new()
    if size.y == 0:
        var circle = CircleShape2D.new()
        circle.radius = size.x / 2.0
        shape.shape = circle
    else:
        var rect = RectangleShape2D.new()
        rect.size = size
        shape.shape = rect
    body.add_child(shape)
    add_child(body)
    return body

func _read_pose() -> void:
    var file = FileAccess.open("res://assets/driver/base.posang", FileAccess.READ)
    if file == null: return
    while not file.eof_reached():
        var fields = file.get_line().strip_edges().split(" ", false)
        if fields.size() >= 4:
            pose[fields[0]] = [Vector2(float(fields[1]), float(fields[2])), float(fields[3])]

func set_riding_pose(frame: Dictionary) -> void:
    riding_pose = frame
    if native_index >= 0:
        var centers := PackedVector2Array()
        var angles := PackedFloat32Array()
        for definition in DRIVER_PARTS:
            var part_pose := riding_part_pose(definition[0])
            centers.append(part_pose[0])
            angles.append(part_pose[1])
        native_world.set_riding_pose(native_index, centers, angles)
        _read_native_state()
        return
    if not ragdoll: _sync_mounted_head()

func riding_part_pose(part: String) -> Array:
    return riding_pose.get(part, pose.get(part, []))

func _sync_mounted_head() -> void:
    # The original keeps the circular head fixture active while mounted.
    # It can transmit an impact for the step before the rider bails.
    var head_pose := riding_part_pose("Head")
    if head_pose.is_empty(): return
    var offset: Vector2 = (head_pose[0] - BODY_OFFSET) * SCALE
    _reset_body(head_body, chassis.to_global(offset), chassis.rotation + float(head_pose[1]))

func _set_mounted_head_exceptions(mounted: bool) -> void:
    var bike_bodies: Array[RigidBody2D] = [chassis, wheels[0], wheels[1]]
    for body in bike_bodies:
        if mounted:
            head_body.add_collision_exception_with(body)
        else:
            head_body.remove_collision_exception_with(body)

func _set_driver_material(part: RigidBody2D) -> void:
    part.physics_material_override.friction = sqrt(0.75 * 0.9)
    part.physics_material_override.bounce = 0.75

func _physics_process(delta: float) -> void:
    if chassis == null: return
    var tick_ms := 16 if elapsed_ticks % 3 == 0 else 17
    elapsed_ticks += 1
    _apply_suspension(delta)
    if not ragdoll:
        _sync_mounted_head()
        var rpm = wheels[0].angular_velocity
        if heat_enabled:
            _update_engine_heat(delta)
        var effective_throttle: int = 0 if overheated else throttle
        var motor_factor: float = (1.5 * turbo_mult if boosting else 1.0) * (speed_mult + draft_bonus)
        var motor_target: float = motor_speed_limit * effective_throttle * motor_factor
        if effective_throttle == 0:
            if wheels[0].get_contact_count() > 0:
                wheels[0].apply_torque(-rpm * UNITS_PER_METER * UNITS_PER_METER)
        elif effective_throttle > 0 and rpm > -5.0:
            if rpm < motor_target:
                wheels[0].apply_torque((motor_target * 200.0 * accel_mult / 60.0) * UNITS_PER_METER * UNITS_PER_METER)
            else:
                wheels[0].angular_velocity = 0.0
        elif effective_throttle < 0 and rpm < 5.0:
            if rpm > motor_target:
                wheels[0].apply_torque((motor_target * 100.0 * accel_mult / 60.0) * UNITS_PER_METER * UNITS_PER_METER)
            else:
                wheels[0].angular_velocity = 0.0
        else:
            wheels[0].angular_velocity = 0.0
            wheels[1].angular_velocity = 0.0
        if jets != 0 and chassis.angular_velocity * jets < PI * air_mult:
            chassis.apply_torque(jets * 5.0 * air_mult * UNITS_PER_METER * UNITS_PER_METER / delta)
    else:
        _limit_driver_joints(delta)
        _advance_recovery(tick_ms)

func apply_bike_modifiers(mods: Dictionary) -> void:
    speed_mult = float(mods.get("speed_mult", 1.0))
    accel_mult = float(mods.get("accel_mult", 1.0))
    turbo_mult = float(mods.get("turbo_mult", 1.0))
    air_mult = float(mods.get("air_mult", 1.0))
    cool_mult = float(mods.get("cool_mult", 1.0))

func cool_engine(amount: float) -> void:
    heat = maxf(0.0, heat - amount)
    if overheated and heat <= 30.0:
        overheated = false
        overheat_timer = 0.0

func _update_engine_heat(delta: float) -> void:
    var airborne := not wheel_contact(0) and not wheel_contact(1)
    if overheated:
        overheat_timer -= delta
        heat = maxf(0.0, heat - 42.0 * cool_mult * delta)
        if overheat_timer <= 0.0 or heat <= 20.0:
            overheated = false
            overheat_timer = 0.0
        return
    if boosting:
        heat = minf(100.0, heat + (16.5 / maxf(0.5, cool_mult)) * delta)
    elif throttle > 0 and not airborne:
        heat = minf(82.0, heat + (3.0 / maxf(0.5, cool_mult)) * delta)
    else:
        var cooling := (28.0 if airborne else 20.0) * cool_mult
        heat = maxf(0.0, heat - cooling * delta)
    if heat >= 100.0:
        overheated = true
        overheat_timer = 2.0

func _advance_recovery(tick_ms: int) -> void:
    if ragdoll_elapsed_ms < 0: return
    ragdoll_elapsed_ms += tick_ms
    if ragdoll_elapsed_ms >= recovery_delay_ms:
        ragdoll_elapsed_ms = -1
        recovery_requested.emit()

func wheel_contact(index: int) -> bool:
    if native_index >= 0:
        return native_state.get("rear_contact" if index == 0 else "front_contact", false)
    return wheels[index].get_contact_count() > 0

func head_contact_count() -> int:
    if native_index >= 0:
        return int(native_state.get("head_contact", false))
    return head_body.get_contact_count()

func suspension_travel(index: int) -> float:
    if native_index >= 0:
        return native_state.get("rear_travel" if index == 0 else "front_travel", 0.0)
    return chassis.to_local(wheels[index].global_position).y - WHEEL_OFFSETS[index].y

func update_native_controls() -> void:
    native_world.set_controls(native_index, throttle, jets, boosting)

func update_native_physics(tick_ms: int) -> void:
    _read_native_state()
    if native_state.ragdoll and not ragdoll:
        bail()
    if ragdoll:
        _advance_recovery(tick_ms)

func _read_native_state() -> void:
    native_state = native_world.rider_state(native_index)
    if native_state.is_empty(): return
    chassis.global_transform = native_state.chassis
    chassis.linear_velocity = native_state.velocity
    chassis.angular_velocity = native_state.angular_velocity
    head_body.global_transform = native_state.head
    wheels[0].global_transform = native_state.rear_wheel
    wheels[1].global_transform = native_state.front_wheel
    if native_state.ragdoll:
        for name in driver:
            driver[name].global_transform = native_state.limbs[name]

func _limit_driver_joints(delta: float) -> void:
    # Godot 4.5's PinJoint2D limits measure the line between body centers.
    # The original revolute joint instead constrains child rotation relative
    # to parent rotation. Its reference angle cancels the authored parent
    # angle added to the limits, leaving the authored child angle as offset.
    for definition in DRIVER_PARTS:
        if not definition[5]: continue
        var child: RigidBody2D = driver[definition[0]]
        var parent: RigidBody2D = driver[definition[3]]
        var rest_angle := float(pose[definition[0]][1])
        var angle := wrapf(child.rotation - parent.rotation - rest_angle, -PI, PI)
        var lower := float(definition[6])
        var upper := float(definition[7])
        if angle > lower and angle < upper: continue
        var child_state := PhysicsServer2D.body_get_direct_state(child.get_rid())
        var parent_state := PhysicsServer2D.body_get_direct_state(parent.get_rid())
        if child_state == null or parent_state == null: continue
        var inverse_inertia := child_state.inverse_inertia + parent_state.inverse_inertia
        if inverse_inertia <= 0.0: continue
        var relative_velocity := child_state.angular_velocity - parent_state.angular_velocity
        var correction := clampf(clampf(angle, lower, upper) - angle,
            -RAGDOLL_MAX_ANGULAR_CORRECTION, RAGDOLL_MAX_ANGULAR_CORRECTION)
        var bias_speed := maxf(absf(correction) - RAGDOLL_ANGLE_SLOP, 0.0) * 0.2 / delta
        var target_velocity := maxf(relative_velocity, bias_speed) if angle <= lower else minf(relative_velocity, -bias_speed)
        if target_velocity == relative_velocity: continue
        var impulse := (target_velocity - relative_velocity) / inverse_inertia
        child.apply_torque_impulse(impulse)
        parent.apply_torque_impulse(-impulse)

func _apply_suspension(delta: float) -> void:
    # The two line-joint motors share a chassis. Solve their axial response
    # together so one wheel's impulse accounts for motion at the other mount.
    # The line joints are vertical in the authored chassis pose.
    var axis := Vector2.DOWN.rotated(chassis.rotation - float(pose["Body"][1]))
    var levers: Array[Vector2] = [wheels[0].global_position - chassis.global_position, wheels[1].global_position - chassis.global_position]
    var arms := Vector2(levers[0].cross(axis), levers[1].cross(axis))
    var chassis_inverse_mass := 1.0 / chassis.mass
    var inverse_mass := Vector2.ONE * chassis_inverse_mass + arms * arms / chassis.inertia
    var velocity_error := Vector2.ZERO
    var impulse_limit := Vector2.ZERO
    for i in wheels.size():
        var wheel: RigidBody2D = wheels[i]
        var translation_m: float = (levers[i].dot(axis) - WHEEL_OFFSETS[i].y) / UNITS_PER_METER
        var relative_speed := (wheel.linear_velocity - chassis.linear_velocity).dot(axis) - arms[i] * chassis.angular_velocity
        var motor_speed := -2.0 * minf(0.0, translation_m - 0.05) * UNITS_PER_METER
        velocity_error[i] = motor_speed - relative_speed
        impulse_limit[i] = 1000.0 * absf(translation_m - 0.05) / 0.2 * UNITS_PER_METER * delta
        var state := PhysicsServer2D.body_get_direct_state(wheel.get_rid())
        # Static ground absorbs the part of an axial impulse along its normal.
        var support := 0.0
        if state != null:
            for contact in state.get_contact_count():
                if state.get_contact_collider_object(contact) is StaticBody2D:
                    support = maxf(support, clampf(-axis.dot(state.get_contact_local_normal(contact)), 0.0, 1.0))
        inverse_mass[i] += (1.0 - support * support) / wheel.mass

    var coupling := chassis_inverse_mass + arms.x * arms.y / chassis.inertia
    var determinant := inverse_mass.x * inverse_mass.y - coupling * coupling
    var impulse := velocity_error / inverse_mass
    if determinant > 0.00000001:
        impulse = (Vector2(inverse_mass.y, inverse_mass.x) * velocity_error - coupling * Vector2(velocity_error.y, velocity_error.x)) / determinant
    impulse.x = clampf(impulse.x, -impulse_limit.x, impulse_limit.x)
    impulse.y = clampf((velocity_error.y - coupling * impulse.x) / inverse_mass.y, -impulse_limit.y, impulse_limit.y)
    impulse.x = clampf((velocity_error.x - coupling * impulse.y) / inverse_mass.x, -impulse_limit.x, impulse_limit.x)
    for i in wheels.size():
        var force := axis * (impulse[i] / delta)
        wheels[i].apply_central_force(force)
        chassis.apply_force(-force, levers[i])

func bail() -> void:
    _bail_from_pose(riding_pose)

func _bail_from_pose(impact_pose: Dictionary) -> void:
    if ragdoll or pose.is_empty(): return
    ragdoll = true
    ride_boost.reset_jump()
    ragdoll_elapsed_ms = 0
    if native_index >= 0:
        native_world.bail(native_index)
        driver["Head"] = head_body
        for definition in DRIVER_PARTS:
            if definition[0] != "Head":
                driver[definition[0]] = _body(definition[0], Vector2.ZERO, definition[1] * SCALE, definition[2])
        riding_pose = {}
        _read_native_state()
        return
    var inherited_velocity := chassis.linear_velocity
    var inherited_spin := chassis.angular_velocity
    # The original assigns chassis momentum to every active segment on bail.
    for wheel in wheels:
        wheel.linear_velocity = inherited_velocity
        wheel.angular_velocity = inherited_spin
    for definition in DRIVER_PARTS:
        var part_name: String = definition[0]
        var part_pose: Array = pose[part_name]
        var part_offset: Vector2 = (part_pose[0] - BODY_OFFSET) * SCALE
        var part_position := chassis.to_global(part_offset)
        var part_rotation := chassis.rotation + float(part_pose[1])
        var part: RigidBody2D
        if part_name == "Head":
            part = head_body
            _reset_body(part, part_position, part_rotation)
        else:
            part = _body(part_name, part_position, definition[1] * SCALE, definition[2])
            part.rotation = part_rotation
            _set_driver_material(part)
        part.linear_velocity = inherited_velocity
        part.angular_velocity = inherited_spin
        driver[part_name] = part
    # The original filters collisions between segments of the same driver.
    for part in driver.values():
        for other in driver.values():
            if part != other: part.add_collision_exception_with(other)
    _set_mounted_head_exceptions(false)
    _update_collision_filters()
    for definition in DRIVER_PARTS:
        var parent_name: String = definition[3]
        if parent_name.is_empty(): continue
        var child: RigidBody2D = driver[definition[0]]
        var parent: RigidBody2D = driver[parent_name]
        var pin = PinJoint2D.new()
        pin.name = str(definition[0]) + "Joint"
        pin.position = child.position + (definition[4] * SCALE).rotated(chassis.rotation)
        add_child(pin)
        pin.node_a = pin.get_path_to(parent)
        pin.node_b = pin.get_path_to(child)
        driver_joints.append(pin)

    # The original ragdoll joints keep their base-pose anchors when the
    # animated limbs become physical. Position them after binding the joints.
    if not impact_pose.is_empty():
        for part_name in driver:
            if not impact_pose.has(part_name): continue
            var part: RigidBody2D = driver[part_name]
            var part_pose: Array = impact_pose[part_name]
            var offset: Vector2 = (part_pose[0] - BODY_OFFSET) * SCALE
            var transform := Transform2D(chassis.rotation + float(part_pose[1]), chassis.to_global(offset))
            PhysicsServer2D.body_set_state(part.get_rid(), PhysicsServer2D.BODY_STATE_TRANSFORM, transform)
            part.global_transform = transform
    if not riding_pose.is_empty():
        set_riding_pose({})

func _on_head_hit(body: Node2D) -> void:
    if ragdoll or body == chassis: return
    if body is RigidBody2D and (wheels.has(body) or body in driver.values()): return
    if body is PhysicsBody2D:
        call_deferred("_bail_from_pose", riding_pose)

func shift_x(amount: float) -> void:
    if chassis == null: return
    if native_index >= 0:
        native_world.shift_rider(native_index, amount)
        _read_native_state()
        return
    var bodies: Array[RigidBody2D] = [chassis]
    bodies.append_array(wheels)
    if ragdoll:
        for part in driver.values(): bodies.append(part)
    else:
        bodies.append(head_body)
    for body in bodies:
        var transform = body.global_transform
        transform.origin.x += amount
        PhysicsServer2D.body_set_state(body.get_rid(), PhysicsServer2D.BODY_STATE_TRANSFORM, transform)
        body.global_transform = transform

func reset_at(start: Vector2) -> void:
    for joint in driver_joints:
        remove_child(joint)
        joint.queue_free()
    driver_joints.clear()
    for part in driver.values():
        if part == head_body:
            continue
        remove_child(part)
        part.queue_free()
    driver.clear()
    ragdoll = false
    ragdoll_elapsed_ms = 0
    riding_pose = {}
    lane_delta = 0
    motor_speed_limit = 50.0
    heat = 0.0
    overheated = false
    overheat_timer = 0.0
    draft_bonus = 0.0
    if native_index >= 0:
        native_world.reset_rider(native_index, start - BODY_OFFSET * SCALE)
        _read_native_state()
        return
    _set_mounted_head_exceptions(true)
    _update_collision_filters()
    _reset_body(chassis, start, float(pose["Body"][1]))
    for i in wheels.size():
        var wheel_name := "BackWheel" if i == 0 else "FrontWheel"
        _reset_body(wheels[i], start + WHEEL_OFFSETS[i], float(pose[wheel_name][1]))
    _sync_mounted_head()

func _reset_body(body: RigidBody2D, at: Vector2, rotation := 0.0) -> void:
    var transform = Transform2D(rotation, at)
    PhysicsServer2D.body_set_state(body.get_rid(), PhysicsServer2D.BODY_STATE_TRANSFORM, transform)
    PhysicsServer2D.body_set_state(body.get_rid(), PhysicsServer2D.BODY_STATE_LINEAR_VELOCITY, Vector2.ZERO)
    PhysicsServer2D.body_set_state(body.get_rid(), PhysicsServer2D.BODY_STATE_ANGULAR_VELOCITY, 0.0)
    body.global_transform = transform
    body.linear_velocity = Vector2.ZERO
    body.angular_velocity = 0.0
