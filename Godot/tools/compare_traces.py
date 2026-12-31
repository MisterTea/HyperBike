#!/usr/bin/env python3
"""Compare complete race traces or a pair of explicit trace files."""
import argparse
import math
from bisect import bisect_left
from collections import defaultdict
from pathlib import Path
from statistics import mean

EVIDENCE = Path(__file__).resolve().parents[1] / "evidence"


def read_trace(path, require_complete=True):
    race, suspension, limbs, chassis = {}, {}, {}, {}
    rider_progress = defaultdict(dict)
    finish = ending = None
    for line in path.read_text(errors="replace").splitlines():
        fields = line.split()
        if not fields:
            continue
        tag, *values = fields
        if tag == "COMPARISON" and len(values) == 7:
            tick, x, y, lane, lap, boost, finish_tick = map(int, values)
            race[tick] = (x, y, lane, lap, boost)
            if finish_tick:
                finish = finish_tick
        elif tag == "COMPARISON_FINISHED":
            finish = int(values[0])
        elif tag == "COMPARISON_ENDED":
            ending = int(values[0])
        elif tag == "COMPARISON_SUSPENSION":
            tick, rear, front, mode, rear_contact, front_contact = values
            suspension[int(tick)] = (float(rear), float(front), int(mode), int(rear_contact), int(front_contact))
        elif tag == "COMPARISON_PART":
            tick, part, x, y, angle = values
            limbs[int(tick), int(part)] = (float(x), float(y), float(angle))
        elif tag == "COMPARISON_RIDER":
            tick, rider, x, y, _, lap, _, _, angle = values
            rider_progress[int(tick)][int(rider)] = (int(lap), int(x))
            if rider == "10":
                chassis[int(tick)] = (float(x), float(y) - 45, float(angle))
    if not race or (require_complete and (finish is None or ending is None)):
        raise SystemExit(f"Incomplete race trace: {path}")
    ranks = {tick: 1 + sum(progress > riders[10] for progress in riders.values())
             for tick, riders in rider_progress.items() if len(riders) == 20 and 10 in riders}
    return race, suspension, limbs, chassis, finish, ending, ranks


def local_limb(limb, chassis):
    dx, dy = limb[0] - chassis[0], limb[1] - chassis[1]
    angle = chassis[2]
    return dx * math.cos(angle) + dy * math.sin(angle), dy * math.cos(angle) - dx * math.sin(angle)


