extends Node2D

const BIKE_COLORS = [Color(0.5, 0, 0), Color(0, 0.5, 0), Color(0, 0, 0.5), Color.RED, Color.GREEN, Color.BLUE, Color(0.5, 0.5, 0), Color(0, 0.5, 0.5), Color(0.5, 0, 0.5), Color.YELLOW, Color.CYAN, Color.MAGENTA, Color.BLACK, Color.WHITE]
const WHEEL_COLORS = [Color.RED, Color.GREEN, Color.BLUE, Color.YELLOW, Color.MAGENTA]
const PLAYER_INDEX := 10
const RIDER_COUNT := 20
const MAX_CONFIGURED_RIDERS := 100
const MAX_OFFLINE_RIDERS := 25
const GRID_CHASSIS_Y := 300.0 + ArticulatedBike.BODY_OFFSET.y * ArticulatedBike.SCALE
const DEFAULT_GRID_TRACK := [Vector2(-2000, 500), Vector2(52000, 500)]
const TRACKS = [
    "PracticeTrack", "ExFirst", "AfraidOfHeights", "LearnEnergizers", "MyTrack", "test",
    "CoastalRidge", "CanyonRun", "SkylineStunts", "MuddyGauntlet", "HyperFinale",
]
const BODY = preload("res://assets/bike/moto_body.png")
const FRONT = preload("res://assets/bike/moto_wheel_front.png")
const REAR = preload("res://assets/bike/moto_wheel_rear.png")
const HEAD = preload("res://assets/driver/driver_head.png")
const RIDER = preload("res://assets/driver/driver_body.png")
const UPPER_LEG = preload("res://assets/driver/driver_leg_up.png")
const LOWER_LEG = preload("res://assets/driver/driver_leg_down.png")
const FOOT = preload("res://assets/driver/driver_feet.png")
const UPPER_ARM = preload("res://assets/driver/driver_arm.png")
const LOWER_ARM = preload("res://assets/driver/driver_hand.png")
const BODY_COLOR = preload("res://assets/bike/moto_body_2.png")
const RIDER_COLOR = preload("res://assets/driver/driver_body_2.png")
const HEAD_COLOR = preload("res://assets/driver/driver_head_2.png")
const BIKE_SPRITES = [
    ["FootLeft", FOOT, null], ["LowerLegLeft", LOWER_LEG, null],
    ["UpperLegLeft", UPPER_LEG, null], ["UpperArmLeft", UPPER_ARM, null],
    ["LowerArmLeft", LOWER_ARM, null], ["BackWheel", REAR, null],
    ["FrontWheel", FRONT, null], ["Body", BODY, BODY_COLOR],
    ["Chest", RIDER, RIDER_COLOR], ["Head", HEAD, HEAD_COLOR],
    ["FootRight", FOOT, null], ["LowerLegRight", LOWER_LEG, null],
    ["UpperLegRight", UPPER_LEG, null], ["UpperArmRight", UPPER_ARM, null],
    ["LowerArmRight", LOWER_ARM, null],
]
const RIDER_SHADOW := Color(0, 0, 0, 50.0 / 255.0)
const LANDSCAPES = ["motocross1", "motocross2", "motocross3"]
const SCREEN_W := 1024.0
const SCREEN_H := 768.0
const TRACK_LANE_SPAN := 250.0
const TRACK_BANK_BOTTOM := 750.0
const ENGINE_SMOKE = preload("res://assets/particles/EngineSmoke.png")
const DIRT_PARTICLE = preload("res://assets/particles/Dirt.png")
const GAUGE = preload("res://assets/gui/manometer_1.png")
const SPEED_LEVEL = preload("res://assets/gui/SpeedLevel.png")
const BOOST_LEVEL = preload("res://assets/gui/BoostLevel.png")
const BOOST_ACTIVE_LEVEL = preload("res://assets/gui/BoostLevelWhite.png")
const AWESOME_JUMP_TEX = preload("res://assets/gui/AwesomeJump.png")
const GOOD_JUMP_TEX = preload("res://assets/gui/GoodJump.png")
const BAD_JUMP_TEX = preload("res://assets/gui/BadJump.png")
const GAME_FONT = preload("res://assets/gui/MegalopolisExtra.otf")
const MENU_BACKGROUND = preload("res://assets/gui/background_main_menu.png")
const WORLDMAP_BACKGROUND = preload("res://assets/gui/background_worldmap_menu.png")
const FIRST_PLACE_TEX = preload("res://assets/gui/1st.png")
const SECOND_PLACE_TEX = preload("res://assets/gui/2nd.png")
const THIRD_PLACE_TEX = preload("res://assets/gui/3rd.png")
const RACE_OVER_TEX = preload("res://assets/gui/RaceOver.png")
const MENU_BUTTON_SPECS = [
    {"id": "practice", "pos": Vector2(700, 30), "normal": preload("res://assets/gui/PracticeButton.png"), "hover": preload("res://assets/gui/PracticeButtonHover.png")},
    {"id": "quick_race", "pos": Vector2(700, 80), "normal": preload("res://assets/gui/QuickRaceButton.png"), "hover": preload("res://assets/gui/QuickRaceButtonHover.png")},
    {"id": "singleplayer", "pos": Vector2(700, 130), "normal": preload("res://assets/gui/SingleplayerButton.png"), "hover": preload("res://assets/gui/SingleplayerButtonHover.png")},
    {"id": "replay", "pos": Vector2(700, 350), "normal": preload("res://assets/gui/ReplayButton.png"), "hover": preload("res://assets/gui/ReplayButtonHover.png")},
    {"id": "options", "pos": Vector2(700, 420), "normal": preload("res://assets/gui/OptionsButton.png"), "hover": preload("res://assets/gui/OptionsButtonHover.png")},
    {"id": "editor", "pos": Vector2(700, 490), "normal": preload("res://assets/gui/EditorButton.png"), "hover": preload("res://assets/gui/EditorButtonHover.png")},
    {"id": "quit", "pos": Vector2(700, 650), "normal": preload("res://assets/gui/QuitButton.png"), "hover": preload("res://assets/gui/QuitButtonHover.png")},
]
const EDITOR_OBSTACLES = ["Boulder", "SmallBoulder", "Ramp", "DoubleRamp", "LogRamp", "Energizer"]
const DIFFICULTIES = [
    {"name": "Casual", "ai_speed": 0.92, "flashbacks": 5},
    {"name": "Pro", "ai_speed": 1.00, "flashbacks": 3},
    {"name": "Legend", "ai_speed": 1.08, "flashbacks": 1},
]
const CHAMPIONSHIP_POINTS := [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
const TOUCH_BUTTONS := [
    {"id": "up", "label": "UP", "key": KEY_UP, "hold": true, "rect": Rect2(90, 560, 74, 62), "color": Color(0.18, 0.28, 0.42, 0.68)},
    {"id": "down", "label": "DN", "key": KEY_DOWN, "hold": true, "rect": Rect2(90, 686, 74, 62), "color": Color(0.18, 0.28, 0.42, 0.68)},
    {"id": "left", "label": "<", "key": KEY_LEFT, "hold": true, "rect": Rect2(14, 623, 74, 62), "color": Color(0.18, 0.28, 0.42, 0.68)},
    {"id": "right", "label": ">", "key": KEY_RIGHT, "hold": true, "rect": Rect2(166, 623, 74, 62), "color": Color(0.18, 0.28, 0.42, 0.68)},
    {"id": "gas", "label": "GAS", "key": KEY_X, "hold": true, "rect": Rect2(894, 636, 114, 112), "color": Color(0.16, 0.62, 0.28, 0.72)},
    {"id": "brake", "label": "BRK", "key": KEY_Z, "hold": true, "rect": Rect2(786, 668, 96, 80), "color": Color(0.72, 0.22, 0.18, 0.72)},
    {"id": "boost", "label": "TURBO", "key": KEY_SPACE, "hold": false, "rect": Rect2(894, 540, 114, 82), "color": Color(0.14, 0.56, 0.78, 0.74)},
    {"id": "stunt", "label": "STUNT", "key": KEY_S, "hold": false, "rect": Rect2(786, 574, 96, 80), "color": Color(0.74, 0.54, 0.12, 0.72)},
    {"id": "rewind", "label": "REW", "key": KEY_F, "hold": false, "rect": Rect2(704, 678, 72, 70), "color": Color(0.24, 0.44, 0.74, 0.72)},
    {"id": "bail", "label": "BAIL", "key": KEY_C, "hold": false, "rect": Rect2(704, 596, 72, 68), "color": Color(0.32, 0.22, 0.28, 0.70)},
    {"id": "menu", "label": "MENU", "key": KEY_ESCAPE, "hold": false, "rect": Rect2(950, 10, 64, 30), "color": Color(0.12, 0.14, 0.20, 0.75)},
]
enum GameMode { QUICK_RACE, PRACTICE, SINGLEPLAYER, REPLAY, EDITOR, TIME_TRIAL, ELIMINATOR, STUNT_JAM, MULTIPLAYER }
enum MenuScreen { MAIN, SINGLEPLAYER, OPTIONS, GARAGE, RESULTS, MULTIPLAYER }
const ENGINE_SOUND = preload("res://assets/sound/engine.ogg")
const INJURY_OVERLAY = preload("res://assets/gui/Injury.png")
const GRUNT_SOUNDS: Array[AudioStream] = [
    preload("res://assets/sound/Grunt1.wav"), preload("res://assets/sound/Grunt2.wav"),
    preload("res://assets/sound/Grunt3.wav"), preload("res://assets/sound/Grunt4.wav"),
]
const OBSTACLE_VISUALS = {
    "Boulder": {"sprites": [["Boulder", 0.0]], "origin": Vector2(0, 153)},
    "SmallBoulder": {"sprites": [["SmallBoulder", 0.0]], "origin": Vector2(0, 30)},
    "Ramp": {"sprites": [["Ramp", 0.0]], "origin": Vector2(3, 120)},
    "DoubleRamp": {"sprites": [["DoubleRamp", 0.0]], "origin": Vector2(3, 120)},
    "LogRamp": {"sprites": [["LogRamp", 0.0]], "origin": Vector2(9, 150)},
    "Roadblock": {"sprites": [["RoadblockBack", 0.0], ["RoadblockFront", 200.0]], "origin": Vector2(13, 100)},
    "Trunks2": {"sprites": [["Trunks2", 0.0]], "origin": Vector2(9, 150)},
    "WaterHazard": {"sprites": [["Water", 0.0]], "origin": Vector2(0, 0)},
    "WideWaterHazard": {"sprites": [["Water", 0.0]], "origin": Vector2(0, 0)},
    "MudPit": {"sprites": [["mudpit", 0.0]], "origin": Vector2(0, 0)},
    "Energizer": {"sprites": [], "origin": Vector2.ZERO},
}
var obstacle_textures: Dictionary = {}
var landscape_index := 0
var track_top_tex: Texture2D
var track_side_tex: Texture2D
var landscape_bg: Array[Dictionary] = []
var landscape_fg: Array[Dictionary] = []
var random_names: Array[String] = []
var particles: Array[Dictionary] = []
var jump_banner_tex: Texture2D
var jump_banner_time := 0.0
var points: Array[Vector2] = []
var obstacles: Array[Dictionary] = []
var track_index: int = 0
var length: float = 1.0
var x: float = 0.0
var height: float = 0.0
var vertical_speed: float = 0.0
var speed: float = 0.0
var angle: float = 0.0
var angular_velocity: float = 0.0
var lane: int = 0
var lane_position: float = 0.0
var lap: int = 0
var boost: float:
    get:
        return physical_bike.ride_boost.meter / 100.0
var elapsed: float = 0.0
var finished: bool = false
var finish_tick := 0
var post_finish_rider: Dictionary = {}
var ending_elapsed_ms := 0
var race_ended: bool = false
var grounded: bool = true
var camera_x: float = 0.0
var camera_y: float = 0.0
var camera_bg_x: float = 0.0
var camera_prev_bg_x: float = 0.0
var camera_zoom: float = 1.0
var rivals: Array[Dictionary] = []
var race_order: Array[int] = []
var race_progress: Array[Vector2i] = []
var rider_ranks: Array[int] = []
var player_index: int = PLAYER_INDEX
var player_rank := 1
var message: String = ""
var message_time: float = 0.0
var stunt_frames: Array[Dictionary] = []
var stunt_tick := -1
var engine_player: AudioStreamPlayer
var grunt_player: AudioStreamPlayer
var injury_alpha := 0
var physical_bike: ArticulatedBike
const LEGACY_INPUT_DELAY := 5
const NATIVE_EXTENSION := "res://native/bin/hyperbike_native_physics.gdextension"
const HELD_RACE_KEYS: Array[Key] = [KEY_X, KEY_Z, KEY_LEFT, KEY_RIGHT, KEY_UP, KEY_DOWN]
const PRESSED_RACE_KEYS: Array[Key] = [KEY_SPACE, KEY_C, KEY_S]

var queued_race_keys: Dictionary = {}
var held_race_keys: Dictionary = {}
var comparison_drive: bool = false
var native_world: Object
var comparison_tick: int = 0
var comparison_lane_tick: int = -1
var comparison_movie_frames: int = -1
var comparison_bail_tick: int = -1
var game_mode: int = GameMode.QUICK_RACE
var menu_screen: int = MenuScreen.MAIN
var configured_rider_count := RIDER_COUNT
var practice_stage := 0
var practice_prompt := ""
var circuits: Array[Dictionary] = []
var circuit_index := 0
var last_replay_track := 0
var last_replay_events: Array[Array] = []
var replay_cursor := 0
var editor_obstacle_index := 0
var mouse_pos := Vector2.ZERO
var sound_muted := false
var progression := Progression.new()
var skill_chain := SkillChain.new()
var flashback := FlashbackBuffer.new()
var enhanced_mechanics := false
var difficulty_index := 1
var countdown_timer: float = 0.0
var launch_bonus_checked := false
var lap_start_time: float = 0.0
var best_lap_time: float = 0.0
var last_lap_split: float = 0.0
var lap_split_timer: float = 0.0
var nemesis_id := -1
var nemesis_name := ""
var nemesis_alert_timer: float = 0.0
var flashback_banner_timer: float = 0.0
var drafting_active := false
var eliminator_timer: float = 15.0
var eliminator_alert := ""
var eliminator_alert_timer: float = 0.0
var stunt_jam_timer: float = 60.0
var circuit_stage := 0
var circuit_points := 0
var last_race_summary: Dictionary = {}
var netplay := NetplayManager.new()
var mp_peer_slots: Dictionary = {}
var mp_slot_to_peer: Dictionary = {}
var mp_remote_inputs: Dictionary = {}
var mp_pending_edges: int = 0
var mp_room_input: String = "GLOBAL"
var mp_name_input: String = "PLAYER"
var mp_url_input: String = ""
var mp_edit_field: int = 0
var mp_is_client: bool = false
var mp_is_spectating: bool = false
var mp_spectate_slot: int = 0
var mp_intermission_timer: float = 0.0
var mp_auto_live: bool = false
var ice_http: HTTPRequest
var touch_controls_mode: int = 0 # 0 = AUTO, 1 = ON, 2 = OFF
var touch_detected: bool = false
var active_touches: Dictionary = {} # finger_index -> button_id
var touch_held_counts: Dictionary = {} # key -> count of active fingers holding it

func _ready():
    texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
    if OS.has_environment("HYPERBIKE_MUTE") or "--mute" in OS.get_cmdline_user_args():
        sound_muted = true
        AudioServer.set_bus_mute(0, true)
    get_window().focus_exited.connect(_release_race_keys)
    comparison_drive = "--comparison-drive" in OS.get_cmdline_user_args()
    enhanced_mechanics = not comparison_drive and DisplayServer.get_name() != "headless"
    touch_detected = _detect_touchscreen()
    progression.persistence_enabled = enhanced_mechanics
    progression.load_profile()
    mp_url_input = NetplayManager.default_signal_url()
    ice_http = HTTPRequest.new()
    add_child(ice_http)
    ice_http.request_completed.connect(_on_ice_http_completed)
    netplay.status_changed.connect(func(_t): queue_redraw())
    netplay.lobby_changed.connect(_on_net_lobby_changed)
    netplay.race_started.connect(_on_net_race_started)
    netplay.spectate_started.connect(_on_net_spectate_started)
    netplay.next_round_queued.connect(_on_net_next_round_queued)
    netplay.peer_left_race.connect(_on_net_peer_left_race)
    netplay.host_migrated.connect(_on_net_host_migrated)
    netplay.input_received.connect(_on_net_input_received)
    netplay.snapshot_received.connect(_on_net_snapshot_received)
    netplay.disconnected.connect(func(_r): queue_redraw())
    if "--native-physics" in OS.get_cmdline_user_args():
        if not ClassDB.class_exists("LegacyBikeWorld"):
            GDExtensionManager.load_extension(NATIVE_EXTENSION)
        if not ClassDB.class_exists("LegacyBikeWorld"):
            push_error("Build the native Box2D extension before using --native-physics")
            get_tree().quit(1)
            return
        native_world = ClassDB.instantiate("LegacyBikeWorld")
    if OS.has_environment("HYPERBIKE_COMPARE_BAIL_TICK"):
        comparison_bail_tick = int(OS.get_environment("HYPERBIKE_COMPARE_BAIL_TICK"))
    load_stunt_frames()
    engine_player = AudioStreamPlayer.new()
    var engine_stream = ENGINE_SOUND.duplicate()
    engine_stream.loop = true
    engine_player.stream = engine_stream
    engine_player.volume_db = -22.0
    add_child(engine_player)
    grunt_player = AudioStreamPlayer.new()
    add_child(grunt_player)
    for key in OBSTACLE_VISUALS:
        for entry in OBSTACLE_VISUALS[key].sprites:
            var tex_name: String = entry[0]
            if not obstacle_textures.has(tex_name):
                obstacle_textures[tex_name] = load("res://assets/obstacles/" + tex_name + ".png")
    _load_random_names()
    _load_circuits()
    load_landscape(LANDSCAPES[landscape_index])
    load_track()
    mp_auto_live = (OS.has_feature("web") or "--auto-join-live" in OS.get_cmdline_user_args()) and not comparison_drive
    if mp_auto_live:
        if not random_names.is_empty():
            mp_name_input = random_names[randi() % random_names.size()]
        finished = true
        race_ended = true
        menu_screen = MenuScreen.MULTIPLAYER
        _fetch_ice_servers()
        netplay.join_continuous(mp_url_input, "GLOBAL", mp_name_input, 6, MAX_CONFIGURED_RIDERS)
    elif not comparison_drive:
        finished = true
        race_ended = true

func _load_random_names() -> void:
    random_names.clear()
    var file = FileAccess.open("res://assets/data/RandomNames.dat", FileAccess.READ)
    if file == null: return
    while not file.eof_reached():
        var fields := file.get_line().strip_edges().split(" ", false)
        if fields.size() >= 1 and not fields[0].is_empty():
            random_names.append(fields[0])

func _load_circuits() -> void:
    circuits.clear()
    var file := FileAccess.open("res://assets/data/Circuits.dat", FileAccess.READ)
    if file == null: return
    var current_name := ""
    var current_tracks: Array[String] = []
    while not file.eof_reached():
        var line := file.get_line().strip_edges()
        if line.is_empty(): continue
        if line == "__ALL_DONE__": break
        if line == "__CIRCUIT_DONE__":
            if not current_name.is_empty() and not current_tracks.is_empty():
                circuits.append({"name": current_name, "tracks": current_tracks.duplicate()})
            current_name = ""
            current_tracks.clear()
        elif line.ends_with("__NAME_DONE__"):
            current_name = line.replace("__NAME_DONE__", "").strip_edges()
        else:
            current_tracks.append(line)

func _resolve_landscape_texture(raw_path: String) -> Texture2D:
    var normalized := raw_path.strip_edges().replace("\\", "/")
    if normalized.begins_with("Gfx/Landscapes/"):
        normalized = normalized.substr("Gfx/Landscapes/".length())
    var slash := normalized.find("/")
    if slash < 0: return null
    var dir_name := normalized.substr(0, slash)
    var file_name := normalized.substr(slash + 1)
    var dir_path := "res://assets/landscapes/" + dir_name
    var target_lower := file_name.to_lower()
    var dir := DirAccess.open(dir_path)
    if dir != null:
        for f in dir.get_files():
            if f.to_lower() == target_lower:
                return load(dir_path + "/" + f)
    var exact := dir_path + "/" + file_name
    if ResourceLoader.exists(exact):
        return load(exact)
    return null

func load_landscape(landscape_name: String) -> void:
    landscape_bg.clear()
    landscape_fg.clear()
    var file := FileAccess.open("res://assets/landscapes/" + landscape_name + "/Landscape.dat", FileAccess.READ)
    if file == null: return
    var tokens: Array[String] = []
    while not file.eof_reached():
        var line := file.get_line().strip_edges()
        if line.is_empty(): continue
        if line == "__FINISHED__": break
        tokens.append(line)
    if tokens.size() < 2: return
    track_top_tex = _resolve_landscape_texture(tokens[0])
    track_side_tex = _resolve_landscape_texture(tokens[1])
    var idx := 2
    while idx + 3 < tokens.size():
        var tex := _resolve_landscape_texture(tokens[idx])
        var is_fg := int(tokens[idx + 1])
        var speedup := float(tokens[idx + 2])
        var dims := tokens[idx + 3].split(" ", false)
        idx += 4
        if tex == null or dims.size() < 2: continue
        var ymin := float(dims[0])
        var layer_h := float(dims[1])
        var xsize := tex.get_width() * (layer_h / maxf(1.0, float(tex.get_height())))
        var entry := {"tex": tex, "speedup": speedup, "ymin": ymin, "ymax": ymin + layer_h, "xsize": xsize}
        if is_fg == 0:
            landscape_bg.append(entry)
        else:
            landscape_fg.append(entry)

func load_stunt_frames():
    stunt_frames.clear()
    var file = FileAccess.open("res://assets/driver/stunt.posang", FileAccess.READ)
    if file == null: return
    var frame: Dictionary = {}
    while not file.eof_reached():
        var fields = file.get_line().strip_edges().split(" ", false)
        if fields.size() < 4: continue
        if fields[0] == "FRAME":
            if not frame.is_empty(): stunt_frames.append(frame)
            frame = {}
        else:
            frame[fields[0]] = [Vector2(float(fields[1]), float(fields[2])), float(fields[3])]
    if not frame.is_empty(): stunt_frames.append(frame)

func load_track():
    var file = FileAccess.open("res://tracks/" + TRACKS[track_index] + ".trk", FileAccess.READ)
    if file == null:
        push_error("Could not open track")
        return
    obstacles.clear()
    points.clear()
    var count = int(file.get_line())
    for i in count:
        var parts = file.get_line().strip_edges().split(" ", false)
        if parts.size() >= 3:
            obstacles.append({"type": parts[0], "x": float(parts[1]), "lane": int(parts[2]), "hit": false})
    count = int(file.get_line())
    var raw_points: Array[Vector2] = []
    for i in count:
        var parts = file.get_line().strip_edges().split(" ", false)
        if parts.size() >= 2:
            raw_points.append(Vector2(float(parts[0]), float(parts[1])))
    # The original inserts nine cubic Bezier samples on changing interior
    # segments, with horizontal handles capped at 100 world units.
    for i in raw_points.size():
        var loc = raw_points[i]
        if i > 0 and i < raw_points.size() - 1 and loc.y != points[-1].y:
            var a = points[-1]
            var handle = minf((loc.x - a.x) / 4.0, 100.0)
            var b = a + Vector2(handle, 0)
            var c = loc - Vector2(handle, 0)
            for sample in range(1, 10):
                var t = float(sample) / 9.0
                var q = 1.0 - t
                var v = q*q*q*a + 3*q*q*t*b + 3*q*t*t*c + t*t*t*loc
                points.append(Vector2(int(v.x), int(v.y)))
        else:
            points.append(loc)
    if points.size() < 2:
        push_error("Invalid track")
        return
    length = points[-1].x
    restart()

func restart():
    if is_instance_valid(physical_bike):
        remove_child(physical_bike)
        physical_bike.queue_free()
    x = 200.0
    height = GRID_CHASSIS_Y
    vertical_speed = 0.0
    speed = 0.0
    angle = 0.0
    angular_velocity = 0.0
    lane = 0
    lane_position = 0.0
    lap = 0
    stunt_tick = -1
    injury_alpha = 0
    grunt_player.stop()
    elapsed = 0.0
    comparison_tick = 0
    queued_race_keys.clear()
    held_race_keys.clear()
    active_touches.clear()
    touch_held_counts.clear()
    comparison_lane_tick = -1
    finished = false
    finish_tick = 0
    post_finish_rider.clear()
    comparison_movie_frames = -1
    ending_elapsed_ms = 0
    race_ended = false
    grounded = false
    camera_x = x - SCREEN_W * 0.25
    camera_y = height + 45.0 - SCREEN_H * 0.5
    camera_bg_x = camera_x
    camera_prev_bg_x = camera_x
    camera_zoom = 1.0
    particles.clear()
    jump_banner_tex = null
    jump_banner_time = 0.0
    replay_cursor = 0
    skill_chain.reset_session()
    var mods := progression.bike_modifiers() if enhanced_mechanics else {}
    skill_chain.bonus_multiplier = float(mods.get("skill_mult", 1.0))
    var diff: Dictionary = DIFFICULTIES[difficulty_index]
    flashback.reset(int(diff.flashbacks) if enhanced_mechanics else 0)
    countdown_timer = 2.4 if (enhanced_mechanics and game_mode in [GameMode.QUICK_RACE, GameMode.SINGLEPLAYER, GameMode.ELIMINATOR, GameMode.TIME_TRIAL]) else 0.0
    launch_bonus_checked = false
    lap_start_time = 0.0
    best_lap_time = 0.0
    last_lap_split = 0.0
    lap_split_timer = 0.0
    nemesis_id = -1
    nemesis_name = ""
    nemesis_alert_timer = 0.0
    flashback_banner_timer = 0.0
    drafting_active = false
    eliminator_timer = 15.0
    eliminator_alert = ""
    eliminator_alert_timer = 0.0
    stunt_jam_timer = 60.0
    last_race_summary.clear()
    if game_mode == GameMode.QUICK_RACE or game_mode == GameMode.SINGLEPLAYER:
        last_replay_track = track_index
        last_replay_events.clear()
    practice_stage = 1 if (game_mode == GameMode.PRACTICE and TRACKS[track_index] == "PracticeTrack") else 0
    practice_prompt = "Hold 'X' to accelerate!" if practice_stage == 1 else ""
    if game_mode == GameMode.EDITOR:
        camera_zoom = 3.5
    for obstacle in obstacles:
        obstacle.hit = false
    for old_rival in rivals:
        if is_instance_valid(old_rival.physical):
            remove_child(old_rival.physical)
            old_rival.physical.queue_free()
    rivals.clear()
    if native_world != null:
        # The original creates the grid on a default track, then replaces
        # the terrain and obstacles before the selected race starts.
        native_world.reset(PackedVector2Array(DEFAULT_GRID_TRACK))
    physical_bike = ArticulatedBike.new()
    physical_bike.native_world = native_world
    add_child(physical_bike)
    physical_bike.setup_environment(points, obstacles)
    var is_solo := game_mode in [GameMode.PRACTICE, GameMode.EDITOR, GameMode.TIME_TRIAL, GameMode.STUNT_JAM]
    var active_riders := 1 if is_solo else clampi(configured_rider_count, 5, MAX_CONFIGURED_RIDERS)
    player_index = 0 if active_riders == 1 else (PLAYER_INDEX if active_riders == RIDER_COUNT else active_riders / 2)
    x = 200.0 if active_riders == 1 else float(int((active_riders - 1 - player_index) / 5) * 200)
    lane = 0 if active_riders == 1 else (player_index % 5)
    lane_position = float(lane)
    camera_x = x - SCREEN_W * 0.25
    camera_bg_x = camera_x
    camera_prev_bg_x = camera_x
    # World::initLevel creates the full grid in rider ID order.
    for i in active_riders:
        if i == player_index:
            move_child(physical_bike, -1)
            physical_bike.setup(points, Vector2(x, height), [], false)
            physical_bike.set_rider_index(i)
            physical_bike.set_player_lane(lane_position)
            if enhanced_mechanics:
                physical_bike.apply_bike_modifiers(mods)
                physical_bike.heat_enabled = true
            physical_bike.recovery_requested.connect(_request_recovery.bind(physical_bike))
            if game_mode == GameMode.EDITOR:
                physical_bike.set_physics_process(false)
            continue
        var start_x = float(int((active_riders - 1 - i) / 5) * 200)
        var rig = ArticulatedBike.new()
        rig.native_world = native_world
        add_child(rig)
        rig.setup(points, Vector2(start_x, GRID_CHASSIS_Y), [], false)
        rig.set_rider_index(i)
        rig.set_player_lane(float(i % 5))
        if enhanced_mechanics:
            rig.speed_mult = float(diff.ai_speed)
        var rival := _make_ai_rider(rig, i + 1, i % 5, float(i % 5), 0)
        rig.recovery_requested.connect(_request_rival_recovery.bind(rival))
        rivals.append(rival)
    if native_world != null and not _load_native_track():
        get_tree().quit(1)
        return
    _refresh_rider_contacts()
    race_order.assign(range(active_riders))
    race_progress.resize(active_riders)
    rider_ranks.resize(active_riders)
    rider_ranks.fill(1)
    _update_race_rank()
    message = ""

func _load_native_track() -> bool:
    if not native_world.load_track(PackedVector2Array(points)):
        push_error("The native Box2D world could not load the track")
        return false
    for obstacle in obstacles:
        if not ArticulatedBike.OBSTACLE_SHAPES.has(obstacle.type): continue
        var shape: Array = ArticulatedBike.OBSTACLE_SHAPES[obstacle.type]
        if not native_world.add_obstacle(Vector2(obstacle.x, ground(obstacle.x)), PackedVector2Array(shape[1]),
                obstacle.lane * 100.0, shape[0]):
            push_error("The native Box2D world could not load obstacle " + obstacle.type)
            return false
    return true

func ground(at_x: float) -> float:
    if at_x <= points[0].x:
        return points[0].y
    for i in range(1, points.size()):
        if at_x <= points[i].x:
            var a = points[i - 1]
            var b = points[i]
            var t = clampf((at_x - a.x) / maxf(1.0, b.x - a.x), 0.0, 1.0)
            return float(int(lerpf(a.y, b.y, t)))
    return points[-1].y

func _unhandled_key_input(event: InputEvent) -> void:
    if event is not InputEventKey or event.echo:
        return
    if event.pressed and event.keycode == KEY_ESCAPE:
        if not race_ended:
            _return_to_menu()
            return
        elif menu_screen != MenuScreen.MAIN:
            menu_screen = MenuScreen.MAIN
            queue_redraw()
            return
    if race_ended and menu_screen == MenuScreen.MULTIPLAYER and event.pressed:
        _handle_multiplayer_key(event)
        return
    if game_mode == GameMode.EDITOR and not race_ended:
        if event.pressed:
            match event.keycode:
                KEY_1, KEY_2, KEY_3, KEY_4, KEY_5, KEY_6:
                    editor_obstacle_index = event.keycode - KEY_1
                KEY_S:
                    _save_editor_track()
        return
    if not finished and game_mode != GameMode.REPLAY and (event.keycode in HELD_RACE_KEYS or (event.pressed and event.keycode in PRESSED_RACE_KEYS)):
        if game_mode == GameMode.MULTIPLAYER and mp_is_spectating:
            if event.pressed:
                if event.keycode == KEY_RIGHT:
                    mp_spectate_slot = (mp_spectate_slot + 1) % maxi(1, race_order.size())
                elif event.keycode == KEY_LEFT:
                    mp_spectate_slot = (mp_spectate_slot - 1 + maxi(1, race_order.size())) % maxi(1, race_order.size())
            return
        if game_mode == GameMode.MULTIPLAYER and mp_is_client:
            if event.pressed:
                match event.keycode:
                    KEY_SPACE: mp_pending_edges |= NetplayManager.EDGE_BOOST
                    KEY_C: mp_pending_edges |= NetplayManager.EDGE_BAIL
                    KEY_S: mp_pending_edges |= NetplayManager.EDGE_STUNT
            return
        _queue_race_key(event.keycode, event.pressed)
        return
    if not event.pressed: return
    match event.keycode:
        KEY_F:
            if not finished and not race_ended and enhanced_mechanics and game_mode != GameMode.REPLAY:
                _trigger_flashback()
        KEY_R:
            if not race_ended:
                restart()
            elif menu_screen == MenuScreen.MAIN:
                game_mode = GameMode.QUICK_RACE
                restart()
        KEY_TAB:
            var was_menu = race_ended
            track_index = (track_index + 1) % TRACKS.size()
            load_track()
            if was_menu:
                finished = true
                race_ended = true

func _return_to_menu() -> void:
    finished = true
    race_ended = true
    menu_screen = MenuScreen.MAIN
    if is_instance_valid(physical_bike):
        physical_bike.set_physics_process(false)
    for rival in rivals:
        if is_instance_valid(rival.physical):
            rival.physical.set_physics_process(false)
    queue_redraw()

func _queue_race_key(key: Key, pressed: bool) -> void:
    # The original processes events at tick + latency, then increments the
    # tick. Our trace counter counts completed ticks.
    var due_tick := comparison_tick + LEGACY_INPUT_DELAY + 1
    if not queued_race_keys.has(due_tick):
        queued_race_keys[due_tick] = []
    queued_race_keys[due_tick].append([key, pressed])
    if game_mode == GameMode.QUICK_RACE or game_mode == GameMode.SINGLEPLAYER:
        last_replay_events.append([due_tick, key, pressed])

func _release_race_keys() -> void:
    if finished or comparison_drive: return
    for key in HELD_RACE_KEYS:
        _queue_race_key(key, false)

func _queue_comparison_inputs() -> void:
    if comparison_tick == 300:
        _queue_race_key(KEY_X, true)
    if comparison_tick == comparison_bail_tick:
        _queue_race_key(KEY_C, true)
        print("COMPARISON_BAIL %d" % comparison_tick)
    if comparison_lane_tick < 0 and int(x) > 10500:
        comparison_lane_tick = comparison_tick
        _queue_race_key(KEY_DOWN, true)
    if comparison_lane_tick >= 0 and comparison_tick == comparison_lane_tick + 15:
        _queue_race_key(KEY_DOWN, false)

func _apply_race_keys() -> void:
    for event in queued_race_keys.get(comparison_tick, []):
        var key: Key = event[0]
        if key in HELD_RACE_KEYS:
            held_race_keys[key] = event[1]
        else:
            match key:
                KEY_SPACE: physical_bike.ride_boost.activate()
                KEY_C:
                    physical_bike.bail()
                    stunt_tick = -1
                KEY_S:
                    if not stunt_frames.is_empty() and not physical_bike.ragdoll and not grounded and absf(angular_velocity) < 1.25 * PI and absf(wrapf(angle, -PI, PI)) < PI / 4.0 and stunt_tick < 0:
                        stunt_tick = 0
    queued_race_keys.erase(comparison_tick)
    physical_bike.throttle = _key_axis(KEY_Z, KEY_X)
    physical_bike.jets = _key_axis(KEY_LEFT, KEY_RIGHT)

func _key_axis(negative_key: Key, positive_key: Key) -> int:
    return int(held_race_keys.get(positive_key, false)) - int(held_race_keys.get(negative_key, false))

func _detect_touchscreen() -> bool:
    if DisplayServer.is_touchscreen_available() or OS.has_feature("mobile"):
        return true
    if OS.has_feature("web") and ClassDB.class_exists("JavaScriptBridge"):
        var has_touch = JavaScriptBridge.eval("(navigator.maxTouchPoints > 0 || 'ontouchstart' in window)", true)
        if has_touch is bool and has_touch:
            return true
    return false

func show_touch_controls() -> bool:
    if comparison_drive or race_ended or game_mode == GameMode.EDITOR or game_mode == GameMode.REPLAY:
        return false
    if touch_controls_mode == 1:
        return true
    if touch_controls_mode == 2:
        return false
    return touch_detected

func _touch_button_at(pos: Vector2) -> Dictionary:
    for btn in TOUCH_BUTTONS:
        if btn.id == "rewind" and (not enhanced_mechanics or flashback.remaining <= 0):
            continue
        if (btn.rect as Rect2).has_point(pos):
            return btn
    return {}

func _touch_button_by_id(id: String) -> Dictionary:
    for btn in TOUCH_BUTTONS:
        if btn.id == id:
            return btn
    return {}

func _set_touch_finger(finger: int, btn_id: String) -> void:
    var prev_id: String = str(active_touches.get(finger, ""))
    if prev_id == btn_id:
        return
    if not prev_id.is_empty():
        var prev_btn := _touch_button_by_id(prev_id)
        if not prev_btn.is_empty() and bool(prev_btn.hold):
            var k: Key = prev_btn.key
            var cnt: int = maxi(0, int(touch_held_counts.get(k, 0)) - 1)
            touch_held_counts[k] = cnt
            if cnt == 0:
                _emit_synthetic_key(k, false)
        active_touches.erase(finger)
    if not btn_id.is_empty():
        var btn := _touch_button_by_id(btn_id)
        if not btn.is_empty():
            active_touches[finger] = btn_id
            var k: Key = btn.key
            if bool(btn.hold):
                var cnt: int = int(touch_held_counts.get(k, 0)) + 1
                touch_held_counts[k] = cnt
                if cnt == 1:
                    _emit_synthetic_key(k, true)
            else:
                _emit_synthetic_key(k, true)
    queue_redraw()

func _emit_synthetic_key(key: Key, pressed: bool) -> void:
    var ev := InputEventKey.new()
    ev.keycode = key
    ev.pressed = pressed
    _unhandled_key_input(ev)

func _handle_touch_event(event: InputEvent) -> bool:
    if event is InputEventScreenTouch:
        touch_detected = true
        if race_ended:
            if event.pressed:
                var click := InputEventMouseButton.new()
                click.position = event.position
                click.button_index = MOUSE_BUTTON_LEFT
                click.pressed = true
                _unhandled_input(click)
            return true
        if show_touch_controls():
            if event.pressed:
                var btn := _touch_button_at(event.position)
                if not btn.is_empty():
                    _set_touch_finger(event.index, btn.id)
                    return true
            else:
                if active_touches.has(event.index):
                    _set_touch_finger(event.index, "")
                    return true
    elif event is InputEventScreenDrag and show_touch_controls():
        var btn := _touch_button_at(event.position)
        var next_id: String = str(btn.id) if (not btn.is_empty() and bool(btn.hold)) else ""
        if active_touches.has(event.index) or not next_id.is_empty():
            _set_touch_finger(event.index, next_id)
            return true
    return false

func _unhandled_input(event):
    if _handle_touch_event(event):
        return
    if event is InputEventMouseMotion:
        mouse_pos = event.position
        if race_ended: queue_redraw()
        return
    if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and show_touch_controls():
        if event.pressed:
            var btn := _touch_button_at(event.position)
            if not btn.is_empty():
                _set_touch_finger(-1, btn.id)
                return
        elif active_touches.has(-1):
            _set_touch_finger(-1, "")
            return
    if event is not InputEventMouseButton or not event.pressed:
        return
    if game_mode == GameMode.EDITOR and not race_ended:
        _handle_editor_click(event)
        return
    if not race_ended or event.button_index != MOUSE_BUTTON_LEFT:
        return
    if menu_screen == MenuScreen.MAIN:
        for spec in MENU_BUTTON_SPECS:
            var tex: Texture2D = spec.normal
            if Rect2(spec.pos, tex.get_size()).has_point(event.position):
                _on_main_menu_button(spec.id)
                return
        # Extra mode buttons in the middle-right panel & Garage button.
        if Rect2(700, 185, 200, 34).has_point(event.position):
            _on_main_menu_button("time_trial")
            return
        elif Rect2(700, 226, 200, 34).has_point(event.position):
            _on_main_menu_button("eliminator")
            return
        elif Rect2(700, 267, 200, 34).has_point(event.position):
            _on_main_menu_button("stunt_jam")
            return
        elif Rect2(700, 308, 200, 34).has_point(event.position):
            _on_main_menu_button("multiplayer")
            return
        elif Rect2(700, 555, 200, 42).has_point(event.position):
            _on_main_menu_button("garage")
            return
        if Rect2(50, 315, 400, 24 * TRACKS.size()).has_point(event.position):
            track_index = clampi(int((event.position.y - 315) / 24), 0, TRACKS.size() - 1)
            load_track()
            finished = true
            race_ended = true
            queue_redraw()
    elif menu_screen == MenuScreen.SINGLEPLAYER:
        for i in circuits.size():
            if Rect2(130, 202 + i * 54, 760, 44).has_point(event.position):
                circuit_index = i
                queue_redraw()
                return
        if Rect2(100, 620, 200, 50).has_point(event.position):
            menu_screen = MenuScreen.MAIN
            queue_redraw()
        elif Rect2(700, 620, 220, 50).has_point(event.position):
            _start_circuit(circuit_index)
    elif menu_screen == MenuScreen.OPTIONS:
        if Rect2(310, 220, 40, 34).has_point(event.position):
            configured_rider_count = maxi(5, configured_rider_count - 5)
        elif Rect2(440, 220, 40, 34).has_point(event.position):
            configured_rider_count = mini(MAX_OFFLINE_RIDERS, configured_rider_count + 5)
        elif Rect2(310, 275, 170, 34).has_point(event.position):
            landscape_index = (landscape_index + 1) % LANDSCAPES.size()
            load_landscape(LANDSCAPES[landscape_index])
        elif Rect2(310, 330, 170, 34).has_point(event.position):
            difficulty_index = (difficulty_index + 1) % DIFFICULTIES.size()
        elif Rect2(310, 385, 170, 34).has_point(event.position):
            sound_muted = not sound_muted
            AudioServer.set_bus_mute(0, sound_muted)
        elif Rect2(310, 440, 170, 34).has_point(event.position):
            touch_controls_mode = (touch_controls_mode + 1) % 3
        elif Rect2(350, 495, 140, 42).has_point(event.position):
            menu_screen = MenuScreen.MAIN
        queue_redraw()
    elif menu_screen == MenuScreen.GARAGE:
        for i in Progression.BIKES.size():
            if Rect2(60 + i * 230, 150, 215, 175).has_point(event.position):
                progression.buy_or_select_bike(Progression.BIKES[i].id)
                queue_redraw()
                return
        for i in Progression.UPGRADE_KEYS.size():
            var key: String = Progression.UPGRADE_KEYS[i]
            if Rect2(60 + i * 230, 390, 215, 72).has_point(event.position):
                progression.buy_upgrade(key)
                queue_redraw()
                return
        if Rect2(410, 690, 200, 46).has_point(event.position):
            menu_screen = MenuScreen.MAIN
            queue_redraw()
    elif menu_screen == MenuScreen.MULTIPLAYER:
        if Rect2(220, 128, 180, 34).has_point(event.position):
            mp_edit_field = 0
        elif Rect2(560, 128, 260, 34).has_point(event.position):
            mp_edit_field = 1
        elif Rect2(220, 174, 600, 34).has_point(event.position):
            mp_edit_field = 2
        elif Rect2(220, 224, 240, 40).has_point(event.position):
            netplay.join_continuous(mp_url_input, mp_room_input, mp_name_input, track_index, MAX_CONFIGURED_RIDERS)
        elif Rect2(474, 224, 118, 40).has_point(event.position):
            netplay.host_room(mp_url_input, mp_room_input, mp_name_input, track_index, MAX_CONFIGURED_RIDERS)
        elif Rect2(604, 224, 110, 40).has_point(event.position):
            netplay.join_room(mp_url_input, mp_room_input, mp_name_input)
        elif Rect2(726, 224, 94, 40).has_point(event.position):
            netplay.close()
            mp_intermission_timer = 0.0
            mp_is_spectating = false
        elif Rect2(600, 278, 220, 34).has_point(event.position) and netplay.is_host:
            track_index = (track_index + 1) % TRACKS.size()
            netplay.send_lobby_track(track_index)
        elif Rect2(100, 640, 200, 48).has_point(event.position):
            menu_screen = MenuScreen.MAIN
        elif Rect2(700, 640, 220, 48).has_point(event.position) and netplay.is_host and netplay.connected_to_room:
            _host_start_multiplayer_race()
        queue_redraw()
    elif menu_screen == MenuScreen.RESULTS:
        if Rect2(140, 610, 175, 48).has_point(event.position):
            menu_screen = MenuScreen.MAIN
            queue_redraw()
        elif Rect2(335, 610, 175, 48).has_point(event.position):
            menu_screen = MenuScreen.GARAGE
            queue_redraw()
        elif Rect2(530, 610, 175, 48).has_point(event.position):
            restart()
        elif Rect2(725, 610, 175, 48).has_point(event.position):
            if game_mode == GameMode.SINGLEPLAYER and _has_next_circuit_race():
                _advance_circuit_race()
            else:
                menu_screen = MenuScreen.MAIN
                queue_redraw()

func _start_circuit(index: int) -> void:
    circuit_index = clampi(index, 0, maxi(0, circuits.size() - 1))
    circuit_stage = 0
    circuit_points = 0
    game_mode = GameMode.SINGLEPLAYER
    if not circuits.is_empty():
        var found := TRACKS.find(circuits[circuit_index].tracks[0])
        if found >= 0: track_index = found
    load_track()

func _has_next_circuit_race() -> bool:
    return not circuits.is_empty() and circuit_stage + 1 < circuits[circuit_index].tracks.size()

func _advance_circuit_race() -> void:
    if not _has_next_circuit_race(): return
    circuit_stage += 1
    var next_track: String = circuits[circuit_index].tracks[circuit_stage]
    var found := TRACKS.find(next_track)
    if found >= 0: track_index = found
    game_mode = GameMode.SINGLEPLAYER
    load_track()

func _on_main_menu_button(id: String) -> void:
    match id:
        "practice":
            game_mode = GameMode.PRACTICE
            restart()
        "quick_race":
            game_mode = GameMode.QUICK_RACE
            restart()
        "singleplayer":
            menu_screen = MenuScreen.SINGLEPLAYER
            queue_redraw()
        "time_trial":
            game_mode = GameMode.TIME_TRIAL
            restart()
        "eliminator":
            game_mode = GameMode.ELIMINATOR
            restart()
        "stunt_jam":
            game_mode = GameMode.STUNT_JAM
            restart()
        "multiplayer":
            menu_screen = MenuScreen.MULTIPLAYER
            _fetch_ice_servers()
            queue_redraw()
        "garage":
            menu_screen = MenuScreen.GARAGE
            queue_redraw()
        "replay":
            if last_replay_events.is_empty():
                message = "Finish or play a race first!"
                message_time = 2.0
                queue_redraw()
                return
            track_index = last_replay_track
            game_mode = GameMode.REPLAY
            load_track()
        "options":
            menu_screen = MenuScreen.OPTIONS
            queue_redraw()
        "editor":
            game_mode = GameMode.EDITOR
            restart()
        "quit":
            get_tree().quit()

func _trigger_flashback() -> bool:
    var snap := flashback.pop_rewind()
    if snap.is_empty():
        return false
    x = float(snap.x)
    height = float(snap.y)
    lane_position = float(snap.lane_pos)
    lane = clampi(roundi(lane_position), 0, 4)
    lap = int(snap.lap)
    physical_bike.set_player_lane(lane_position)
    physical_bike.reset_at(Vector2(x, height))
    physical_bike.chassis.linear_velocity = Vector2(float(snap.vx), float(snap.vy))
    physical_bike.ride_boost.meter = int(snap.boost)
    physical_bike.heat = float(snap.heat)
    stunt_tick = -1
    injury_alpha = 0
    skill_chain.break_chain()
    flashback_banner_timer = 1.6
    message = "FLASHBACK! (%d left)" % flashback.remaining
    message_time = 1.6
    return true

func _handle_editor_click(event: InputEventMouseButton) -> void:
    var view_w := SCREEN_W * camera_zoom
    var view_h := SCREEN_H * camera_zoom
    var view_left := camera_x - (view_w - SCREEN_W) * 0.5
    var view_top := camera_y - (view_h - SCREEN_H) * 0.5
    var wx: float = view_left + event.position.x * camera_zoom
    var wy: float = view_top + event.position.y * camera_zoom
    var clicked_lane := clampi(int((wy - ground(wx)) / 50.0), 0, 4)
    if event.button_index == MOUSE_BUTTON_LEFT:
        obstacles.append({"type": EDITOR_OBSTACLES[editor_obstacle_index], "x": wx, "lane": clicked_lane, "hit": false})
        message = "Placed %s at x=%d lane=%d" % [EDITOR_OBSTACLES[editor_obstacle_index], int(wx), clicked_lane]
        message_time = 1.5
    elif event.button_index == MOUSE_BUTTON_RIGHT:
        var best := -1
        var best_dist := 300.0
        for i in obstacles.size():
            var d := absf(obstacles[i].x - wx)
            if d < best_dist:
                best_dist = d
                best = i
        if best >= 0:
            obstacles.remove_at(best)
            message = "Removed obstacle"
            message_time = 1.5
    queue_redraw()

func _save_editor_track() -> bool:
    var path := "user://%s_edited.trk" % TRACKS[track_index]
    var file := FileAccess.open(path, FileAccess.WRITE)
    if file == null: return false
    file.store_line(str(obstacles.size()))
    for o in obstacles:
        file.store_line("%s %d %d" % [o.type, int(o.x), int(o.lane)])
    file.store_line(str(points.size()))
    for p in points:
        file.store_line("%d %d" % [int(p.x), int(p.y)])
    message = "Saved track to " + path
    message_time = 2.0
    return true

func _handle_multiplayer_key(event: InputEventKey) -> void:
    if event.keycode == KEY_BACKSPACE:
        match mp_edit_field:
            0: mp_room_input = mp_room_input.substr(0, maxi(0, mp_room_input.length() - 1))
            1: mp_name_input = mp_name_input.substr(0, maxi(0, mp_name_input.length() - 1))
            2: mp_url_input = mp_url_input.substr(0, maxi(0, mp_url_input.length() - 1))
        queue_redraw()
        return
    if event.unicode >= 32 and event.unicode < 127:
        var ch := char(event.unicode)
        match mp_edit_field:
            0:
                if mp_room_input.length() < 8 and (ch.is_valid_identifier() or ch.is_valid_int()):
                    mp_room_input += ch.to_upper()
            1:
                if mp_name_input.length() < 16:
                    mp_name_input += ch.to_upper()
            2:
                if mp_url_input.length() < 64:
                    mp_url_input += ch
        queue_redraw()

func _on_net_lobby_changed() -> void:
    if not netplay.is_host and netplay.room_track >= 0 and netplay.room_track < TRACKS.size():
        track_index = netplay.room_track
    if netplay.is_continuous and netplay.is_host and netplay.room_phase == "intermission" and race_ended and mp_intermission_timer <= 0.0:
        mp_intermission_timer = 0.35 if mp_auto_live else 2.0
    queue_redraw()

func _on_net_spectate_started(t_idx: int, rcount: int, slots: Dictionary, roster: Array) -> void:
    mp_is_spectating = true
    mp_spectate_slot = 0
    _on_net_race_started(t_idx, rcount, slots, roster)
    mp_is_spectating = true
    message = "SPECTATING LIVE RACE - JOINING NEXT ROUND"
    message_time = 4.0

func _on_net_peer_left_race(gone_id: int) -> void:
    if mp_peer_slots.has(gone_id):
        var vacated_slot: int = int(mp_peer_slots[gone_id])
        mp_peer_slots.erase(gone_id)
        mp_slot_to_peer.erase(vacated_slot)
        mp_remote_inputs.erase(gone_id)
        for rival in rivals:
            if rival.id - 1 == vacated_slot:
                if not str(rival.name).begins_with("AI "):
                    rival.name = "AI " + str(rival.name)
                break

func _on_net_next_round_queued(t_idx: int, round_num: int, _rcount: int, _slots: Dictionary, _roster: Array) -> void:
    track_index = clampi(t_idx, 0, TRACKS.size() - 1)
    mp_is_spectating = false
    message = "ROUND %d STARTING SOON: %s" % [round_num, TRACKS[track_index].to_upper()]
    message_time = 4.0
    if netplay.is_host:
        mp_intermission_timer = 3.5
    queue_redraw()

func _on_net_host_migrated(_new_host_id: int, is_me: bool, t_idx: int, round_num: int, _rcount: int, _slots: Dictionary, _roster: Array) -> void:
    track_index = clampi(t_idx, 0, TRACKS.size() - 1)
    mp_is_client = not is_me
    mp_is_spectating = false
    message = "NEW HOST ELECTED - ROUND %d STARTING!" % round_num
    message_time = 3.5
    if is_me:
        mp_intermission_timer = 3.0
    queue_redraw()

func _fetch_ice_servers() -> void:
    if ice_http == null or DisplayServer.get_name() == "headless": return
    var ice_url := NetplayManager.default_ice_url()
    if not mp_url_input.is_empty():
        var base := mp_url_input.replace("wss://", "https://").replace("ws://", "http://")
        var idx := base.find("/signal")
        if idx > 0:
            ice_url = base.substr(0, idx) + "/api/ice"
    ice_http.cancel_request()
    ice_http.request(ice_url)

func _on_ice_http_completed(_result: int, code: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
    if code != 200: return
    var parsed = JSON.parse_string(body.get_string_from_utf8())
    if parsed is Dictionary and parsed.has("iceServers"):
        netplay.set_ice_config(parsed)
        queue_redraw()

func _host_start_multiplayer_race() -> void:
    var rider_count := clampi(maxi(configured_rider_count, netplay.players.size()), 5, MAX_CONFIGURED_RIDERS)
    var slots := {}
    for i in netplay.players.size():
        var pid: int = int(netplay.players[i].id)
        slots[str(pid)] = i
    mp_intermission_timer = 0.0
    netplay.send_start_race(track_index, rider_count, slots)

func _on_net_race_started(t_idx: int, rcount: int, slots: Dictionary, roster: Array) -> void:
    track_index = clampi(t_idx, 0, TRACKS.size() - 1)
    configured_rider_count = clampi(rcount, 5, MAX_CONFIGURED_RIDERS)
    mp_peer_slots.clear()
    mp_slot_to_peer.clear()
    mp_remote_inputs.clear()
    for k in slots:
        var pid := int(str(k))
        var slot := int(slots[k])
        mp_peer_slots[pid] = slot
        mp_slot_to_peer[slot] = pid
    mp_is_client = not netplay.is_host
    mp_is_spectating = false
    mp_intermission_timer = 0.0
    game_mode = GameMode.MULTIPLAYER
    load_track()
    # Apply player names from room roster.
    var names_by_slot := {}
    for p in roster:
        var pid := int(p.get("id", 0))
        if mp_peer_slots.has(pid):
            names_by_slot[int(mp_peer_slots[pid])] = str(p.get("name", "RIDER"))
    for rival in rivals:
        var slot: int = rival.id - 1
        if names_by_slot.has(slot):
            rival.name = names_by_slot[slot]
    if mp_is_client:
        physical_bike.set_physics_process(false)
        for rival in rivals:
            rival.physical.set_physics_process(false)

func _on_net_input_received(pid: int, packet: Dictionary) -> void:
    var prev: Dictionary = mp_remote_inputs.get(pid, {"held": 0, "edges": 0})
    mp_remote_inputs[pid] = {
        "held": int(packet.held),
        "edges": int(prev.edges) | int(packet.edges),
    }

func _on_net_snapshot_received(snap: Dictionary) -> void:
    if not mp_is_client or game_mode != GameMode.MULTIPLAYER: return
    apply_net_snapshot(snap)

func _current_held_mask() -> int:
    var m := 0
    if Input.is_key_pressed(KEY_X) or int(touch_held_counts.get(KEY_X, 0)) > 0: m |= NetplayManager.BIT_X
    if Input.is_key_pressed(KEY_Z) or int(touch_held_counts.get(KEY_Z, 0)) > 0: m |= NetplayManager.BIT_Z
    if Input.is_key_pressed(KEY_LEFT) or int(touch_held_counts.get(KEY_LEFT, 0)) > 0: m |= NetplayManager.BIT_LEFT
    if Input.is_key_pressed(KEY_RIGHT) or int(touch_held_counts.get(KEY_RIGHT, 0)) > 0: m |= NetplayManager.BIT_RIGHT
    if Input.is_key_pressed(KEY_UP) or int(touch_held_counts.get(KEY_UP, 0)) > 0: m |= NetplayManager.BIT_UP
    if Input.is_key_pressed(KEY_DOWN) or int(touch_held_counts.get(KEY_DOWN, 0)) > 0: m |= NetplayManager.BIT_DOWN
    return m

func _build_net_snapshot() -> Array:
    var total := race_order.size()
    var out: Array = []
    out.resize(total)
    out[player_index] = {
        "x": x, "y": height, "angle": angle, "lane_pos": lane_position,
        "vx": speed, "vy": vertical_speed, "lap": lap,
        "ragdoll": physical_bike.ragdoll, "boosting": physical_bike.boosting,
        "rear_contact": physical_bike.wheel_contact(0), "front_contact": physical_bike.wheel_contact(1),
        "finished": finished, "boost": physical_bike.ride_boost.meter,
        "rank": player_rank, "wheel_rot": physical_bike.wheels[0].rotation,
    }
    for rival in rivals:
        var idx: int = rival.id - 1
        if idx < 0 or idx >= total: continue
        var rig: ArticulatedBike = rival.physical
        out[idx] = {
            "x": rival.x, "y": rival.height, "angle": rival.angle, "lane_pos": rival.lane_position,
            "vx": rival.speed, "vy": rival.vertical_speed, "lap": rival.lap,
            "ragdoll": rig.ragdoll, "boosting": rig.boosting,
            "rear_contact": rig.wheel_contact(0), "front_contact": rig.wheel_contact(1),
            "finished": rival.lap >= 3, "boost": rig.ride_boost.meter,
            "rank": rider_ranks[idx], "wheel_rot": rig.wheels[0].rotation,
        }
    return out

func apply_net_snapshot(snap: Dictionary) -> void:
    var rlist: Array = snap.get("riders", [])
    if rlist.is_empty(): return
    var local_slot: int = int(mp_peer_slots.get(netplay.peer_id, player_index))
    for k in rlist.size():
        var rs: Dictionary = rlist[k]
        var i: int = int(rs.get("slot", k))
        if i == local_slot:
            x = float(rs.x)
            height = float(rs.y)
            angle = float(rs.angle)
            lane_position = float(rs.lane_pos)
            lane = clampi(roundi(lane_position), 0, 4)
            speed = float(rs.vx)
            vertical_speed = float(rs.vy)
            lap = int(rs.lap)
            player_rank = int(rs.rank)
            physical_bike.chassis.global_transform = Transform2D(angle, Vector2(x, height))
            physical_bike.ride_boost.meter = int(rs.boost)
            physical_bike.boosting = bool(rs.boosting)
            if bool(rs.ragdoll) and not physical_bike.ragdoll:
                physical_bike.bail()
            elif not bool(rs.ragdoll) and physical_bike.ragdoll:
                physical_bike.reset_at(Vector2(x, height))
        else:
            for rival in rivals:
                if rival.id - 1 == i:
                    rival.x = float(rs.x)
                    rival.height = float(rs.y)
                    rival.angle = float(rs.angle)
                    rival.lane_position = float(rs.lane_pos)
                    rival.lane = clampi(roundi(rival.lane_position), 0, 4)
                    rival.speed = float(rs.vx)
                    rival.vertical_speed = float(rs.vy)
                    rival.lap = int(rs.lap)
                    if i < rider_ranks.size():
                        rider_ranks[i] = int(rs.rank)
                    rival.physical.chassis.global_transform = Transform2D(rival.angle, Vector2(rival.x, rival.height))
                    break

func _step_remote_human_rider(rival: Dictionary, pid: int, delta: float, tick_ms: int) -> void:
    var rig: ArticulatedBike = rival.physical
    var inp: Dictionary = mp_remote_inputs.get(pid, {"held": 0, "edges": 0})
    var held: int = int(inp.held)
    var edges: int = int(inp.edges)
    mp_remote_inputs[pid] = {"held": held, "edges": 0}
    rig.throttle = (1 if (held & NetplayManager.BIT_X) != 0 else 0) - (1 if (held & NetplayManager.BIT_Z) != 0 else 0)
    rig.jets = (1 if (held & NetplayManager.BIT_RIGHT) != 0 else 0) - (1 if (held & NetplayManager.BIT_LEFT) != 0 else 0)
    var lane_dir := (1 if (held & NetplayManager.BIT_DOWN) != 0 else 0) - (1 if (held & NetplayManager.BIT_UP) != 0 else 0)
    if (edges & NetplayManager.EDGE_BOOST) != 0:
        rig.ride_boost.activate()
    if (edges & NetplayManager.EDGE_BAIL) != 0:
        rig.bail()
    rival.x = rig.chassis.position.x
    rival.height = rig.chassis.position.y
    rival.speed = rig.chassis.linear_velocity.x
    rival.vertical_speed = rig.chassis.linear_velocity.y
    rival.angle = rig.chassis.rotation
    rival.grounded = rig.wheel_contact(0) or rig.wheel_contact(1)
    if rival.grounded and not rig.ragdoll:
        rival.lane_position = _step_rider_sideways(rig, rival.lane_position, lane_dir, delta)
        rival.lane = clampi(roundi(rival.lane_position), 0, 4)
    _update_ride_boost(rig, tick_ms)
    _consume_ride_boost(rig, tick_ms)
    _apply_surface_hazard(rig, rival.x, rival.lane)
    if rival.x >= length - 800.0:
        rival.lap += 1
        rival.x -= length
        rig.shift_x(-length)
    elif rival.x < -1200.0:
        rival.lap -= 1
        rival.x += length
        rig.shift_x(length)

func _physics_process(delta):
    netplay.poll()
    if mp_intermission_timer > 0.0 and netplay.is_host and netplay.connected_to_room:
        mp_intermission_timer = maxf(0.0, mp_intermission_timer - delta)
        if mp_intermission_timer == 0.0:
            _host_start_multiplayer_race()
            return
    if points.size() < 2:
        return
    if game_mode == GameMode.MULTIPLAYER and mp_is_client and not race_ended:
        comparison_tick += 1
        elapsed += delta
        if not mp_is_spectating:
            netplay.send_client_input(comparison_tick, _current_held_mask(), mp_pending_edges)
        mp_pending_edges = 0
        _update_camera(delta)
        queue_redraw()
        return
    if game_mode == GameMode.EDITOR and not race_ended:
        var pan := 0.0
        if Input.is_key_pressed(KEY_LEFT): pan -= 1400.0
        if Input.is_key_pressed(KEY_RIGHT): pan += 1400.0
        camera_x = clampf(camera_x + pan * delta, -1500.0, length)
        camera_bg_x = camera_x
        camera_y = 250.0
        camera_zoom = 3.5
        message_time = maxf(0.0, message_time - delta)
        queue_redraw()
        return
    if not race_ended:
        _update_race_rank()
    if not finished:
        if countdown_timer > 0.0:
            countdown_timer = maxf(0.0, countdown_timer - delta)
            physical_bike.throttle = 0
            for rival in rivals:
                rival.physical.throttle = 0
            if countdown_timer == 0.0 and not launch_bonus_checked:
                launch_bonus_checked = true
                if Input.is_key_pressed(KEY_X) or held_race_keys.get(KEY_X, false):
                    physical_bike.ride_boost.add(1500)
                    skill_chain.add_skill("PERFECT LAUNCH", 400, 0.5)
                    message = "PERFECT LAUNCH!"
                    message_time = 1.6
            _update_camera(delta)
            queue_redraw()
            return
        if comparison_drive:
            _queue_comparison_inputs()
        comparison_tick += 1
        if game_mode == GameMode.REPLAY:
            while replay_cursor < last_replay_events.size() and last_replay_events[replay_cursor][0] <= comparison_tick:
                var ev: Array = last_replay_events[replay_cursor]
                if not queued_race_keys.has(comparison_tick):
                    queued_race_keys[comparison_tick] = []
                queued_race_keys[comparison_tick].append([ev[1], ev[2]])
                replay_cursor += 1
        _apply_race_keys()
        var tick_ms := 16 if (comparison_tick - 1) % 3 == 0 else 17
        _step_native_world(tick_ms)
        elapsed += delta
        var old_x = x
        var chassis = physical_bike.chassis
        x = chassis.position.x
        height = chassis.position.y
        speed = chassis.linear_velocity.x
        vertical_speed = chassis.linear_velocity.y
        angle = chassis.rotation
        angular_velocity = chassis.angular_velocity
        grounded = physical_bike.wheel_contact(0) or physical_bike.wheel_contact(1)
        if grounded and not physical_bike.ragdoll and stunt_tick < 0:
            lane_position = _step_rider_sideways(physical_bike, lane_position, _key_axis(KEY_UP, KEY_DOWN), delta)
            lane = clampi(roundi(lane_position), 0, 4)
        _update_player_injury(tick_ms)
        _update_player_jump(tick_ms, grounded)
        _consume_ride_boost(physical_bike, tick_ms)
        _apply_surface_hazard(physical_bike, x, lane)
        for obstacle in obstacles:
            if not ArticulatedBike.OBSTACLE_SHAPES.has(obstacle.type) and not obstacle.hit and obstacle.lane == lane and old_x < obstacle.x and x >= obstacle.x and height > ground(x) - 140:
                obstacle.hit = true
                match obstacle.type:
                    "Energizer":
                        physical_bike.ride_boost.add(2500)
                        if enhanced_mechanics:
                            var was_hot := physical_bike.heat > 35.0
                            physical_bike.cool_engine(50.0)
                            if was_hot:
                                skill_chain.add_skill("COOLING STRIP", 300, 0.25)
                    "LogRamp", "DoubleRamp", "SteepRamp":
                        chassis.apply_central_impulse(Vector2(0, -360.0 * chassis.mass))
                    "MudPit": chassis.linear_velocity.x *= 0.72
                    "WaterHazard", "WideWaterHazard": pass
                    _: chassis.linear_velocity.x *= 0.5
        for rival in rivals:
            if not rival.get("eliminated", false):
                var slot_idx: int = rival.id - 1
                if game_mode == GameMode.MULTIPLAYER and not mp_is_client and mp_slot_to_peer.has(slot_idx):
                    _step_remote_human_rider(rival, int(mp_slot_to_peer[slot_idx]), delta, tick_ms)
                else:
                    _step_ai_rider(rival, delta, tick_ms)
        if enhanced_mechanics:
            _update_enhanced_mechanics(delta)
        if game_mode == GameMode.MULTIPLAYER and not mp_is_client:
            var snap_stride := 3 if race_order.size() <= 25 else (4 if race_order.size() <= 60 else 6)
            if comparison_tick % snap_stride == 0:
                netplay.broadcast_snapshot(comparison_tick, _build_net_snapshot(), finished)
        _refresh_rider_contacts()
        _queue_native_controls()
        if x >= length - 800.0:
            var lap_duration := elapsed - lap_start_time
            lap_start_time = elapsed
            if best_lap_time == 0.0:
                best_lap_time = lap_duration
                last_lap_split = 0.0
            else:
                last_lap_split = lap_duration - best_lap_time
                if lap_duration < best_lap_time:
                    best_lap_time = lap_duration
            lap_split_timer = 3.0
            lap += 1
            var endless_laps := game_mode == GameMode.PRACTICE or game_mode == GameMode.STUNT_JAM or game_mode == GameMode.ELIMINATOR
            if not endless_laps and lap >= 3:
                x -= length
                physical_bike.shift_x(-length)
                camera_x -= length
                finished = true
                finish_tick = comparison_tick
                post_finish_rider = _make_ai_rider(physical_bike, player_index + 1, lane, lane_position, lap)
            else:
                x -= length
                physical_bike.shift_x(-length)
                camera_x -= length
                for obstacle in obstacles:
                    obstacle.hit = false
        elif x < -1200.0:
            lap -= 1
            x += length
            camera_x += length
            physical_bike.shift_x(length)
        if game_mode == GameMode.PRACTICE and practice_stage > 0:
            _update_practice_tutorial()
        _trace_race_tick()
        if comparison_drive and finished:
            print("COMPARISON_FINISHED %d" % comparison_tick)
    elif not race_ended:
        comparison_tick += 1
        var tick_ms := 16 if (comparison_tick - 1) % 3 == 0 else 17
        _step_native_world(tick_ms)
        _update_player_injury(tick_ms)
        var previous_lap: int = lap
        _step_ai_rider(post_finish_rider, delta, tick_ms)
        x = post_finish_rider.x
        height = post_finish_rider.height
        angle = post_finish_rider.angle
        speed = post_finish_rider.speed
        vertical_speed = post_finish_rider.vertical_speed
        grounded = post_finish_rider.grounded
        lane = post_finish_rider.lane
        lane_position = post_finish_rider.lane_position
        lap = post_finish_rider.lap
        camera_x -= length * (lap - previous_lap)
        for rival in rivals:
            if not rival.get("eliminated", false):
                _step_ai_rider(rival, delta, tick_ms)
        _refresh_rider_contacts()
        _queue_native_controls()
        _trace_race_tick()
        ending_elapsed_ms += tick_ms
        if ending_elapsed_ms > 5000:
            race_ended = true
            physical_bike.set_physics_process(false)
            for rival in rivals:
                rival.physical.set_physics_process(false)
            if enhanced_mechanics and not comparison_drive and game_mode != GameMode.REPLAY:
                _finalize_race_summary()
                menu_screen = MenuScreen.RESULTS
            if game_mode == GameMode.MULTIPLAYER and netplay.is_continuous and netplay.is_host:
                netplay.send_race_ended()
            if comparison_drive: print("COMPARISON_ENDED %d" % comparison_tick)
            if comparison_drive and "--comparison-movie" in OS.get_cmdline_user_args():
                comparison_movie_frames = 120
    if race_ended:
        if comparison_movie_frames >= 0:
            comparison_movie_frames -= 1
            if comparison_movie_frames == 0:
                get_tree().quit()
        if engine_player.playing: engine_player.stop()
        if grunt_player.playing: grunt_player.stop()
    else:
        if DisplayServer.get_name() != "headless":
            if not engine_player.playing: engine_player.play()
            engine_player.pitch_scale = clampf(0.55 + absf(speed) / 865.0, 0.55, 1.55)
        _update_camera(delta)
        _update_particles(delta)
    message_time = maxf(0.0, message_time - delta)
    jump_banner_time = maxf(0.0, jump_banner_time - delta)
    lap_split_timer = maxf(0.0, lap_split_timer - delta)
    nemesis_alert_timer = maxf(0.0, nemesis_alert_timer - delta)
    flashback_banner_timer = maxf(0.0, flashback_banner_timer - delta)
    eliminator_alert_timer = maxf(0.0, eliminator_alert_timer - delta)
    queue_redraw()

func _update_enhanced_mechanics(delta: float) -> void:
    # Record Flashback snapshots while upright and moving.
    if not physical_bike.ragdoll:
        flashback.record(comparison_tick, {
            "x": x, "y": height, "vx": speed, "vy": vertical_speed,
            "lane_pos": lane_position, "lap": lap,
            "boost": physical_bike.ride_boost.meter, "heat": physical_bike.heat,
        })
    # Skill Chain tick + banking check.
    var banked := skill_chain.update(delta, physical_bike.wheel_contact(0), physical_bike.wheel_contact(1), angle, speed, physical_bike.boosting, physical_bike.ragdoll)
    if banked >= 2000:
        progression.unlock_accolade("skill_master")
    # Slipstream / Draft, Near Miss, and GRID Nemesis detection.
    var in_draft := false
    for rival in rivals:
        if rival.get("eliminated", false): continue
        var dx: float = rival.x - x
        var dlane: float = absf(rival.lane_position - lane_position)
        if dx > 85.0 and dx < 420.0 and dlane < 0.35 and speed > 300.0:
            in_draft = true
        if absf(dx) < 95.0 and dlane > 0.45 and dlane < 1.25 and speed > 450.0 and not physical_bike.ragdoll:
            skill_chain.trigger_near_miss()
        if absf(dx) < 115.0 and ArticulatedBike.bike_depths_overlap(rival.lane_position, lane_position):
            rival.contact_ticks = int(rival.get("contact_ticks", 0)) + 1
            if nemesis_id < 0 and int(rival.contact_ticks) >= 12:
                nemesis_id = int(rival.id)
                nemesis_name = str(rival.name)
                rival.physical.speed_mult += 0.06
                nemesis_alert_timer = 3.0
    drafting_active = in_draft
    if in_draft:
        physical_bike.draft_bonus = minf(0.15, physical_bike.draft_bonus + 0.25 * delta)
        physical_bike.ride_boost.add(2)
    else:
        physical_bike.draft_bonus = maxf(0.0, physical_bike.draft_bonus - 0.35 * delta)
    # Eliminator knockout timer.
    if game_mode == GameMode.ELIMINATOR:
        eliminator_timer -= delta
        if eliminator_timer <= 0.0:
            eliminator_timer = 15.0
            _eliminate_last_rider()
    # Stunt Jam 60-second freestyle timer.
    elif game_mode == GameMode.STUNT_JAM:
        stunt_jam_timer = maxf(0.0, stunt_jam_timer - delta)
        if stunt_jam_timer <= 0.0:
            skill_chain.bank()
            finished = true
            finish_tick = comparison_tick
            post_finish_rider = _make_ai_rider(physical_bike, player_index + 1, lane, lane_position, lap)
            ending_elapsed_ms = 4500

func _eliminate_last_rider() -> void:
    var worst_progress := Vector2i(999999, 999999)
    var worst_is_player := false
    var worst_rival: Dictionary = {}
    var active_rivals := 0
    for rival in rivals:
        if rival.get("eliminated", false): continue
        active_rivals += 1
        var p := Vector2i(int(rival.lap), int(rival.x))
        if p.x < worst_progress.x or (p.x == worst_progress.x and p.y < worst_progress.y):
            worst_progress = p
            worst_rival = rival
    var player_prog := Vector2i(lap, int(x))
    if player_prog.x < worst_progress.x or (player_prog.x == worst_progress.x and player_prog.y <= worst_progress.y):
        worst_is_player = true
    if worst_is_player:
        eliminator_alert = "YOU WERE ELIMINATED!"
        eliminator_alert_timer = 3.0
        finished = true
        finish_tick = comparison_tick
        post_finish_rider = _make_ai_rider(physical_bike, player_index + 1, lane, lane_position, lap)
        ending_elapsed_ms = 4200
    elif not worst_rival.is_empty():
        worst_rival.eliminated = true
        worst_rival.physical.set_physics_process(false)
        eliminator_alert = "ELIMINATED: %s (%d left)" % [worst_rival.name, active_rivals]
        eliminator_alert_timer = 3.0
        if active_rivals <= 1:
            player_rank = 1
            eliminator_alert = "LAST RIDER STANDING!"
            eliminator_alert_timer = 4.0
            progression.unlock_accolade("eliminator_win")
            finished = true
            finish_tick = comparison_tick
            post_finish_rider = _make_ai_rider(physical_bike, player_index + 1, lane, lane_position, lap)
            ending_elapsed_ms = 4200

func _time_trial_targets() -> Dictionary:
    var gold := maxf(25.0, (length * 3.0) / 620.0)
    return {"gold": gold, "silver": gold * 1.12, "bronze": gold * 1.28}

func _finalize_race_summary() -> void:
    skill_chain.bank()
    var beat_nemesis := false
    if nemesis_id > 0 and nemesis_id - 1 < rider_ranks.size():
        beat_nemesis = player_rank < rider_ranks[nemesis_id - 1]
    var diff: Dictionary = DIFFICULTIES[difficulty_index]
    var summary := progression.record_race_result(
        player_rank, maxi(1, race_order.size()), skill_chain.total_banked,
        flashback.used_count, int(diff.flashbacks), beat_nemesis,
        TRACKS[track_index], elapsed
    )
    summary["mode"] = game_mode
    summary["rank"] = player_rank
    summary["total_riders"] = maxi(1, race_order.size())
    summary["elapsed"] = elapsed
    summary["best_lap"] = best_lap_time
    summary["skill_score"] = skill_chain.total_banked
    summary["highest_chain"] = skill_chain.highest_chain
    summary["medal"] = ""
    if game_mode == GameMode.TIME_TRIAL:
        var targets := _time_trial_targets()
        if elapsed <= targets.gold:
            summary["medal"] = "GOLD"
            progression.unlock_accolade("time_gold")
        elif elapsed <= targets.silver:
            summary["medal"] = "SILVER"
        elif elapsed <= targets.bronze:
            summary["medal"] = "BRONZE"
    elif game_mode == GameMode.STUNT_JAM:
        if skill_chain.total_banked >= 14000:
            summary["medal"] = "GOLD"
            progression.unlock_accolade("stunt_ace")
        elif skill_chain.total_banked >= 8000:
            summary["medal"] = "SILVER"
        elif skill_chain.total_banked >= 4000:
            summary["medal"] = "BRONZE"
    elif game_mode == GameMode.SINGLEPLAYER:
        var pts: int = CHAMPIONSHIP_POINTS[player_rank - 1] if player_rank <= CHAMPIONSHIP_POINTS.size() else 0
        circuit_points += pts
        summary["circuit_points"] = circuit_points
        summary["circuit_race_num"] = circuit_stage + 1
        summary["circuit_race_total"] = circuits[circuit_index].tracks.size() if not circuits.is_empty() else 1
        if not _has_next_circuit_race() and not circuits.is_empty():
            var cname: String = circuits[circuit_index].name
            if circuit_points >= 55:
                summary["medal"] = "GOLD"
                progression.circuit_medals[cname] = "GOLD"
                progression.unlock_accolade("circuit_champ")
            elif circuit_points >= 35:
                summary["medal"] = "SILVER"
                progression.circuit_medals[cname] = "SILVER"
            else:
                summary["medal"] = "BRONZE"
                progression.circuit_medals[cname] = "BRONZE"
            progression.save()
    last_race_summary = summary

func _update_camera(delta: float) -> void:
    var ms := delta * 1000.0
    var focus_x := x
    var focus_y := height + 45.0
    var focus_speed := speed
    if game_mode == GameMode.MULTIPLAYER and mp_is_spectating:
        var found := false
        for rival in rivals:
            if rival.id - 1 == mp_spectate_slot:
                focus_x = rival.x
                focus_y = rival.height + 45.0
                focus_speed = rival.speed
                found = true
                break
        if not found and not rivals.is_empty():
            focus_x = rivals[0].x
            focus_y = rivals[0].height + 45.0
            focus_speed = rivals[0].speed
    elif physical_bike.ragdoll and physical_bike.driver.has("Chest"):
        var chest: RigidBody2D = physical_bike.driver["Chest"]
        if is_instance_valid(chest):
            focus_x = chest.position.x
            focus_y = chest.position.y
    var target_zoom := clampf(focus_speed / 750.0, 1.0, 2.0)
    camera_zoom = lerpf(camera_zoom, target_zoom, minf(1.0, 0.001 * ms))
    var target_x := focus_x - SCREEN_W * 0.25
    var target_y := focus_y - SCREEN_H * 0.5
    var diff_x := target_x - camera_x
    if diff_x < -length * 0.5:
        camera_x = target_x
    else:
        camera_bg_x += target_x - camera_prev_bg_x
    camera_prev_bg_x = target_x
    if absf(target_x - camera_x) > 1000.0:
        camera_x = target_x
        camera_y = target_y
    else:
        var cam_rate := minf(1.0, 0.005 * ms)
        camera_x = lerpf(camera_x, target_x, cam_rate)
        camera_y = lerpf(camera_y, target_y, cam_rate)

func _update_particles(delta: float) -> void:
    var i := particles.size() - 1
    while i >= 0:
        var p: Dictionary = particles[i]
        p.age += delta
        if p.age >= p.life:
            particles.remove_at(i)
        else:
            p.x += p.vx * delta
            p.y += p.vy * delta
            if p.kind == 1:
                p.vy += 320.0 * delta
        i -= 1
    if particles.size() > 260:
        return
    if comparison_tick % 3 == 0:
        _emit_bike_particles(physical_bike, lane_position, speed)
        for rival in rivals:
            if absf(rival.x - (camera_x + SCREEN_W * 0.5)) < 900.0:
                _emit_bike_particles(rival.physical, rival.lane_position, rival.speed)

func _emit_bike_particles(rig: ArticulatedBike, depth: float, rider_speed: float) -> void:
    if rig.ragdoll or not is_instance_valid(rig.wheels[0]): return
    var wz := depth * 100.0 + 50.0
    var rear := rig.wheels[0].global_position
    var exhaust := rear + Vector2(-18, -14).rotated(rig.chassis.rotation)
    particles.append({
        "x": exhaust.x, "y": exhaust.y, "z": wz,
        "vx": -60.0 - absf(rider_speed) * 0.15 + randf_range(-15.0, 15.0),
        "vy": randf_range(-30.0, -5.0),
        "age": 0.0, "life": 0.55, "size": randf_range(10.0, 18.0), "kind": 0,
    })
    if rig.wheel_contact(0) and absf(rider_speed) > 180.0:
        particles.append({
            "x": rear.x - 10.0, "y": rear.y + 14.0, "z": wz,
            "vx": -rider_speed * 0.25 + randf_range(-40.0, 20.0),
            "vy": randf_range(-110.0, -40.0),
            "age": 0.0, "life": 0.35, "size": randf_range(5.0, 9.0), "kind": 1,
        })

func _step_native_world(tick_ms: int) -> void:
    if native_world == null: return
    native_world.step()
    physical_bike.update_native_physics(tick_ms)
    for rival in rivals:
        rival.physical.update_native_physics(tick_ms)

func _queue_native_controls() -> void:
    # TankVehicle updates its motor after the current Box2D step.
    if native_world == null: return
    physical_bike.update_native_controls()
    for rival in rivals:
        rival.physical.update_native_controls()

func _update_race_rank() -> void:
    # World::update maintains the previous order at equal lap and x positions.
    var total := race_order.size()
    if total == 0:
        player_rank = 1
        return
    race_progress[player_index] = Vector2i(lap, int(x))
    for rival in rivals:
        if rival.id - 1 < total:
            race_progress[rival.id - 1] = Vector2i(rival.lap, int(rival.x))
    for i in range(1, total):
        var rider := race_order[i]
        var progress := race_progress[rider]
        var next := i
        while next > 0:
            var previous := race_progress[race_order[next - 1]]
            if previous.x < progress.x or (previous.x == progress.x and previous.y <= progress.y):
                break
            race_order[next] = race_order[next - 1]
            next -= 1
        race_order[next] = rider
    for i in total:
        rider_ranks[race_order[i]] = total - i
    player_rank = rider_ranks[player_index]

func _update_practice_tutorial() -> void:
    match practice_stage:
        1:
            if speed > 200.0:
                practice_stage = 2
                practice_prompt = "Great! Now hold Brake/Reverse ('Z') to reverse."
        2:
            if speed < -200.0:
                practice_stage = 3
                practice_prompt = "Awesome! Pop a wheelie with Left Arrow."
        3:
            if angle < -PI / 8.0 and angular_velocity < 2.0:
                practice_stage = 4
                practice_prompt = "Fantastic! Pull a stoppie with Right Arrow."
        4:
            if angle > PI / 8.0 and angular_velocity > 2.0:
                practice_stage = 5
                practice_prompt = "Quick learner! Jump the next hills and land flat on both wheels."
        5:
            if x > 10000.0:
                practice_stage = 6
                practice_prompt = "Boulder ahead! Change lanes with Up / Down Arrow."
        6:
            if lane_position > 0.5:
                practice_stage = 7
                practice_prompt = "Great! Try a mid-air backflip (hold Left Arrow) or stunt ('S')!"
        7:
            if boost >= 100.0:
                practice_stage = 8
                practice_prompt = "Turbo ready! Press Space to boost, or Esc to return to menu."

func _update_player_injury(tick_ms: int) -> void:
    injury_alpha = maxi(0, injury_alpha - tick_ms)
    if not physical_bike.ragdoll: return
    var contacts := physical_bike.head_contact_count()
    if contacts == 0: return
    injury_alpha = mini(255, injury_alpha + 50 * contacts)
    if not grunt_player.playing and DisplayServer.get_name() != "headless":
        grunt_player.stream = GRUNT_SOUNDS.pick_random()
        grunt_player.play()

func _update_player_jump(tick_ms: int, wheel_contact: bool) -> void:
    if physical_bike.ragdoll:
        stunt_tick = -1
    elif stunt_tick < 0:
        var landing := _update_ride_boost(physical_bike, tick_ms)
        if not landing.is_empty():
            message = landing
            message_time = 1.5
            match landing:
                "Awesome jump!":
                    jump_banner_tex = AWESOME_JUMP_TEX
                    jump_banner_time = 2.0
                    if enhanced_mechanics:
                        skill_chain.add_skill("AWESOME JUMP", 600, 0.5)
                "Good jump!":
                    jump_banner_tex = GOOD_JUMP_TEX
                    jump_banner_time = 2.0
                    if enhanced_mechanics:
                        skill_chain.add_skill("GOOD JUMP", 350, 0.35)
                "Bad jump":
                    jump_banner_tex = BAD_JUMP_TEX
                    jump_banner_time = 2.0
    elif wheel_contact:
        physical_bike.bail()
        stunt_tick = -1
        message = "Stunt interrupted!"
        message_time = 1.5
    else:
        _update_ride_boost(physical_bike, tick_ms)
        _advance_stunt()

func _advance_stunt() -> void:
    stunt_tick += 1
    var frame := int(stunt_tick / 1.5)
    if frame >= stunt_frames.size():
        stunt_tick = -1
        physical_bike.set_riding_pose({})
        physical_bike.ride_boost.add(1500)
        if enhanced_mechanics:
            skill_chain.add_skill("STUNT", 500, 0.5)
    else:
        physical_bike.set_riding_pose(stunt_frames[frame])

func _make_ai_rider(rig: ArticulatedBike, id: int, current_lane: int, depth: float, completed_laps: int) -> Dictionary:
    var rider_name := "RIDER %d" % id
    if not random_names.is_empty():
        rider_name = random_names[(id * 37) % random_names.size()]
    return {
        "x": rig.chassis.position.x, "height": rig.chassis.position.y,
        "speed": rig.chassis.linear_velocity.x, "vertical_speed": rig.chassis.linear_velocity.y,
        "angle": rig.chassis.rotation, "grounded": false, "id": id, "name": rider_name, "physical": rig,
        "lane": current_lane, "lane_position": depth, "input_lane_delta": 0,
        "pending_lane_tick": -1, "pending_lane_delta": 0,
        "lap": completed_laps, "commit_backflip": false, "stalled_time": 0.0,
        "eliminated": false, "contact_ticks": 0,
    }

func _step_ai_rider(rival: Dictionary, delta: float, tick_ms: int) -> void:
    var rig: ArticulatedBike = rival.physical
    var previous_position := Vector2(rival.x, rival.height)
    var previous_angle: float = rival.angle
    rival.x = rig.chassis.position.x
    rival.height = rig.chassis.position.y
    rival.speed = rig.chassis.linear_velocity.x
    rival.vertical_speed = rig.chassis.linear_velocity.y
    rival.angle = rig.chassis.rotation
    rival.grounded = rig.wheel_contact(0) or rig.wheel_contact(1)
    if rival.pending_lane_tick == comparison_tick:
        rival.input_lane_delta += rival.pending_lane_delta
        rival.pending_lane_tick = -1
    if rival.grounded and not rig.ragdoll and (rig != physical_bike or stunt_tick < 0):
        rival.lane_position = _step_rider_sideways(rig, rival.lane_position, rival.input_lane_delta, delta)
        rival.lane = clampi(roundi(rival.lane_position), 0, 4)
        _queue_ai_lane_input(rival, comparison_tick - 1)
    if rig == physical_bike:
        _update_player_jump(tick_ms, rival.grounded)
    else:
        _update_ride_boost(rig, tick_ms)
    if not rig.ragdoll and rig.wheel_contact(0) and rig.wheel_contact(1):
        rig.ride_boost.activate()
    _consume_ride_boost(rig, tick_ms)
    _apply_surface_hazard(rig, rival.x, rival.lane)
    _update_ai_controls(rival, delta, tick_ms, previous_position, previous_angle)
    if rival.x >= length - 800.0:
        rival.lap += 1
        rival.x -= length
        rig.shift_x(-length)
    elif rival.x < -1200.0:
        rival.lap -= 1
        rival.x += length
        rig.shift_x(length)

func _step_rider_sideways(rig: ArticulatedBike, depth: float, input_delta: int, delta: float) -> float:
    # A released key leaves the current move latched until a lane boundary.
    if input_delta != 0:
        rig.lane_delta = input_delta
    var next_depth := clampf(depth + rig.lane_delta * 6.0 * delta, 0.0, 4.0)
    if not _can_move_sideways(rig, depth, next_depth):
        next_depth = depth
    if floori(depth + 0.0001) != floori(next_depth + 0.0001):
        rig.lane_delta = 0
    rig.set_player_lane(next_depth)
    return next_depth

func _queue_ai_lane_input(rival: Dictionary, legacy_tick: int) -> void:
    # TankVehicle::update queues AI key events after it moves the rider.
    if legacy_tick % 20 != 0:
        return
    var direction := 0
    if rival.input_lane_delta != 0:
        direction = -signi(rival.input_lane_delta)
    else:
        var primary := -1 if rival.id % 2 == 0 else 1
        if legacy_tick % (120 + rival.id * 20) == 0:
            direction = primary
        elif legacy_tick % (60 + rival.id * 20) == 0:
            direction = -primary
    if direction != 0:
        rival.pending_lane_delta = direction
        rival.pending_lane_tick = legacy_tick + LEGACY_INPUT_DELAY + 1

func _trace_race_tick() -> void:
    if comparison_drive and comparison_tick % 60 == 0:
        print("COMPARISON %d %d %d %d %d %d %d" % [comparison_tick, int(x), int(height + 45.0), int(lane_position * 100 + 50), lap, physical_bike.ride_boost.meter, finish_tick])
        if "--comparison-riders" in OS.get_cmdline_user_args():
            print("COMPARISON_SUSPENSION %d %.3f %.3f %d %d %d" % [comparison_tick, physical_bike.suspension_travel(0),
                physical_bike.suspension_travel(1), 3 if physical_bike.ragdoll else 2,
                int(physical_bike.wheel_contact(0)), int(physical_bike.wheel_contact(1))])
            if physical_bike.ragdoll:
                for part_index in ArticulatedBike.DRIVER_PARTS.size():
                    var part_name: String = ArticulatedBike.DRIVER_PARTS[part_index][0]
                    var part: RigidBody2D = physical_bike.driver[part_name]
                    print("COMPARISON_PART %d %d %.3f %.3f %.3f" % [comparison_tick, part_index, part.position.x, part.position.y, part.rotation])
            print("COMPARISON_RIDER %d 10 %d %d %d %d %.3f %.3f %.3f" % [comparison_tick, int(x), int(height + 45), int(lane_position * 100 + 50), lap, speed / 100.0, vertical_speed / 100.0, angle])
            for rival in rivals:
                print("COMPARISON_RIDER %d %d %d %d %d %d %.3f %.3f %.3f" % [comparison_tick, rival.id - 1, int(rival.x), int(rival.height + 45), int(rival.lane_position * 100 + 50), rival.lap, rival.speed / 100.0, rival.vertical_speed / 100.0, rival.angle])

func _track_angle(at_x: float) -> float:
    for i in range(1, points.size()):
        if at_x < points[i].x:
            var segment := points[i] - points[i - 1]
            return atan2(segment.x, segment.y) - PI / 2.0
    return 0.0

func _update_ride_boost(rig: ArticulatedBike, tick_ms: int) -> String:
    if rig.ragdoll: return ""
    var rear := rig.wheel_contact(0)
    var front := rig.wheel_contact(1)
    var slope := _track_angle(rig.chassis.position.x) if rear or front else 0.0
    return rig.ride_boost.update_jump(tick_ms, rear, front, rig.chassis.rotation, slope)

func _consume_ride_boost(rig: ArticulatedBike, tick_ms: int) -> void:
    rig.boosting = rig.ride_boost.active
    rig.ride_boost.consume(tick_ms)

func _update_ai_controls(rival: Dictionary, delta: float, tick_ms: int, previous_position: Vector2, previous_angle: float) -> void:
    var rig: ArticulatedBike = rival.physical
    if rig.ragdoll:
        rival.stalled_time = 0.0
        return

    # TankVehicle::update uses a one-meter-per-second stall threshold.
    if rig.chassis.linear_velocity.length_squared() < ArticulatedBike.UNITS_PER_METER ** 2:
        rival.stalled_time += tick_ms / 1000.0 if native_world != null else delta
        if rival.stalled_time > 2.0:
            rival.stalled_time = 0.0
            rig.bail()
    else:
        rival.stalled_time = 0.0

    # TankVehicle decides from the latest velocity and contact data, but its
    # stored pose and track position are from the last completed update.
    var control_position := previous_position if native_world != null else Vector2(rival.x, rival.height)
    var control_angle := previous_angle if native_world != null else float(rival.angle)
    var slope_degrees := int(rad_to_deg(_track_angle(control_position.x))) if rival.speed < 0.0 else 0
    rig.throttle = -1 if rival.speed < 0.0 and slope_degrees > 15 else 1
    rig.jets = 0
    var angle := wrapf(control_angle, -PI, PI)
    if rival.grounded:
        rival.commit_backflip = false
        if rig.wheel_contact(0) and not rig.wheel_contact(1) and angle < -0.5:
            rig.jets = 1
        return

    # The legacy position is measured 45 units below the chassis center.
    if ground(control_position.x) - (control_position.y + 45.0) > 10.0 and rival.vertical_speed < -300.0:
        rival.commit_backflip = true
    if rival.commit_backflip:
        rig.jets = 1 if angle > 0.5 else -1
        if angle > 0.5:
            rival.commit_backflip = false
    elif angle > 0.5:
        rig.jets = -1
    elif angle < -0.5:
        rig.jets = 1

func _refresh_rider_contacts() -> void:
    var rigs: Array[ArticulatedBike] = [physical_bike]
    var positions: Array[float] = [lane_position]
    var xs: Array[float] = [physical_bike.chassis.position.x]
    for rival in rivals:
        rigs.append(rival.physical)
        positions.append(rival.lane_position)
        xs.append(rival.physical.chassis.position.x)
    var masks: Array[int] = []
    masks.resize(rigs.size())
    masks.fill(0)
    for a in rigs.size():
        for b in range(a + 1, rigs.size()):
            if absf(xs[a] - xs[b]) <= 350.0 and ArticulatedBike.bike_depths_overlap(positions[a], positions[b]):
                masks[a] |= rigs[b].rider_layer
                masks[b] |= rigs[a].rider_layer
    for i in rigs.size():
        rigs[i].set_nearby_riders(masks[i])

func _can_move_sideways(rig: ArticulatedBike, current_depth: float, target_depth: float) -> bool:
    if is_equal_approx(current_depth, target_depth):
        return true
    var at := rig.chassis.position
    if lane_occupied(rig, at, target_depth):
        return false
    if floori(current_depth + 0.0001) == floori(target_depth + 0.0001):
        return true
    return physical_bike.obstacle_contacts_at(at, target_depth) <= physical_bike.obstacle_contacts_at(at, current_depth)

func lane_occupied(rig: ArticulatedBike, at: Vector2, target_lane: float, ignore_height := false) -> bool:
    if rig != physical_bike and _bike_overlaps(physical_bike, lane_position, at, target_lane, ignore_height):
        return true
    for rival in rivals:
        if rival.physical != rig and _bike_overlaps(rival.physical, rival.lane_position, at, target_lane, ignore_height):
            return true
    return false

func _bike_overlaps(rig: ArticulatedBike, other_lane: float, at: Vector2, target_lane: float, ignore_height: bool) -> bool:
    var other := rig.chassis.position
    return ArticulatedBike.bike_depths_overlap(other_lane, target_lane) and absf(other.x - at.x) <= 100.0 and (ignore_height or absf(other.y - at.y) <= 150.0)

func _respawn_position(rig: ArticulatedBike, start_x: float, target_lane: float) -> Vector2:
    var at := Vector2(start_x, ground(start_x) - 245.0)
    while lane_occupied(rig, at, target_lane, true):
        at.x += 200.0
        at.y = ground(at.x) - 245.0
    return at

func _request_recovery(rig: ArticulatedBike):
    call_deferred("_recover_player", rig)

func _apply_surface_hazard(rig: ArticulatedBike, rider_x: float, rider_lane: int) -> void:
    var in_water := false
    for obstacle in obstacles:
        if obstacle.type == "WaterHazard" and absf(rider_x - obstacle.x) <= 50.0 and rider_lane >= obstacle.lane and rider_lane <= obstacle.lane + 1:
            in_water = true
            break
        elif obstacle.type == "WideWaterHazard" and absf(rider_x - obstacle.x) <= 50.0:
            in_water = true
            break
    rig.motor_speed_limit = 10.0 if in_water else 50.0

func _recover_player(rig: ArticulatedBike):
    if rig != physical_bike or not is_instance_valid(rig) or not rig.ragdoll or race_ended: return
    if game_mode == GameMode.PRACTICE:
        x = maxf(0.0, physical_bike.chassis.position.x - 1000.0)
    else:
        x = physical_bike.chassis.position.x + 200.0
        lane = (lane + 1) % 5
        lane_position = float(lane)
        physical_bike.set_player_lane(lane_position)
    var at := _respawn_position(rig, x, lane_position)
    x = at.x
    height = at.y
    physical_bike.reset_at(at)
    if not post_finish_rider.is_empty():
        post_finish_rider.lane = lane
        post_finish_rider.lane_position = lane_position
    stunt_tick = -1

func _request_rival_recovery(rival: Dictionary):
    call_deferred("_recover_rival", rival)

func _recover_rival(rival: Dictionary):
    var rig: ArticulatedBike = rival.physical
    if not is_instance_valid(rig) or not rig.is_inside_tree() or not rig.ragdoll or race_ended: return
    rival.x = rig.chassis.position.x + 200.0
    rival.lane = (rival.lane + 1) % 5
    rival.lane_position = float(rival.lane)
    rig.set_player_lane(rival.lane_position)
    var at := _respawn_position(rig, rival.x, rival.lane_position)
    rival.x = at.x
    rig.reset_at(at)

func world_to_screen(wx: float, wy: float, wz: float = 0.0) -> Vector2:
    var view_w := SCREEN_W * camera_zoom
    var view_h := SCREEN_H * camera_zoom
    var view_left := camera_x - (view_w - SCREEN_W) * 0.5
    var view_top := camera_y - (view_h - SCREEN_H) * 0.5
    return Vector2((wx - view_left) / camera_zoom, (wy + wz * 0.5 - view_top) / camera_zoom)

func screen_pos(world_x: float, world_y: float, which_lane: float) -> Vector2:
    return world_to_screen(world_x, world_y, which_lane * 100.0 + 50.0)

func _draw():
    var size := get_viewport_rect().size
    draw_rect(Rect2(Vector2.ZERO, size), Color("adc9d8"))
    if points.size() < 2: return
    var view_w := SCREEN_W * camera_zoom
    var view_h := SCREEN_H * camera_zoom
    var start_w := -(view_w - SCREEN_W) * 0.5
    var start_h := -(view_h - SCREEN_H) * 0.5
    var view_left := camera_x + start_w
    var view_right := view_left + view_w
    var view_top := camera_y + start_h
    _draw_landscape_layers(landscape_bg, start_w, view_w, view_top)
    for i in range(1, points.size()):
        var left := points[i - 1]
        var right := points[i]
        if right.x >= view_left - 200.0 and left.x <= view_right + 200.0 and right.x > left.x:
            _draw_track_segment(left, right)
    _draw_particles()
    if game_mode != GameMode.EDITOR:
        for rival in rivals:
            if rival.x >= view_left - 400.0 and rival.x <= view_right + 400.0:
                _draw_rider(rival.physical, rival.lane_position, RIDER_SHADOW, true)
        _draw_rider(physical_bike, lane_position, RIDER_SHADOW, true)
    else:
        # World::draw renders black control boxes on track points in editor mode.
        var box_size := Vector2.ONE * maxf(4.0, 20.0 / camera_zoom)
        for pt in points:
            if pt.x >= view_left - 100.0 and pt.x <= view_right + 100.0:
                var sp := world_to_screen(pt.x, pt.y, 0.0)
                draw_rect(Rect2(sp - box_size * 0.5, box_size), Color.BLACK)
    # Depth-sort obstacles and riders by Z so riders pass cleanly in front of/behind obstacles.
    var drawables: Array[Dictionary] = []
    for obstacle in obstacles:
        if obstacle.x < view_left - 600.0 or obstacle.x > view_right + 600.0: continue
        if obstacle.type == "Energizer":
            drawables.append({"z": obstacle.lane * 100.0 + 50.0, "kind": 2, "data": obstacle})
        elif OBSTACLE_VISUALS.has(obstacle.type):
            var vis: Dictionary = OBSTACLE_VISUALS[obstacle.type]
            for entry in vis.sprites:
                drawables.append({"z": obstacle.lane * 100.0 + float(entry[1]), "kind": 1, "data": obstacle, "tex": entry[0], "origin": vis.origin})
    if game_mode != GameMode.EDITOR:
        var player_tint: Color = progression.current_bike().color if enhanced_mechanics else BIKE_COLORS[11]
        for rival in rivals:
            if not rival.get("eliminated", false) and rival.x >= view_left - 400.0 and rival.x <= view_right + 400.0:
                drawables.append({"z": rival.lane_position * 100.0 + 50.0, "kind": 0, "rig": rival.physical, "depth": rival.lane_position, "tint": BIKE_COLORS[rival.id % 14]})
        drawables.append({"z": lane_position * 100.0 + 50.0, "kind": 0, "rig": physical_bike, "depth": lane_position, "tint": player_tint})
    drawables.sort_custom(func(a, b): return a.z < b.z)
    for item in drawables:
        match item.kind:
            0: _draw_rider(item.rig, item.depth, item.tint, false)
            1: _draw_obstacle_sprite(item.data, item.tex, item.origin)
            2: _draw_energizer(item.data)
    if game_mode != GameMode.EDITOR:
        _draw_rider_names(view_left, view_right)
    _draw_landscape_layers(landscape_fg, start_w, view_w, view_top)
    if injury_alpha > 0:
        draw_texture_rect(INJURY_OVERLAY, Rect2(Vector2.ZERO, size), false, Color(1, 1, 1, injury_alpha / 255.0))
    if jump_banner_time > 0.0 and jump_banner_tex != null:
        var banner_rot := deg_to_rad(sin(comparison_tick / 50.0) * 30.0)
        var banner_scale := 1.0 + sin(comparison_tick / 100.0) * 0.25
        draw_set_transform(Vector2(size.x * 0.5, 175.0), banner_rot, Vector2.ONE * banner_scale)
        draw_texture(jump_banner_tex, -jump_banner_tex.get_size() * 0.5)
        draw_set_transform(Vector2.ZERO)
    var font = GAME_FONT
    if game_mode != GameMode.EDITOR:
        var gauge_origin := Vector2(size.x - 273, 50)
        draw_texture(GAUGE, gauge_origin)
        var boost_active: bool = physical_bike.ride_boost.active
        var boost_shade := 1.0 if boost_active else 0.5
        if not boost_active and boost >= 100.0:
            boost_shade = 0.5 + 0.5 * sin(comparison_tick * TAU / 30.0)
        var boost_texture := BOOST_ACTIVE_LEVEL if boost_active else BOOST_LEVEL
        _draw_gauge_level(boost_texture, gauge_origin + Vector2(44, 71), Vector2(52, 52), 52.0,
            boost / 100.0, Color(boost_shade, boost_shade, boost_shade))
        _draw_gauge_level(SPEED_LEVEL, gauge_origin + Vector2(27, 57), Vector2(69, 67), 68.0,
            absf(speed) / (20.0 * ArticulatedBike.UNITS_PER_METER), Color.WHITE)
        draw_string(font, gauge_origin + Vector2(132, 78), "LAP: %d/3" % (lap + 1), HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.BLACK)
        draw_string(font, gauge_origin + Vector2(132, 98), "POS: %d/%d" % [player_rank, maxi(1, race_order.size())], HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.BLACK)
    else:
        draw_rect(Rect2(16, 16, 700, 56), Color(0, 0, 0, 0.65))
        draw_string(font, Vector2(28, 40), "TRACK EDITOR (%s) - Obstacle: %s [1-6]" % [TRACKS[track_index], EDITOR_OBSTACLES[editor_obstacle_index]], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
        draw_string(font, Vector2(28, 62), "Left/Right pan  |  Left-click place  |  Right-click delete  |  S save  |  Esc menu", HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color("d0e4ff"))
    if game_mode == GameMode.REPLAY and not race_ended:
        draw_rect(Rect2(20, 20, 120, 34), Color(0.75, 0.1, 0.1, 0.8))
        draw_string(font, Vector2(36, 43), "REPLAY", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
    if game_mode == GameMode.PRACTICE and not practice_prompt.is_empty() and not race_ended:
        draw_rect(Rect2(20, 20, 660, 44), Color(0, 0, 0, 0.6))
        draw_string(font, Vector2(32, 48), practice_prompt, HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color.WHITE)
    if finished and not race_ended:
        var podium_tex: Texture2D = RACE_OVER_TEX
        match player_rank:
            1: podium_tex = FIRST_PLACE_TEX
            2: podium_tex = SECOND_PLACE_TEX
            3: podium_tex = THIRD_PLACE_TEX
        draw_texture(podium_tex, Vector2((size.x - podium_tex.get_width()) * 0.5, 110.0))
    if enhanced_mechanics and not race_ended and game_mode != GameMode.EDITOR:
        _draw_enhanced_hud(size, font)
    if show_touch_controls():
        _draw_touch_controls(font)
    if message_time > 0 and jump_banner_time <= 0.0:
        draw_string(font, Vector2(540, 95), message, HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color.WHITE)
    if race_ended:
        _draw_menu(size, font)

func _draw_touch_controls(font: Font) -> void:
    var pressed_ids := {}
    for id in active_touches.values():
        pressed_ids[id] = true
    for btn in TOUCH_BUTTONS:
        if btn.id == "rewind" and (not enhanced_mechanics or flashback.remaining <= 0):
            continue
        if mp_is_spectating and btn.id not in ["left", "right", "menu"]:
            continue
        var r: Rect2 = btn.rect
        var col: Color = btn.color
        if btn.id == "boost" and boost >= 100.0:
            col = Color(0.20, 0.86, 0.95, 0.85)
        if pressed_ids.has(btn.id):
            col = col.lightened(0.32)
            col.a = minf(0.95, col.a + 0.2)
        draw_rect(r, col)
        draw_rect(r, Color(1, 1, 1, 0.55 if pressed_ids.has(btn.id) else 0.28), false, 2.0)
        var fsize := 13 if btn.id == "menu" else (22 if btn.id == "gas" else 16)
        var lbl: String = btn.label
        if btn.id == "rewind":
            lbl = "REW %d" % flashback.remaining
        var tw := font.get_string_size(lbl, HORIZONTAL_ALIGNMENT_LEFT, -1, fsize).x
        var tx := r.position.x + (r.size.x - tw) * 0.5
        var ty := r.position.y + r.size.y * 0.5 + fsize * 0.35
        draw_string(font, Vector2(tx, ty), lbl, HORIZONTAL_ALIGNMENT_LEFT, -1, fsize, Color.WHITE)

func _draw_enhanced_hud(size: Vector2, font: Font) -> void:
    # Top-center track progress minimap bar.
    var bar := Rect2(262, 16, 460, 14)
    draw_rect(bar, Color(0, 0, 0, 0.55))
    draw_rect(Rect2(bar.position, Vector2(bar.size.x, 2)), Color(1, 1, 1, 0.3))
    for rival in rivals:
        if rival.get("eliminated", false): continue
        var frac := clampf(rival.x / maxf(1.0, length), 0.0, 1.0)
        var dot_col := Color(0.95, 0.15, 0.2) if int(rival.id) == nemesis_id else Color(0.85, 0.85, 0.85, 0.8)
        draw_circle(Vector2(bar.position.x + frac * bar.size.x, bar.position.y + 7), 4.0 if int(rival.id) == nemesis_id else 2.5, dot_col)
    var p_frac := clampf(x / maxf(1.0, length), 0.0, 1.0)
    draw_circle(Vector2(bar.position.x + p_frac * bar.size.x, bar.position.y + 7), 4.5, Color("4cf2ff"))
    # Top-left telemetry card: timer, split, engine heat, flashbacks, drafting.
    var card_y := 74.0 if (game_mode == GameMode.PRACTICE and not practice_prompt.is_empty()) else 16.0
    draw_rect(Rect2(16, card_y, 224, 118), Color(0.06, 0.08, 0.12, 0.72))
    draw_string(font, Vector2(26, card_y + 24), "TIME: %02d:%05.2f" % [int(elapsed) / 60, fmod(elapsed, 60.0)], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
    if lap_split_timer > 0.0 and best_lap_time > 0.0:
        var split_col := Color("4cff88") if last_lap_split <= 0.0 else Color("ff6666")
        draw_string(font, Vector2(26, card_y + 44), "SPLIT: %+.2fs" % last_lap_split, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, split_col)
    elif game_mode == GameMode.ELIMINATOR:
        draw_string(font, Vector2(26, card_y + 44), "KNOCKOUT: %.1fs" % eliminator_timer, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color("ff9944"))
    elif game_mode == GameMode.STUNT_JAM:
        draw_string(font, Vector2(26, card_y + 44), "STUNT JAM: %.1fs" % stunt_jam_timer, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color("ffd24c"))
    elif game_mode == GameMode.TIME_TRIAL:
        var t := _time_trial_targets()
        draw_string(font, Vector2(26, card_y + 44), "GOLD: %.1fs" % t.gold, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color("ffd24c"))
    else:
        draw_string(font, Vector2(26, card_y + 44), "%s  [%s %d]" % [progression.current_bike().name, progression.current_bike().class, progression.performance_index()], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color("a8d8ff"))
    # Engine Heat bar (Excitebike-style).
    draw_string(font, Vector2(26, card_y + 66), "HEAT" if not physical_bike.overheated else "OVERHEAT!", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color("ff4444") if physical_bike.overheated else Color("cccccc"))
    draw_rect(Rect2(88, card_y + 55, 138, 12), Color(0.2, 0.2, 0.25, 0.9))
    var heat_frac := clampf(physical_bike.heat / 100.0, 0.0, 1.0)
    var heat_col := Color("3ce87a") if heat_frac < 0.55 else (Color("ffae2b") if heat_frac < 0.85 else Color("ff3b3b"))
    draw_rect(Rect2(88, card_y + 55, 138.0 * heat_frac, 12), heat_col)
    # Flashbacks + Draft indicator.
    draw_string(font, Vector2(26, card_y + 88), "F: FLASHBACK x%d" % flashback.remaining, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color("c8e8ff") if flashback.remaining > 0 else Color(0.5, 0.5, 0.5))
    if drafting_active:
        draw_string(font, Vector2(26, card_y + 108), "SLIPSTREAM DRAFT!", HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color("61f3e4"))
    elif game_mode == GameMode.STUNT_JAM:
        draw_string(font, Vector2(26, card_y + 108), "SCORE: %d" % skill_chain.total_banked, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color("ffd24c"))
    # Forza Horizon Skill Chain HUD (bottom-center).
    if skill_chain.pending_score > 0 or skill_chain.label_timer > 0.0:
        var sc_rect := Rect2(size.x * 0.5 - 165, size.y - 98, 330, 68)
        draw_rect(sc_rect, Color(0.06, 0.08, 0.14, 0.78))
        if skill_chain.pending_score > 0:
            draw_string(font, Vector2(sc_rect.position.x + 16, sc_rect.position.y + 30), "%d  x %.2f" % [skill_chain.pending_score, skill_chain.multiplier], HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color("ffd24c"))
            var t_frac := clampf(skill_chain.timer / SkillChain.CHAIN_TIMEOUT, 0.0, 1.0)
            draw_rect(Rect2(sc_rect.position.x + 16, sc_rect.position.y + 56, 298.0 * t_frac, 5), Color("4cf2ff"))
        if skill_chain.label_timer > 0.0:
            var lcol := Color("ff5555") if skill_chain.chain_broken_timer > 0.0 else Color.WHITE
            draw_string(font, Vector2(sc_rect.position.x + 16, sc_rect.position.y + 50), skill_chain.last_skill_label, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, lcol)
    # Alerts: Countdown, Nemesis, Eliminator.
    if countdown_timer > 0.0:
        var light_txt := "3" if countdown_timer > 1.6 else ("2" if countdown_timer > 0.8 else "1")
        draw_rect(Rect2(size.x * 0.5 - 65, 220, 130, 110), Color(0, 0, 0, 0.75))
        draw_string(font, Vector2(size.x * 0.5 - 22, 298), light_txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 72, Color("ffdd33"))
    if nemesis_alert_timer > 0.0:
        draw_rect(Rect2(size.x * 0.5 - 170, 56, 340, 38), Color(0.65, 0.05, 0.1, 0.88))
        draw_string(font, Vector2(size.x * 0.5 - 148, 82), "NEMESIS: %s!" % nemesis_name, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
    if eliminator_alert_timer > 0.0:
        draw_rect(Rect2(size.x * 0.5 - 190, 100, 380, 38), Color(0.8, 0.35, 0.05, 0.88))
        draw_string(font, Vector2(size.x * 0.5 - 168, 126), eliminator_alert, HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color.WHITE)
    if game_mode == GameMode.MULTIPLAYER and mp_is_spectating:
        draw_rect(Rect2(size.x * 0.5 - 300, 44, 600, 42), Color(0.08, 0.22, 0.38, 0.9))
        draw_string(font, Vector2(size.x * 0.5 - 280, 71), "SPECTATING ROUND %d  |  JOINING NEXT RACE  |  [Left/Right: Cam]" % netplay.round_number, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color("61f3e4"))

func _draw_menu(size: Vector2, font: Font) -> void:
    if menu_screen == MenuScreen.SINGLEPLAYER:
        draw_texture_rect(WORLDMAP_BACKGROUND, Rect2(Vector2.ZERO, size), false)
        draw_rect(Rect2(100, 110, 820, 470), Color(0, 0, 0, 0.68))
        draw_string(font, Vector2(130, 158), "FESTIVAL CHAMPIONSHIP CIRCUITS", HORIZONTAL_ALIGNMENT_LEFT, -1, 28, Color.WHITE)
        for i in circuits.size():
            var c: Dictionary = circuits[i]
            var y_row := 230 + i * 54
            draw_rect(Rect2(130, y_row - 28, 760, 44), Color("3c6ca8") if i == circuit_index else Color(1, 1, 1, 0.14))
            var medal: String = str(progression.circuit_medals.get(c.name, ""))
            var tag := " [%s]" % medal if not medal.is_empty() else ""
            draw_string(font, Vector2(145, y_row), "%s%s  -  %s" % [c.name, tag, ", ".join(c.tracks)], HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_rect(Rect2(100, 620, 200, 50), Color("444444"))
        draw_string(font, Vector2(165, 652), "BACK", HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)
        draw_rect(Rect2(700, 620, 220, 50), Color("2b7a3d"))
        draw_string(font, Vector2(730, 652), "START CIRCUIT", HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)
        return
    if menu_screen == MenuScreen.GARAGE:
        draw_texture_rect(MENU_BACKGROUND, Rect2(Vector2.ZERO, size), false)
        draw_rect(Rect2(30, 24, 964, 720), Color(0.08, 0.10, 0.14, 0.94))
        draw_string(font, Vector2(60, 68), "GARAGE & FESTIVAL PROGRESSION", HORIZONTAL_ALIGNMENT_LEFT, -1, 26, Color.WHITE)
        draw_string(font, Vector2(60, 102), "LVL %d (%d/1000 XP)   |   %d CR   |   WINS: %d/%d   |   ACCOLADES: %d/%d" % [
            progression.level(), progression.xp_in_level(), progression.credits, progression.wins,
            progression.races_completed, progression.unlocked_accolades.size(), Progression.ACCOLADES.size()],
            HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("ffd24c"))
        draw_string(font, Vector2(60, 136), "BIKES (Click to Buy or Equip):", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("a8d8ff"))
        for i in Progression.BIKES.size():
            var b: Dictionary = Progression.BIKES[i]
            var bx := 60 + i * 230
            var owned: bool = progression.is_bike_owned(b.id)
            var active: bool = progression.selected_bike == b.id
            draw_rect(Rect2(bx, 150, 215, 175), Color("245c38") if active else (Color("25354a") if owned else Color(0.16, 0.16, 0.20)))
            draw_rect(Rect2(bx + 12, 162, 18, 18), b.color)
            draw_string(font, Vector2(bx + 36, 177), "%s [%s %d]" % [b.name, b.class, b.pi], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color.WHITE)
            draw_string(font, Vector2(bx + 12, 205), "Speed: %.0f%%  Accel: %.0f%%" % [b.speed_mult * 100.0, b.accel_mult * 100.0], HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color("d8e8ff"))
            draw_string(font, Vector2(bx + 12, 225), "Air: %.0f%%   Cool: %.0f%%" % [b.air_mult * 100.0, b.cool_mult * 100.0], HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color("d8e8ff"))
            draw_string(font, Vector2(bx + 12, 245), "Skill Bonus: %.0f%%" % (b.skill_mult * 100.0), HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color("ffd24c"))
            var btn_txt := "EQUIPPED" if active else ("EQUIP" if owned else "BUY: %d CR" % b.cost)
            draw_string(font, Vector2(bx + 12, 306), btn_txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color("61f3e4") if active else Color.WHITE)
        draw_string(font, Vector2(60, 374), "UPGRADES (Click to Install):", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("a8d8ff"))
        for i in Progression.UPGRADE_KEYS.size():
            var key: String = Progression.UPGRADE_KEYS[i]
            var ux := 60 + i * 230
            var lvl: int = int(progression.upgrades.get(key, 0))
            var cost := progression.upgrade_cost(key)
            draw_rect(Rect2(ux, 390, 215, 72), Color("25354a"))
            draw_string(font, Vector2(ux + 12, 416), "%s  Lv.%d/3" % [Progression.UPGRADE_LABELS[key], lvl], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
            draw_string(font, Vector2(ux + 12, 446), "MAXED" if cost < 0 else "UPGRADE: %d CR" % cost, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color("61f3e4") if cost < 0 else Color("ffd24c"))
        draw_string(font, Vector2(60, 502), "ACCOLADES:", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("a8d8ff"))
        for i in Progression.ACCOLADES.size():
            var acc: Dictionary = Progression.ACCOLADES[i]
            var unlocked: bool = acc.id in progression.unlocked_accolades
            var col_i := i % 2
            var row_i := i / 2
            var ax := 60 + col_i * 460
            var ay := 528 + row_i * 28
            draw_string(font, Vector2(ax, ay), "[%s] %s - %s" % ["X" if unlocked else " ", acc.name, acc.desc], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color("4cff88") if unlocked else Color(0.65, 0.65, 0.7))
        draw_rect(Rect2(410, 690, 200, 46), Color("3c6ca8"))
        draw_string(font, Vector2(465, 720), "BACK", HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)
        return
    if mp_auto_live and menu_screen == MenuScreen.MULTIPLAYER and not netplay.connected_to_room:
        draw_texture_rect(MENU_BACKGROUND, Rect2(Vector2.ZERO, size), false)
        draw_rect(Rect2(size.x * 0.5 - 280, size.y * 0.5 - 70, 560, 140), Color(0.06, 0.09, 0.14, 0.92))
        draw_string(font, Vector2(size.x * 0.5 - 220, size.y * 0.5 - 12), "JOINING LIVE HYPERBIKE MATCH...", HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color("61f3e4"))
        draw_string(font, Vector2(size.x * 0.5 - 220, size.y * 0.5 + 28), netplay.status_text, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color.WHITE)
        return
    if menu_screen == MenuScreen.MULTIPLAYER:
        draw_texture_rect(MENU_BACKGROUND, Rect2(Vector2.ZERO, size), false)
        draw_rect(Rect2(60, 40, 904, 670), Color(0.08, 0.10, 0.15, 0.94))
        draw_string(font, Vector2(100, 90), "WEBRTC ONLINE MULTIPLAYER (UP TO 100 PLAYERS)", HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color.WHITE)
        var ice_badge := "CLOUDFLARE TURN READY" if netplay.turn_enabled else "STUN MODE"
        draw_string(font, Vector2(720, 90), ice_badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color("4cff88") if netplay.turn_enabled else Color("ffd24c"))
        draw_string(font, Vector2(100, 150), "ROOM CODE:", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("a8d8ff"))
        draw_rect(Rect2(220, 128, 180, 34), Color("2a4a70") if mp_edit_field == 0 else Color(0.18, 0.2, 0.26))
        draw_string(font, Vector2(230, 151), mp_room_input, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
        draw_string(font, Vector2(430, 150), "NAME:", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("a8d8ff"))
        draw_rect(Rect2(560, 128, 260, 34), Color("2a4a70") if mp_edit_field == 1 else Color(0.18, 0.2, 0.26))
        draw_string(font, Vector2(570, 151), mp_name_input, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
        draw_string(font, Vector2(100, 196), "SIGNAL URL:", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("a8d8ff"))
        draw_rect(Rect2(220, 174, 600, 34), Color("2a4a70") if mp_edit_field == 2 else Color(0.18, 0.2, 0.26))
        draw_string(font, Vector2(230, 197), mp_url_input, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color.WHITE)
        draw_rect(Rect2(220, 224, 240, 40), Color("1c8a52"))
        draw_string(font, Vector2(238, 250), "PLAY CONTINUOUS", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
        draw_rect(Rect2(474, 224, 118, 40), Color("2b623d"))
        draw_string(font, Vector2(506, 250), "HOST", HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color.WHITE)
        draw_rect(Rect2(604, 224, 110, 40), Color("3c6ca8"))
        draw_string(font, Vector2(636, 250), "JOIN", HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color.WHITE)
        draw_rect(Rect2(726, 224, 94, 40), Color("7a2b2b"))
        draw_string(font, Vector2(746, 250), "LEAVE", HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color.WHITE)
        draw_string(font, Vector2(100, 300), "STATUS: " + netplay.status_text, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color("ffd24c"))
        draw_rect(Rect2(600, 278, 220, 34), Color("2a4a70") if netplay.is_host else Color(0.16, 0.18, 0.22))
        draw_string(font, Vector2(612, 301), "TRACK: " + TRACKS[track_index].to_upper(), HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color.WHITE)
        draw_string(font, Vector2(100, 340), "CONNECTED RIDERS (%d / %d):" % [netplay.players.size(), configured_rider_count], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("a8d8ff"))
        for i in mini(20, netplay.players.size()):
            var p: Dictionary = netplay.players[i]
            var col_i := i % 2
            var row_i := i / 2
            var px := 100 + col_i * 400
            var py := 370 + row_i * 25
            var tag := "HOST" if int(p.id) == netplay.host_id else ("SPECTATING" if bool(p.get("spectating", false)) else ("RTC OK" if bool(netplay.rtc_ready_peers.get(int(p.id), false)) else "SIGNALING"))
            var col := Color("61f3e4") if tag == "SPECTATING" else (Color("4cff88") if tag != "SIGNALING" else Color.WHITE)
            draw_string(font, Vector2(px, py), "#%d %s  [%s]" % [i + 1, p.name, tag], HORIZONTAL_ALIGNMENT_LEFT, -1, 14, col)
        draw_rect(Rect2(100, 640, 200, 48), Color("444444"))
        draw_string(font, Vector2(165, 670), "BACK", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        if netplay.is_host and netplay.connected_to_room:
            draw_rect(Rect2(700, 640, 220, 48), Color("2b7a3d"))
            draw_string(font, Vector2(745, 670), "START RACE", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        return
    if menu_screen == MenuScreen.RESULTS:
        draw_texture_rect(MENU_BACKGROUND, Rect2(Vector2.ZERO, size), false)
        draw_rect(Rect2(110, 70, 804, 610), Color(0.08, 0.10, 0.14, 0.94))
        var s := last_race_summary
        draw_string(font, Vector2(150, 125), "RACE RESULTS - %s" % TRACKS[track_index].to_upper(), HORIZONTAL_ALIGNMENT_LEFT, -1, 28, Color.WHITE)
        draw_string(font, Vector2(150, 175), "FINISH: #%d / %d    TIME: %02d:%05.2f    BEST LAP: %.2fs" % [
            int(s.get("rank", 1)), int(s.get("total_riders", 1)),
            int(float(s.get("elapsed", 0.0))) / 60, fmod(float(s.get("elapsed", 0.0)), 60.0),
            float(s.get("best_lap", 0.0))], HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color("ffd24c"))
        if not str(s.get("medal", "")).is_empty():
            draw_string(font, Vector2(150, 212), "MEDAL EARNED: %s!" % s.medal, HORIZONTAL_ALIGNMENT_LEFT, -1, 22, Color("4cff88"))
        draw_string(font, Vector2(150, 260), "Skill Chain Banked: %d pts (Peak: %d)" % [int(s.get("skill_score", 0)), int(s.get("highest_chain", 0))], HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color.WHITE)
        draw_string(font, Vector2(150, 294), "Placement Reward: +%d CR   |   Skill Bonus: +%d CR" % [int(s.get("placement_cr", 0)), int(s.get("skill_cr", 0))], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("d8e8ff"))
        draw_string(font, Vector2(150, 326), "Clean Flashback Bonus: +%d CR   |   Nemesis Bonus: +%d CR" % [int(s.get("clean_cr", 0)), int(s.get("nemesis_cr", 0))], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("d8e8ff"))
        draw_string(font, Vector2(150, 370), "TOTAL EARNED: +%d CR   |   +%d XP   (Festival Lv.%d - %d CR)" % [
            int(s.get("earned_cr", 0)), int(s.get("earned_xp", 0)), progression.level(), progression.credits], HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Color("61f3e4"))
        draw_rect(Rect2(150, 392, 720, 16), Color(0.2, 0.22, 0.28))
        draw_rect(Rect2(150, 392, 720.0 * (float(progression.xp_in_level()) / 1000.0), 16), Color("ffd24c"))
        if s.has("circuit_points"):
            draw_string(font, Vector2(150, 444), "Championship Race %d/%d  -  Total Points: %d" % [int(s.circuit_race_num), int(s.circuit_race_total), int(s.circuit_points)], HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        var accs: Array = s.get("accolades", [])
        for i in accs.size():
            draw_string(font, Vector2(150, 484 + i * 26), "ACCOLADE UNLOCKED: %s (+%d CR)" % [accs[i].name, int(accs[i].cr)], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("4cff88"))
        draw_rect(Rect2(140, 610, 175, 48), Color("444444"))
        draw_string(font, Vector2(175, 640), "MAIN MENU", HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color.WHITE)
        draw_rect(Rect2(335, 610, 175, 48), Color("3c6ca8"))
        draw_string(font, Vector2(382, 640), "GARAGE", HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color.WHITE)
        draw_rect(Rect2(530, 610, 175, 48), Color("8a5a18"))
        draw_string(font, Vector2(575, 640), "REMATCH", HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color.WHITE)
        var next_label := "NEXT RACE" if (game_mode == GameMode.SINGLEPLAYER and _has_next_circuit_race()) else "CONTINUE"
        if game_mode == GameMode.MULTIPLAYER and netplay.is_continuous:
            next_label = "NEXT: %.0fs" % maxf(1.0, mp_intermission_timer)
        draw_rect(Rect2(725, 610, 175, 48), Color("2b7a3d"))
        draw_string(font, Vector2(760, 640), next_label, HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color.WHITE)
        return
    draw_texture_rect(MENU_BACKGROUND, Rect2(Vector2.ZERO, size), false)
    draw_rect(Rect2(50, 260, 400, 40), Color(0.08, 0.12, 0.18, 0.85))
    draw_string(font, Vector2(62, 286), "LVL %d  |  %d CR  |  %s [%s %d]" % [
        progression.level(), progression.credits, progression.current_bike().name,
        progression.current_bike().class, progression.performance_index()], HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color("ffd24c"))
    draw_rect(Rect2(50, 310, 400, 24 * TRACKS.size() + 14), Color.WHITE)
    for i in TRACKS.size():
        var row_y := 334 + 24 * i
        if i == track_index:
            draw_rect(Rect2(50, row_y - 18, 400, 23), Color("b8d5fa"))
        draw_string(font, Vector2(56, row_y), TRACKS[i].to_upper(), HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.BLACK)
    for spec in MENU_BUTTON_SPECS:
        var tex: Texture2D = spec.normal
        if Rect2(spec.pos, tex.get_size()).has_point(mouse_pos):
            tex = spec.hover
        draw_texture(tex, spec.pos)
    # Extra Festival mode & Garage buttons.
    for extra in [
        [Rect2(700, 185, 200, 34), "TIME TRIAL", Color("1f4c7a")],
        [Rect2(700, 226, 200, 34), "ELIMINATOR", Color("7a2424")],
        [Rect2(700, 267, 200, 34), "STUNT JAM", Color("7a5a14")],
        [Rect2(700, 308, 200, 34), "MULTIPLAYER", Color("1c6c75")],
        [Rect2(700, 555, 200, 42), "GARAGE & XP", Color("246b45")],
    ]:
        var r: Rect2 = extra[0]
        var col: Color = extra[2]
        if r.has_point(mouse_pos): col = col.lightened(0.2)
        draw_rect(r, col)
        draw_string(font, r.position + Vector2(36, 24), extra[1], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
    if menu_screen == MenuScreen.OPTIONS:
        draw_rect(Rect2(120, 140, 500, 420), Color(0.12, 0.14, 0.18, 0.94))
        draw_string(font, Vector2(150, 185), "OPTIONS", HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color.WHITE)
        draw_string(font, Vector2(150, 244), "Number of Bikes:", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_rect(Rect2(310, 220, 40, 34), Color("3c6ca8"))
        draw_string(font, Vector2(324, 244), "-", HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)
        draw_string(font, Vector2(382, 244), str(configured_rider_count), HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)
        draw_rect(Rect2(440, 220, 40, 34), Color("3c6ca8"))
        draw_string(font, Vector2(453, 244), "+", HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)
        draw_string(font, Vector2(150, 298), "Landscape:", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_rect(Rect2(310, 275, 170, 34), Color("3c6ca8"))
        draw_string(font, Vector2(335, 298), LANDSCAPES[landscape_index], HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_string(font, Vector2(150, 353), "Difficulty:", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_rect(Rect2(310, 330, 170, 34), Color("3c6ca8"))
        draw_string(font, Vector2(355, 353), DIFFICULTIES[difficulty_index].name, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_string(font, Vector2(150, 408), "Sound:", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_rect(Rect2(310, 385, 170, 34), Color("3c6ca8"))
        draw_string(font, Vector2(355, 408), "MUTED" if sound_muted else "ON", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_string(font, Vector2(150, 463), "Touch Controls:", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_rect(Rect2(310, 440, 170, 34), Color("3c6ca8"))
        var touch_lbl: String = ["AUTO", "ON", "OFF"][touch_controls_mode]
        draw_string(font, Vector2(362, 463), touch_lbl, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
        draw_rect(Rect2(350, 495, 140, 42), Color("2b7a3d"))
        draw_string(font, Vector2(388, 523), "DONE", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)

func _draw_landscape_layers(layers: Array[Dictionary], start_w: float, view_w: float, view_top: float) -> void:
    var end_w := start_w + view_w
    var pad_tiles := int(camera_zoom) + 1
    for layer in layers:
        var tex: Texture2D = layer.tex
        var xsize: float = layer.xsize
        if xsize <= 0.0: continue
        var x_shift := fposmod(-camera_bg_x * layer.speedup, xsize) - xsize * pad_tiles
        var sy: float = (float(layer.ymin) - view_top) / camera_zoom
        var sh: float = (float(layer.ymax) - float(layer.ymin)) / camera_zoom
        var sw := xsize / camera_zoom
        while x_shift < end_w:
            var sx := (x_shift - start_w) / camera_zoom
            draw_texture_rect(tex, Rect2(sx, sy, sw, sh), false)
            x_shift += xsize

func _draw_particles() -> void:
    for p in particles:
        var alpha := clampf(1.0 - p.age / p.life, 0.0, 1.0)
        var pos := world_to_screen(p.x, p.y, p.z)
        var sz: float = (p.size * (1.0 + p.age * 1.4 if p.kind == 0 else 1.0)) / camera_zoom
        var tex: Texture2D = ENGINE_SMOKE if p.kind == 0 else DIRT_PARTICLE
        var col := Color(1, 1, 1, alpha * (0.45 if p.kind == 0 else 0.75))
        draw_texture_rect(tex, Rect2(pos - Vector2.ONE * (sz * 0.5), Vector2.ONE * sz), false, col)

func _draw_obstacle_sprite(obstacle: Dictionary, tex_name: String, origin: Vector2) -> void:
    if not obstacle_textures.has(tex_name): return
    var tex: Texture2D = obstacle_textures[tex_name]
    var p := world_to_screen(obstacle.x, ground(obstacle.x), obstacle.lane * 100.0)
    var s := 1.0 / camera_zoom
    draw_set_transform(p, 0.0, Vector2(s, s))
    draw_texture(tex, -origin)
    draw_set_transform(Vector2.ZERO)

func _draw_energizer(obstacle: Dictionary) -> void:
    var p := world_to_screen(obstacle.x, ground(obstacle.x), obstacle.lane * 100.0 + 50.0)
    var r := 14.0 / camera_zoom
    draw_circle(p + Vector2(0, -18.0 / camera_zoom), r, Color("61f3e4"))
    draw_string(GAME_FONT, p + Vector2(-5.0 / camera_zoom, -12.0 / camera_zoom), "+", HORIZONTAL_ALIGNMENT_LEFT, -1, maxi(10, int(18.0 / camera_zoom)), Color.BLACK)

func _draw_rider_names(view_left: float, view_right: float) -> void:
    var font_size := maxi(10, int(14.0 / camera_zoom))
    for rival in rivals:
        if rival.get("eliminated", false) or rival.x < view_left - 200.0 or rival.x > view_right + 200.0: continue
        var rank: int = rider_ranks[rival.id - 1]
        var is_nemesis := int(rival.id) == nemesis_id
        var label := "%d - %s%s" % [rank, rival.name, " [NEMESIS]" if is_nemesis else ""]
        _draw_nameplate(rival.physical, rival.lane_position, label, font_size, Color("ff4455") if is_nemesis else Color.WHITE)
    var player_label := "%d - %d PLAYER" % [int(x), player_rank] if not finished else "%d - PLAYER" % player_rank
    _draw_nameplate(physical_bike, lane_position, player_label, font_size, Color.WHITE)

func _draw_nameplate(rig: ArticulatedBike, depth: float, label: String, font_size: int, color: Color = Color.WHITE) -> void:
    var head_pos := rig.head_body.global_position if is_instance_valid(rig.head_body) else rig.chassis.global_position
    var p := world_to_screen(head_pos.x, head_pos.y - 50.0, depth * 100.0 + 50.0)
    var text_w := GAME_FONT.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
    var pos := Vector2(p.x - text_w * 0.5, p.y)
    draw_string(GAME_FONT, pos + Vector2(1, 1), label, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, Color(0, 0, 0, 0.5))
    draw_string(GAME_FONT, pos + Vector2(-1, -1), label, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, Color(1, 1, 1, 0.5))
    draw_string(GAME_FONT, pos, label, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, color)

func _draw_track_segment(left: Vector2, right: Vector2) -> void:
    var p1 := world_to_screen(left.x, left.y, 0.0)
    var p2 := world_to_screen(right.x, right.y, 0.0)
    var near1 := world_to_screen(left.x, left.y + TRACK_LANE_SPAN, 0.0)
    var near2 := world_to_screen(right.x, right.y + TRACK_LANE_SPAN, 0.0)
    var uv1 := left.x / 500.0
    var uv2 := right.x / 500.0
    var shade := 1.0 - 0.75 * absf(Vector2(p1.y - p2.y, p2.x - p1.x).angle()) / PI
    if track_top_tex != null:
        draw_polygon(PackedVector2Array([p1, p2, near2, near1]), PackedColorArray([Color(shade, shade, shade)]),
            PackedVector2Array([Vector2(uv1, 0), Vector2(uv2, 0), Vector2(uv2, 1), Vector2(uv1, 1)]), track_top_tex)

    # World::draw ends the hill face at a fixed height. A face tapers
    # to a triangle where a slope meets the flat track.
    var foot_y := world_to_screen(left.x, TRACK_BANK_BOTTOM, 0.0).y
    if near1.y >= foot_y and near2.y >= foot_y: return
    var face := PackedVector2Array([near1, near2])
    var uvs := PackedVector2Array([Vector2(uv1, 0), Vector2(uv2, 0)])
    if near2.y < foot_y:
        face.append(Vector2(near2.x, foot_y))
        uvs.append(Vector2(uv2, 1))
    if near1.y < foot_y:
        face.append(Vector2(near1.x, foot_y))
        uvs.append(Vector2(uv1, 1))
    if track_side_tex != null:
        draw_polygon(face, PackedColorArray([Color.WHITE]), uvs, track_side_tex)

func _draw_gauge_level(texture: Texture2D, origin: Vector2, center: Vector2, radius: float, fraction: float, tint: Color) -> void:
    var sweep := 240.0 * clampf(fraction, 0.0, 1.0)
    if sweep < 1.0: return
    var vertices := PackedVector2Array([origin + center])
    var uvs := PackedVector2Array([center / texture.get_size()])
    var samples := ceili(sweep / 3.0)
    for sample in range(samples + 1):
        var angle := deg_to_rad(sweep * float(sample) / samples - 30.0)
        var point := center - Vector2.from_angle(angle) * radius
        vertices.append(origin + point)
        uvs.append(point / texture.get_size())
    draw_polygon(vertices, PackedColorArray([tint]), uvs, texture)

func _draw_rider(rig: ArticulatedBike, depth: float, tint: Color, shadow := false) -> void:
    var art_scale := ArticulatedBike.SCALE / camera_zoom
    var sprite_scale := Vector2(art_scale, -art_scale if shadow else art_scale)
    var wz := depth * 100.0 + 50.0
    var wheel_tint: Color = WHEEL_COLORS[clampi(int(wz / 100.0), 0, 4)]
    for segment in BIKE_SPRITES:
        var name: String = segment[0]
        var texture: Texture2D = segment[1]
        var overlay: Texture2D = segment[2]
        var body: RigidBody2D = rig.driver.get(name)
        match name:
            "Body": body = rig.chassis
            "BackWheel": body = rig.wheels[0]
            "FrontWheel": body = rig.wheels[1]
        var center: Vector2
        var rotation: float
        if body != null:
            center = body.global_position
            rotation = body.global_rotation
        else:
            var part_pose := rig.riding_part_pose(name)
            if part_pose.is_empty(): continue
            var offset: Vector2 = (part_pose[0] - ArticulatedBike.BODY_OFFSET) * ArticulatedBike.SCALE
            center = rig.chassis.to_global(offset)
            rotation = rig.chassis.rotation + float(part_pose[1])
        var base_tint := Color.WHITE
        if shadow:
            # Reflect each segment around the track using its height relative
            # to the rider's reference position, as in TankVehicle::updateSprites.
            var rider_y := rig.chassis.position.y - ArticulatedBike.BODY_OFFSET.y * ArticulatedBike.SCALE
            center.y = ground(center.x) - (center.y - rider_y) - 15.0
            rotation = -rotation
            base_tint = tint
        elif name == "BackWheel" or name == "FrontWheel":
            base_tint = wheel_tint
        draw_set_transform(world_to_screen(center.x, center.y, wz), rotation, sprite_scale)
        draw_texture(texture, -texture.get_size() / 2.0, base_tint)
        if not shadow and overlay != null:
            draw_texture(overlay, -texture.get_size() / 2.0, tint)
    draw_set_transform(Vector2.ZERO)
