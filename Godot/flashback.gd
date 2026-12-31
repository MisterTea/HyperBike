class_name FlashbackBuffer
extends RefCounted

const MAX_SNAPSHOTS := 50
const RECORD_INTERVAL := 6

var snapshots: Array[Dictionary] = []
var remaining: int = 3
var used_count: int = 0
var cooldown_ticks: int = 0

func reset(max_flashbacks: int = 3) -> void:
    snapshots.clear()
    remaining = maxi(0, max_flashbacks)
    used_count = 0
    cooldown_ticks = 0

func record(tick: int, state: Dictionary) -> void:
    if cooldown_ticks > 0:
        cooldown_ticks -= 1
    if tick % RECORD_INTERVAL != 0:
        return
    snapshots.append(state.duplicate())
    if snapshots.size() > MAX_SNAPSHOTS:
        snapshots.pop_front()

func can_rewind() -> bool:
    return remaining > 0 and cooldown_ticks == 0 and snapshots.size() >= 3

func pop_rewind(steps_back: int = 18) -> Dictionary:
    if not can_rewind():
        return {}
    remaining -= 1
    used_count += 1
    cooldown_ticks = 45
    var target_idx := maxi(0, snapshots.size() - 1 - steps_back)
    var chosen: Dictionary = snapshots[target_idx].duplicate()
    snapshots.resize(target_idx + 1)
    return chosen
