class_name Progression
extends RefCounted

const SAVE_PATH := "user://hyperbike_profile.json"

const BIKES := [
    {
        "id": "trail_250",
        "name": "Trail 250",
        "class": "C",
        "pi": 420,
        "cost": 0,
        "speed_mult": 1.00,
        "accel_mult": 1.00,
        "air_mult": 1.00,
        "cool_mult": 1.10,
        "skill_mult": 1.00,
        "color": Color(0.95, 0.25, 0.25),
        "desc": "Balanced starter motocross bike with forgiving cooling.",
    },
    {
        "id": "baja_450",
        "name": "Baja 450",
        "class": "B",
        "pi": 580,
        "cost": 1200,
        "speed_mult": 1.08,
        "accel_mult": 1.10,
        "air_mult": 1.00,
        "cool_mult": 1.00,
        "skill_mult": 1.10,
        "color": Color(0.15, 0.72, 0.95),
        "desc": "Desert torque monster built for rough jumps and mud.",
    },
    {
        "id": "stunt_mxr",
        "name": "Stunt MX-R",
        "class": "A",
        "pi": 710,
        "cost": 2600,
        "speed_mult": 1.12,
        "accel_mult": 1.14,
        "air_mult": 1.25,
        "cool_mult": 1.15,
        "skill_mult": 1.30,
        "color": Color(0.98, 0.78, 0.12),
        "desc": "Agile freestyle chassis with rapid air jets and +30% skill points.",
    },
    {
        "id": "hyper_apex",
        "name": "HyperApex 900",
        "class": "S1",
        "pi": 880,
        "cost": 4800,
        "speed_mult": 1.20,
        "accel_mult": 1.22,
        "air_mult": 1.15,
        "cool_mult": 0.92,
        "skill_mult": 1.25,
        "color": Color(0.85, 0.20, 0.95),
        "desc": "Festival flagship rocket. Blistering pace, watch the heat!",
    },
]

const UPGRADE_KEYS := ["engine", "turbo", "cooling", "handling"]
const UPGRADE_LABELS := {
    "engine": "Engine",
    "turbo": "Turbo Boost",
    "cooling": "Radiator",
    "handling": "Air Jets",
}
const UPGRADE_COSTS := [400, 900, 1600]

const ACCOLADES := [
    {"id": "first_podium", "name": "First Podium", "desc": "Finish in the top 3 of a race", "xp": 300, "cr": 500},
    {"id": "first_win", "name": "Checkered Flag", "desc": "Win 1st place in a race", "xp": 500, "cr": 800},
    {"id": "clean_racer", "name": "Clean Sweep", "desc": "Finish a race with 0 Flashbacks used", "xp": 350, "cr": 450},
    {"id": "skill_master", "name": "Flow State", "desc": "Bank a single Skill Chain of 2,000+ pts", "xp": 400, "cr": 600},
    {"id": "nemesis_beat", "name": "Rivalry Settled", "desc": "Finish ahead of your Nemesis", "xp": 350, "cr": 550},
    {"id": "stunt_ace", "name": "Stunt Ace", "desc": "Score Gold in Stunt Jam", "xp": 450, "cr": 700},
    {"id": "time_gold", "name": "Clock Breaker", "desc": "Earn a Gold medal in Time Trial", "xp": 450, "cr": 700},
    {"id": "eliminator_win", "name": "Last Rider Standing", "desc": "Win an Eliminator event", "xp": 600, "cr": 900},
    {"id": "circuit_champ", "name": "Circuit Champion", "desc": "Win a 3-race Championship Circuit", "xp": 750, "cr": 1200},
    {"id": "hall_of_fame", "name": "Festival Legend", "desc": "Reach Festival Level 5", "xp": 1000, "cr": 1500},
]

var xp: int = 0
var credits: int = 600
var selected_bike: String = "trail_250"
var owned_bikes: Array[String] = ["trail_250"]
var upgrades: Dictionary = {"engine": 0, "turbo": 0, "cooling": 0, "handling": 0}
var unlocked_accolades: Array[String] = []
var best_times: Dictionary = {}
var circuit_medals: Dictionary = {}
var races_completed: int = 0
var wins: int = 0
var persistence_enabled: bool = true

func level() -> int:
    return 1 + xp / 1000

func xp_in_level() -> int:
    return xp % 1000

func current_bike() -> Dictionary:
    for bike in BIKES:
        if bike.id == selected_bike:
            return bike
    return BIKES[0]

func performance_index() -> int:
    var base_pi: int = int(current_bike().pi)
    var upg_sum := int(upgrades.get("engine", 0)) + int(upgrades.get("turbo", 0)) + int(upgrades.get("cooling", 0)) + int(upgrades.get("handling", 0))
    return base_pi + upg_sum * 15

func bike_modifiers() -> Dictionary:
    var b := current_bike()
    return {
        "speed_mult": float(b.speed_mult) + int(upgrades.get("engine", 0)) * 0.04,
        "accel_mult": float(b.accel_mult) + int(upgrades.get("engine", 0)) * 0.04,
        "turbo_mult": 1.0 + int(upgrades.get("turbo", 0)) * 0.08,
        "cool_mult": float(b.cool_mult) + int(upgrades.get("cooling", 0)) * 0.12,
        "air_mult": float(b.air_mult) + int(upgrades.get("handling", 0)) * 0.08,
        "skill_mult": float(b.skill_mult),
    }

func is_bike_owned(bike_id: String) -> bool:
    return bike_id in owned_bikes

