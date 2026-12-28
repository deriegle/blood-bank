# Blender Cycles website previews

Start with the [conveyor](conveyor.blend) or the [claw](claw.blend) in Blender 4.5. The scenes are self-contained. In the 3D viewport, choose View → Cameras → Active Camera. Drag the timeline to inspect the movement. Render → Render Image (F12) renders a single frame. For the claw, try frames 1 (presentation), 59 (grip) and 81 (raised). For the conveyor, compare frames 1 and 36.

The website serves a JPEG still and loads a silent VP9 WebM on demand. The conveyor takes 3 seconds and the claw takes 4 seconds. The claw alternates playback directions after each full cycle so the empty slot stays consistent. Every draw uses the same package search as Spin V3. The clip is illustrative and the chosen package appears in the link below it.

## Rebuild

The website already includes the renders. These offline tools require Python 3.11 with Blender's bpy module and FFmpeg with libvpx-vp9 and ffprobe. From the repository root, on a Mac with Metal, run

```sh
uv venv --python 3.11 dist/blender-env
uv pip install --python dist/blender-env/bin/python bpy==4.5.18 'numpy<2'
dist/blender-env/bin/python tools/cycles/render.py conveyor --metal --samples 40
dist/blender-env/bin/python tools/cycles/render.py claw --metal --samples 40
sh tools/cycles/encode.sh
```

Omit `--metal` for CPU rendering. For quick tests add `--frames 1 36 --samples 8 --width 800 --out dist/proofs`. Separate proof and final output directories avoid mixing resolutions.

The script generates new scenes in `dist/cycles/<model>/` from procedural geometry, independent of the checked-in Blender files. To keep manual edits, render the edited scene directly in Blender to that folder as four-digit PNGs starting at 0001. Keep 960 × 648 at 24 fps, frames 1–72 for Conveyor and 1–96 for Claw. Run the encoding step and restart the Blood server to reload the media. The editable files and intermediate frames remain outside the public asset directory.
