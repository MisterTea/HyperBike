extends SceneTree

const EXTENSION := "res://native/bin/hyperbike_native_physics.gdextension"
const FIRST_TRACK := preload("res://main.tscn")

var pose_centers := PackedVector2Array()
var pose_angles := PackedFloat32Array()

func _initialize() -> void:
    call_deferred("run_checks")

func load_pose() -> void:
    var file := FileAccess.open("res://assets/driver/base.posang", FileAccess.READ)
    var pose := {}
    while not file.eof_reached():
        var fields := file.get_line().strip_edges().split(" ", false)
        if fields.size() >= 4:
            pose[fields[0]] = [Vector2(float(fields[1]), float(fields[2])), float(fields[3])]
    for part in ArticulatedBike.DRIVER_PARTS:
        pose_centers.append(pose[part[0]][0])
        pose_angles.append(pose[part[0]][1])
    for part in ["Body", "FrontWheel", "BackWheel"]:
        pose_centers.append(pose[part][0])
        pose_angles.append(pose[part][1])

func run_checks() -> void:
    if not ClassDB.class_exists("LegacyBikeWorld"):
        var status := GDExtensionManager.load_extension(EXTENSION)
        if status != GDExtensionManager.LOAD_STATUS_OK:
            push_error("Build the native solver before running this test: %s" % EXTENSION)
            quit(1)
            return
    load_pose()
    var game := FIRST_TRACK.instantiate()
    root.add_child(game)
    var track := PackedVector2Array(game.points)
    var boulder: Dictionary = game.obstacles[0]
    var boulder_origin := Vector2(boulder.x, game.ground(boulder.x))
    game.free()

    var world: Object = ClassDB.instantiate("LegacyBikeWorld")
    if not world.reset(track):
        fail("The original track geometry must load into the Box2D world")
        return
    var boulder_shape := PackedVector2Array(ArticulatedBike.OBSTACLE_SHAPES["Boulder"][1])
    if not world.add_obstacle(boulder_origin, boulder_shape, 0.0, 100.0):
        fail("The original first-track boulder must load")
        return
    var rider: int = world.add_rider(Vector2(200, 300), 50.0, pose_centers, pose_angles)
    for tick in 60:
        world.step()
    var settled: Dictionary = world.rider_state(rider)
    print("BOX2D GRID 60 ", settled)
    if not settled.rear_contact or not settled.front_contact:
        fail("Both wheels must contact the track by the original grid sample")
        return
    if absf(settled.chassis.origin.y + 45.0 - 516.0) > 2.0:
        fail("Grid settle height must agree with the original trace")
        return
    if absf(settled.rear_travel + 10.5) > 1.0 or absf(settled.front_travel + 10.5) > 1.0:
        fail("Native suspension travel must agree with the original grid trace")
        return

    world.set_controls(rider, 1, 0, false)
    for tick in 180:
        world.step()
    var driven: Dictionary = world.rider_state(rider)
    if driven.chassis.origin.x < 1200 or driven.velocity.x < 500:
        fail("The original rear-wheel motor must drive the chassis")
        return
    if not check_native_ragdoll(world, rider):
        return

    if not check_quick_race_grid(track, boulder_origin, boulder_shape):
        return
    var same_lane := pushed_distance(50.0)
    var adjacent_lane := pushed_distance(150.0)
    print("BOX2D PUSH same lane %.3f, adjacent lane %.3f" % [same_lane, adjacent_lane])
    if same_lane < 100.0 or absf(adjacent_lane) > 1.0:
        fail("Original depth filtering must allow contact only in overlapping lanes")
        return
    print("PASS native Box2D terrain, suspension, motor, lane filtering, ragdoll and reset")
    quit()

func check_quick_race_grid(track: PackedVector2Array, boulder_origin: Vector2,
        boulder_shape: PackedVector2Array) -> bool:
    var world: Object = ClassDB.instantiate("LegacyBikeWorld")
    world.reset(track)
    var added: bool = world.add_obstacle(boulder_origin, boulder_shape, 0.0, 100.0)
    if not added:
        fail("The starting grid requires the first track's boulder")
        return false
    for id in 20:
        var x := floorf(float(19 - id) / 5.0) * 200.0
        world.add_rider(Vector2(x, 300), float(id % 5) * 100.0 + 50.0, pose_centers, pose_angles)
    world.step()
    for id in 20:
        if id != 10:
            world.set_controls(id, 1, 0, false)
    for tick in range(2, 121):
        world.step()
    var state: Dictionary = world.rider_state(10)
    print("BOX2D FULL GRID 120 ", state.chassis.origin, " ", state.velocity)
    if absf(state.chassis.origin.x - 258.0) > 5.0:
        fail("Native grid launch must reproduce the original player x=258 at tick 120")
        return false
    return true

func check_native_ragdoll(world: Object, rider: int) -> bool:
    var mounted: Dictionary = world.rider_state(rider)
    var centers := pose_centers.slice(0, 12)
    var angles := pose_angles.slice(0, 12)
    centers[0].y -= 12.0
    if not world.set_riding_pose(rider, centers, angles):
        fail("The native rider must accept an animated driver pose")
        return false
    var presented: Dictionary = world.rider_state(rider)
    world.bail(rider)
    var crashed: Dictionary = world.rider_state(rider)
    if not crashed.ragdoll or crashed.limbs.size() != 12 or crashed.limbs.Head.origin.distance_to(presented.head.origin) > 0.01:
        fail("All twelve native ragdoll bodies must activate at the riding pose")
        return false
    for tick in 30:
        world.step()
    crashed = world.rider_state(rider)
    if crashed.head.origin.distance_to(mounted.head.origin) < 10.0:
        fail("The native head must move freely after a bail")
        return false
    world.reset_rider(rider, Vector2(200, 300))
    var reset: Dictionary = world.rider_state(rider)
    if reset.ragdoll or reset.velocity.length() > 0.01 or reset.chassis.origin.distance_to(Vector2(200, 255)) > 0.01:
        fail("Recovery must restore the native chassis pose and clear its velocity")
        return false
    return true

func pushed_distance(rear_depth: float) -> float:
    var world: Object = ClassDB.instantiate("LegacyBikeWorld")
    world.reset(PackedVector2Array([Vector2(-2000, 500), Vector2(20000, 500)]))
    var front: int = world.add_rider(Vector2(200, 300), 50.0, pose_centers, pose_angles)
    var rear: int = world.add_rider(Vector2(0, 300), rear_depth, pose_centers, pose_angles)
    for tick in 100:
        world.step()
    var start: float = world.rider_state(front).chassis.origin.x
    world.set_controls(rear, 1, 0, false)
    for tick in 180:
        world.step()
    return world.rider_state(front).chassis.origin.x - start

func fail(reason: String) -> void:
    push_error(reason)
    quit(1)
