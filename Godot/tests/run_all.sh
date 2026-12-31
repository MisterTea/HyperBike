#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
GODOT="${GODOT_BIN:-/Applications/Godot.app/Contents/MacOS/Godot}"
TESTS=(
    smoke
    ride_boost
    articulated_bike
    obstacle_physics
    rider_collision
    hazards_and_camera
    game_modes
    expanded_gameplay
    mobile_controls
    netplay
    native_physics
    quick_race
)

export HYPERBIKE_MUTE=1
for test_name in "${TESTS[@]}"; do
    echo "=== Running res://tests/${test_name}.gd ==="
    "$GODOT" --headless --audio-driver Dummy --path "$ROOT" --fixed-fps 60 --script "res://tests/${test_name}.gd"
done
echo "ALL ${#TESTS[@]} GODOT TESTS PASSED"
