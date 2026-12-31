#!/usr/bin/env python3
"""Record a complete comparison race and publish its MP4 and trace.

Godot uses its built-in movie writer. The original uses cua-driver window capture
with recorded frame durations to preserve the playback speed.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
GODOT = '/Applications/Godot.app/Contents/MacOS/Godot'
parser = argparse.ArgumentParser()
parser.add_argument('engine', choices=('original', 'godot'))
parser.add_argument('--timeout', type=int, default=300)
parser.add_argument('--bail-tick', type=int, help='Trigger the original bail input at this simulation tick')
parser.add_argument('--native-physics', action='store_true', help='Use the native Box2D backend in Godot')
args = parser.parse_args()
if args.native_physics and args.engine != 'godot':
    parser.error('--native-physics selects a Godot backend')
out = ROOT / 'Godot' / 'evidence'
out.mkdir(exist_ok=True)
suffix = '-bail-quick-race' if args.bail_tick is not None else '-quick-race'
if args.native_physics:
    suffix = '-native' + suffix
log_path = out / (args.engine + suffix + '-capture.log')
video_path = out / (args.engine + suffix + '.mp4')
env = os.environ.copy()
env['HYPERBIKE_MUTE'] = '1'
if args.bail_tick is not None:
    env['HYPERBIKE_COMPARE_BAIL_TICK'] = str(args.bail_tick)
    env['HYPERBIKE_COMPARE_RIVALS'] = '1'
if args.engine == 'godot':
    # Stage the recording and trace together. A failure leaves the previous
    # successful run available for comparison.
    with tempfile.TemporaryDirectory(prefix='.capture-', dir=out) as folder:
        staging = Path(folder)
        avi = staging / 'race.avi'
        trace = staging / log_path.name
        cmd = [GODOT, '--audio-driver', 'Dummy', '--path', str(ROOT / 'Godot'), '--write-movie', str(avi),
               '--fixed-fps', '60', '--quit-after', '12000', '--',
               '--comparison-drive', '--comparison-movie', '--comparison-riders']
        if args.native_physics:
            cmd.append('--native-physics')
        with trace.open('w') as log:
            subprocess.run(cmd, cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT,
                           check=True, timeout=args.timeout)
        if 'COMPARISON_ENDED ' not in trace.read_text(errors='replace'):
            raise RuntimeError('Godot did not reach the post-race menu')
        candidate = staging / video_path.name
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(avi),
                        '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p',
                        '-c:a', 'aac', '-movflags', '+faststart', str(candidate)], check=True)
        candidate.replace(video_path)
        trace.replace(log_path)
        print('Saved', video_path, flush=True)
    raise SystemExit(0)

env['HYPERBIKE_COMPARISON_DRIVE'] = '1'
cmd = ['./out/HyperBike.app/Contents/MacOS/HyperBike']
cwd = ROOT / 'HyperBike'

with tempfile.TemporaryDirectory(prefix='.capture-', dir=out) as tmp:
    trace = Path(tmp) / log_path.name
    with trace.open('w') as log:
        proc = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT)
    frames = []
    session = 'hyperbike-capture-' + args.engine + '-' + str(proc.pid)
    try:
        deadline = time.monotonic() + 15
        window = None
        while time.monotonic() < deadline and proc.poll() is None:
            result = subprocess.run(['cua-driver', 'list_windows'], capture_output=True, text=True, check=True)
            data = json.loads(result.stdout)
            window = next((w for w in data['windows'] if w['pid'] == proc.pid and w['is_on_screen']), None)
            if window:
                break
            time.sleep(.15)
        if not window:
            raise RuntimeError('Game window did not appear: ' + trace.read_text(errors='replace')[-2000:])
        print('Capturing window', window['window_id'], 'for pid', proc.pid, flush=True)
        started = time.monotonic()
        finished_at = None
        last_frame_digest = None
        last_frame_change = started
        final_race_digest = None
        while time.monotonic() - started < args.timeout and proc.poll() is None:
            before = time.monotonic()
            frame = Path(tmp) / ('%06d.png' % len(frames))
            params = {'session': session, 'pid': proc.pid, 'window_id': window['window_id'],
                      'include_accessibility_tree': False, 'max_image_dimension': 1024,
                      'screenshot_out_file': str(frame)}
            result = subprocess.run(['cua-driver', 'call', 'get_window_state', json.dumps(params)], capture_output=True, text=True)
            if result.returncode != 0 or not frame.exists():
                raise RuntimeError('Window capture failed: ' + result.stdout + result.stderr)
            frames.append((frame, before - started))
            text = trace.read_text(errors='replace')
            done = 'COMPARISON_ENDED ' in text
            digest = hashlib.sha256(frame.read_bytes()).digest()
            if digest != last_frame_digest:
                last_frame_change = before
                last_frame_digest = digest
            if not done:
                final_race_digest = digest
                if before - last_frame_change > 8 and 'COMPARISON ' in text:
                    raise RuntimeError('The captured window froze while the race was running')
            if done and finished_at is None:
                finished_at = time.monotonic()
                print('Finish observed after %.1f seconds' % (finished_at - started), flush=True)
            if finished_at is not None and time.monotonic() - finished_at >= 2:
                break
            if len(frames) % 40 == 0:
                print('%d frames, %.1f seconds' % (len(frames), time.monotonic() - started), flush=True)
            time.sleep(max(0, .15 - (time.monotonic() - before)))
        if finished_at is None:
            raise RuntimeError('Run ended or timed out without a finish: ' + trace.read_text(errors='replace')[-2000:])
        if len(frames) < 2:
            raise RuntimeError('Not enough captured frames')
        if last_frame_digest == final_race_digest:
            raise RuntimeError('No window transition was captured after the race ended')
        concat = Path(tmp) / 'frames.txt'
        with concat.open('w') as f:
            for index, (frame, stamp) in enumerate(frames):
                duration = (frames[index + 1][1] - stamp) if index + 1 < len(frames) else .15
                f.write("file '%s'\nduration %.6f\n" % (frame, duration))
            f.write("file '%s'\n" % frames[-1][0])
        candidate = Path(tmp) / video_path.name
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0',
                        '-i', str(concat), '-fps_mode', 'vfr', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                        '-movflags', '+faststart', str(candidate)], check=True)
        candidate.replace(video_path)
        trace.replace(log_path)
        print('Saved', video_path, flush=True)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
        subprocess.run(['cua-driver', 'call', 'end_session', json.dumps({'session': session})], capture_output=True)
