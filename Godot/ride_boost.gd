extends RefCounted

const FULL_METER = 10000
const MAX_METER = 15000

var meter := 0
var active := false
var air_ms := -1
var rotation_in_air := 0.0
var previous_angle := 0.0
var previous_tick_airborne := false
var landing_offset := 0.0

func add(amount: int) -> void:
    meter = clampi(meter + amount, 0, MAX_METER)

func activate() -> void:
    if meter >= FULL_METER:
        active = true

func reset_jump() -> void:
    air_ms = -1
    rotation_in_air = 0.0
    previous_tick_airborne = false
    landing_offset = 0.0

func update_jump(tick_ms: int, rear_contact: bool, front_contact: bool, angle: float, slope: float) -> String:
    if not rear_contact and not front_contact:
        # The original advances the meter in integer quarter-ticks.
        @warning_ignore("integer_division")
        add(tick_ms / 4)
        if air_ms >= 0:
            if air_ms > 0:
                rotation_in_air += wrapf(angle - previous_angle, -PI, PI)
            air_ms += tick_ms
            previous_tick_airborne = true
        previous_angle = angle
        return ""

    if previous_tick_airborne and air_ms >= 1000:
        landing_offset = maxf(landing_offset, absf(wrapf(angle, -PI, PI) - slope))
    previous_tick_airborne = false
    if not rear_contact or not front_contact:
        previous_angle = angle
        return ""

    var result := ""
    if air_ms >= 0:
        rotation_in_air += wrapf(angle - previous_angle, -PI, PI)
        if absf(rotation_in_air) >= 1.5 * PI:
            add(300)
        if air_ms >= 2500 and landing_offset < PI / 4.0:
            add(600)
            result = "Awesome jump!"
        elif air_ms >= 1500 and landing_offset < PI / 4.0:
            add(300)
            result = "Good jump!"
        elif air_ms >= 1000 and landing_offset > PI / 4.0:
            result = "Bad jump"
    air_ms = 0
    rotation_in_air = 0.0
    landing_offset = 0.0
    previous_angle = angle
    return result

func consume(tick_ms: int) -> void:
    if active:
        meter = maxi(0, meter - tick_ms)
        active = meter > 0