func buy_or_select_bike(bike_id: String) -> bool:
    for bike in BIKES:
        if bike.id == bike_id:
            if is_bike_owned(bike_id):
                selected_bike = bike_id
                save()
                return true
            var cost: int = int(bike.cost)
            if credits >= cost:
                credits -= cost
                owned_bikes.append(bike_id)
                selected_bike = bike_id
                save()
                return true
            return false
    return false

func upgrade_cost(key: String) -> int:
    var lvl: int = int(upgrades.get(key, 0))
    if lvl >= UPGRADE_COSTS.size():
        return -1
    return UPGRADE_COSTS[lvl]

func buy_upgrade(key: String) -> bool:
    var cost := upgrade_cost(key)
    if cost < 0 or credits < cost:
        return false
    credits -= cost
    upgrades[key] = int(upgrades.get(key, 0)) + 1
    save()
    return true

func unlock_accolade(accolade_id: String) -> Dictionary:
    if accolade_id in unlocked_accolades:
        return {}
    for acc in ACCOLADES:
        if acc.id == accolade_id:
            unlocked_accolades.append(accolade_id)
            xp += int(acc.xp)
            credits += int(acc.cr)
            save()
            return acc
    return {}

func record_race_result(rank: int, total_riders: int, skill_points: int, flashbacks_used: int, flashbacks_allowed: int, beat_nemesis: bool, track_name: String, finish_seconds: float) -> Dictionary:
    races_completed += 1
    if rank == 1:
        wins += 1
    var placement_cr := maxi(150, (total_riders - rank + 1) * 35)
    if rank == 1:
        placement_cr += 500
    elif rank == 2:
        placement_cr += 300
    elif rank == 3:
        placement_cr += 150
    var skill_cr := int(skill_points / 15)
    var clean_cr := (flashbacks_allowed - flashbacks_used) * 150 if flashbacks_used == 0 and flashbacks_allowed > 0 else 0
    var nemesis_cr := 300 if beat_nemesis else 0
    var earned_cr := placement_cr + skill_cr + clean_cr + nemesis_cr
    var earned_xp := 200 + maxi(0, (total_riders - rank + 1) * 20) + int(skill_points / 10)
    credits += earned_cr
    xp += earned_xp
    var new_best := false
    if finish_seconds > 0.0 and (not best_times.has(track_name) or finish_seconds < float(best_times[track_name])):
        best_times[track_name] = finish_seconds
        new_best = true
    var newly_unlocked: Array[Dictionary] = []
    if rank <= 3:
        var a := unlock_accolade("first_podium")
        if not a.is_empty(): newly_unlocked.append(a)
    if rank == 1:
        var a := unlock_accolade("first_win")
        if not a.is_empty(): newly_unlocked.append(a)
    if flashbacks_used == 0 and flashbacks_allowed > 0:
        var a := unlock_accolade("clean_racer")
        if not a.is_empty(): newly_unlocked.append(a)
    if beat_nemesis:
        var a := unlock_accolade("nemesis_beat")
        if not a.is_empty(): newly_unlocked.append(a)
    if level() >= 5:
        var a := unlock_accolade("hall_of_fame")
        if not a.is_empty(): newly_unlocked.append(a)
    save()
    return {
        "placement_cr": placement_cr,
        "skill_cr": skill_cr,
        "clean_cr": clean_cr,
        "nemesis_cr": nemesis_cr,
        "earned_cr": earned_cr,
        "earned_xp": earned_xp,
        "new_best": new_best,
        "accolades": newly_unlocked,
    }

func save() -> void:
    if not persistence_enabled:
        return
    var data := {
        "xp": xp,
        "credits": credits,
        "selected_bike": selected_bike,
        "owned_bikes": owned_bikes,
        "upgrades": upgrades,
        "unlocked_accolades": unlocked_accolades,
        "best_times": best_times,
        "circuit_medals": circuit_medals,
        "races_completed": races_completed,
        "wins": wins,
    }
    var file := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
    if file != null:
        file.store_string(JSON.stringify(data))

func load_profile() -> void:
    if not persistence_enabled or not FileAccess.file_exists(SAVE_PATH):
        return
    var file := FileAccess.open(SAVE_PATH, FileAccess.READ)
    if file == null:
        return
    var parsed = JSON.parse_string(file.get_as_text())
    if parsed is not Dictionary:
        return
    xp = int(parsed.get("xp", xp))
    credits = int(parsed.get("credits", credits))
    selected_bike = str(parsed.get("selected_bike", selected_bike))
    owned_bikes.clear()
    for b in parsed.get("owned_bikes", ["trail_250"]):
        owned_bikes.append(str(b))
    if owned_bikes.is_empty():
        owned_bikes.append("trail_250")
    var saved_upg = parsed.get("upgrades", {})
    if saved_upg is Dictionary:
        for k in UPGRADE_KEYS:
            upgrades[k] = clampi(int(saved_upg.get(k, 0)), 0, UPGRADE_COSTS.size())
    unlocked_accolades.clear()
    for a in parsed.get("unlocked_accolades", []):
        unlocked_accolades.append(str(a))
    var saved_times = parsed.get("best_times", {})
    if saved_times is Dictionary:
        best_times = saved_times.duplicate()
    var saved_medals = parsed.get("circuit_medals", {})
    if saved_medals is Dictionary:
        circuit_medals = saved_medals.duplicate()
    races_completed = int(parsed.get("races_completed", 0))
    wins = int(parsed.get("wins", 0))
