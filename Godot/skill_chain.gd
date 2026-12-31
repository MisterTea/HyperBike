class_name SkillChain
extends RefCounted

const CHAIN_TIMEOUT := 3.5
const MAX_MULTIPLIER := 5.0

var pending_score: int = 0
var multiplier: float = 1.0
var total_banked: int = 0
var highest_chain: int = 0
var timer: float = 0.0
var last_skill_label: String = ""
var label_timer: float = 0.0
var chain_broken_timer: float = 0.0
var wheelie_time: float = 0.0
var air_skill_cooldown: float = 0.0
var near_miss_cooldown: float = 0.0
var boost_skill_cooldown: float = 0.0
var bonus_multiplier: float = 1.0

func reset_session() -> void:
    pending_score = 0
    multiplier = 1.0
    total_banked = 0
    highest_chain = 0
    timer = 0.0
    last_skill_label = ""
    label_timer = 0.0
    chain_broken_timer = 0.0
    wheelie_time = 0.0
    air_skill_cooldown = 0.0
    near_miss_cooldown = 0.0
    boost_skill_cooldown = 0.0

func add_skill(label: String, points: int, mult_step: float = 0.25) -> void:
    if points <= 0:
        return
    pending_score += int(round(points * bonus_multiplier))
    multiplier = minf(MAX_MULTIPLIER, multiplier + mult_step)
    timer = CHAIN_TIMEOUT
    last_skill_label = "%s +%d" % [label, int(round(points * bonus_multiplier))]
    label_timer = 1.6
    chain_broken_timer = 0.0

func bank() -> int:
    if pending_score <= 0:
        multiplier = 1.0
        timer = 0.0
        return 0
    var awarded := int(round(pending_score * multiplier))
    total_banked += awarded
    highest_chain = maxi(highest_chain, awarded)
    last_skill_label = "BANKED +%d!" % awarded
    label_timer = 1.8
    pending_score = 0
    multiplier = 1.0
    timer = 0.0
    return awarded

func break_chain() -> void:
    if pending_score > 0:
        last_skill_label = "SKILL CHAIN LOST!"
        chain_broken_timer = 1.8
        label_timer = 1.8
    pending_score = 0
    multiplier = 1.0
    timer = 0.0
    wheelie_time = 0.0

func update(delta: float, rear_contact: bool, front_contact: bool, body_angle: float, speed: float, boosting: bool, ragdoll: bool) -> int:
    label_timer = maxf(0.0, label_timer - delta)
    chain_broken_timer = maxf(0.0, chain_broken_timer - delta)
    air_skill_cooldown = maxf(0.0, air_skill_cooldown - delta)
    near_miss_cooldown = maxf(0.0, near_miss_cooldown - delta)
    boost_skill_cooldown = maxf(0.0, boost_skill_cooldown - delta)
    if ragdoll:
        break_chain()
        return 0
    # Wheelie skill: rear wheel grounded, front wheel lifted, moving forward.
    if rear_contact and not front_contact and speed > 220.0 and wrapf(body_angle, -PI, PI) < -0.22:
        wheelie_time += delta
        if wheelie_time >= 0.65:
            wheelie_time = 0.0
            add_skill("WHEELIE", 250, 0.25)
    else:
        wheelie_time = maxf(0.0, wheelie_time - delta * 2.0)
    # Continuous airtime skill ticks.
    if not rear_contact and not front_contact and speed > 150.0 and air_skill_cooldown <= 0.0:
        air_skill_cooldown = 0.75
        add_skill("BIG AIR", 200, 0.2)
    # Turbo surge skill.
    if boosting and speed > 650.0 and boost_skill_cooldown <= 0.0:
        boost_skill_cooldown = 1.1
        add_skill("TURBO SURGE", 300, 0.25)
    if pending_score > 0:
        timer -= delta
        if timer <= 0.0:
            return bank()
    return 0

func trigger_near_miss() -> bool:
    if near_miss_cooldown > 0.0:
        return false
    near_miss_cooldown = 1.2
    add_skill("NEAR MISS", 350, 0.35)
    return true
