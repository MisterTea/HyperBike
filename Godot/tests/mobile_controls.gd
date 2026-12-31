extends SceneTree

func _initialize():
    call_deferred("run_checks")

func _touch(finger: int, pos: Vector2, pressed: bool) -> InputEventScreenTouch:
    var ev := InputEventScreenTouch.new()
    ev.index = finger
    ev.position = pos
    ev.pressed = pressed
    return ev

func _drag(finger: int, pos: Vector2) -> InputEventScreenDrag:
    var ev := InputEventScreenDrag.new()
    ev.index = finger
    ev.position = pos
    return ev

func run_checks():
    var game = load("res://main.tscn").instantiate()
    root.add_child(game)
    await process_frame

    # Start a live race with touch controls in AUTO mode.
    game.enhanced_mechanics = true
    game.game_mode = game.GameMode.QUICK_RACE
    game.restart()
    game.countdown_timer = 0.0
    assert(not game.show_touch_controls(), "Desktop headless should hide touch controls in AUTO before touch")

    # First screen touch auto-enables touch controls and presses GAS (finger 0).
    var gas_center: Vector2 = game._touch_button_by_id("gas").rect.get_center()
    var up_center: Vector2 = game._touch_button_by_id("up").rect.get_center()
    var left_center: Vector2 = game._touch_button_by_id("left").rect.get_center()
    var bail_center: Vector2 = game._touch_button_by_id("bail").rect.get_center()
    var menu_center: Vector2 = game._touch_button_by_id("menu").rect.get_center()

    game._unhandled_input(_touch(0, gas_center, true))
    assert(game.touch_detected and game.show_touch_controls(), "First touch must auto-enable touch controls")

    # Multi-touch: hold UP with finger 1 while still holding GAS with finger 0.
    game._unhandled_input(_touch(1, up_center, true))
    for i in 8:
        await physics_frame
    assert(game.physical_bike.throttle == 1, "Finger 0 on GAS must engage throttle")
    assert(game.held_race_keys.get(KEY_UP, false), "Finger 1 on UP must hold lane-up simultaneously")

    # Drag finger 1 from UP to LEFT -> releases UP and holds LEFT while GAS stays held!
    game._unhandled_input(_drag(1, left_center))
    for i in 8:
        await physics_frame
    assert(not game.held_race_keys.get(KEY_UP, false), "Dragging off UP must release UP")
    assert(game.physical_bike.jets == -1 and game.physical_bike.throttle == 1, "Dragging to LEFT must apply CCW jets while GAS stays held")

    # Release both fingers.
    game._unhandled_input(_touch(0, gas_center, false))
    game._unhandled_input(_touch(1, left_center, false))
    for i in 8:
        await physics_frame
    assert(game.physical_bike.throttle == 0 and game.physical_bike.jets == 0, "Releasing fingers must stop throttle and jets")

    # One-shot touch tap on BAIL triggers ragdoll.
    game._unhandled_input(_touch(0, bail_center, true))
    game._unhandled_input(_touch(0, bail_center, false))
    for i in 8:
        await physics_frame
    assert(game.physical_bike.ragdoll, "Tapping BAIL button must trigger ragdoll")

    # Touch Controls OFF hides controls; ON forces them visible.
    game.touch_controls_mode = 2
    assert(not game.show_touch_controls(), "OFF mode must hide touch controls")
    game.touch_controls_mode = 1
    assert(game.show_touch_controls(), "ON mode must show touch controls")

    # Tapping MENU returns to Main Menu.
    game._unhandled_input(_touch(0, menu_center, true))
    assert(game.race_ended and game.menu_screen == game.MenuScreen.MAIN, "Tapping MENU must return to Main Menu")

    print("PASS mobile on-screen controls: auto-detect, multi-touch hold/drag, one-shot taps, and menu return")
    game.free()
    await process_frame
    quit()