def post_finish_differences(old, new, old_finish, new_finish, old_end, new_end, track_length):
    # Compare elapsed time from the finish line. The two loggers can sample
    # different ticks during that interval, so interpolate between readings.
    new_readings = [(tick - new_finish, lap * track_length + x, depth)
                    for tick, (x, _, depth, lap, _) in sorted(new.items())
                    if new_finish <= tick < new_end]
    new_ticks = [reading[0] for reading in new_readings]
    differences = []
    for tick, (x, _, depth, lap, _) in sorted(old.items()):
        if not old_finish <= tick < old_end:
            continue
        elapsed = tick - old_finish
        i = bisect_left(new_ticks, elapsed)
        if i < len(new_ticks) and new_ticks[i] == elapsed:
            _, new_x, new_depth = new_readings[i]
        elif 0 < i < len(new_ticks):
            before, after = new_readings[i - 1], new_readings[i]
            fraction = (elapsed - before[0]) / (after[0] - before[0])
            new_x = before[1] + fraction * (after[1] - before[1])
            new_depth = before[2] + fraction * (after[2] - before[2])
        else:
            continue
        differences.append((abs(new_x - (lap * track_length + x)), abs(new_depth - depth)))
    return differences


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", nargs="?", type=Path, default=EVIDENCE / "original-quick-race-capture.log")
    parser.add_argument("godot", nargs="?", type=Path, default=EVIDENCE / "godot-quick-race-telemetry.txt")
    parser.add_argument("--track-length", type=int, default=17350)
    parser.add_argument("--through-tick", type=int, help="Limit paired samples to this tick")
    args = parser.parse_args()
    old, old_susp, old_limbs, old_body, old_finish, old_end, old_ranks = read_trace(args.original, require_complete=args.through_tick is None)
    new, new_susp, new_limbs, new_body, new_finish, new_end, new_ranks = read_trace(args.godot, require_complete=args.through_tick is None)
    limits = [value for value in (old_finish, new_finish, args.through_tick) if value is not None]
    end_tick = min(limits)
    common = sorted(t for t in old.keys() & new.keys() if t <= end_tick)
    if not common:
        raise SystemExit("The traces have no shared sample ticks")
    if args.through_tick is not None and min(max(old), max(new)) < args.through_tick:
        raise SystemExit("Both traces must reach the requested comparison tick")

    def progress_delta(tick):
        a, b = old[tick], new[tick]
        return (b[3] - a[3]) * args.track_length + b[0] - a[0]

    print("tick   original x/lap   Godot x/lap   difference")
    for tick in common[::1 if args.through_tick is not None else 5]:
        a, b = old[tick], new[tick]
        print(f"{tick:4d}   {a[0]:6d}/{a[3]}      {b[0]:6d}/{b[3]}      {progress_delta(tick):+6d}")
    peak = max(common, key=lambda tick: abs(progress_delta(tick)))
    print(f"Largest sampled progress difference: {progress_delta(peak):+d} at tick {peak}")
    boost_error = mean(abs(old[t][4] - new[t][4]) for t in common)
    print(f"Mean absolute boost meter difference: {boost_error:.1f} / 10000 units")
    if old_finish is not None and new_finish is not None:
        print(f"Finish: original {old_finish}, Godot {new_finish}, delta {new_finish - old_finish:+d} ticks")
        if old_end is not None and new_end is not None:
            print(f"Ticks from finish to menu: original {old_end - old_finish}, Godot {new_end - new_finish}")

    if args.through_tick is None and old_end is not None and new_end is not None:
        runout_pairs = post_finish_differences(old, new, old_finish, new_finish, old_end, new_end, args.track_length)
        if runout_pairs:
            distances, depths = zip(*runout_pairs)
            print(f"Post-finish samples (interpolated): {len(runout_pairs)}, "
                  f"maximum progress difference {max(distances):.1f}, maximum depth difference {max(depths):.1f}")

    rank_ticks = [t for t in old_ranks.keys() & new_ranks.keys() if t <= end_tick]
    if rank_ticks:
        differences = sum(old_ranks[t] != new_ranks[t] for t in rank_ticks)
        print(f"Player rank differs in {differences}/{len(rank_ticks)} samples")

    paired = [t for t in old_susp.keys() & new_susp.keys() if t <= end_tick]
    if paired:
        print(f"Mean absolute rear/front suspension travel difference over {len(paired)} samples: "
              f"{mean(abs(old_susp[t][0] - new_susp[t][0]) for t in paired):.2f} / "
              f"{mean(abs(old_susp[t][1] - new_susp[t][1]) for t in paired):.2f}")
        wheel_contact_differences = sum(old_susp[t][3:] != new_susp[t][3:] for t in paired)
        ragdoll_differences = sum(old_susp[t][2] != new_susp[t][2] for t in paired)
        print(f"Wheel contact differs in {wheel_contact_differences}/{len(paired)} samples")
        print(f"Ragdoll state differs in {ragdoll_differences}/{len(paired)} samples")
    limbs = [(t, p) for t, p in old_limbs.keys() & new_limbs.keys() if t <= end_tick and t in old_body and t in new_body]
    if limbs:
        distances = [math.dist(local_limb(old_limbs[t, p], old_body[t]),
                               local_limb(new_limbs[t, p], new_body[t])) for t, p in limbs]
        print(f"Mean chassis-relative limb position difference over {len(limbs)} samples: {mean(distances):.2f}")


if __name__ == "__main__":
    main()
