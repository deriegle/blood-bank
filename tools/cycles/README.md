# Blender Cycles website previews

## V3 photo studies

Open [Conveyor V3](v3/conveyor.blend) or [Claw V3](v3/claw.blend) in Blender 4.5. In the 3D viewport choose View → Cameras → Active Camera. Select the camera, open Camera Data Properties → Background Images and toggle the photo to compare silhouettes. These viewport guides use 50% opacity and never enter the renders. The local links point to `dist/photo-guides/conveyor.png` and `dist/photo-guides/claw.png`. Both photos stay outside Git and the public site. You can render without the guides.

The camera settings are estimates from the supplied images. The conveyor uses the diagonal through the foreground cap centers and the relative heights of the vials. The claw uses the inner photo area of the supplied figure, excluding its caption. Frame 1 shows the reference composition. Check the claw at frames 25, 55, 62 and 96 to inspect the return, traverse, pickup and lift.

To generate new stills before animating, use the Python environment described below. The proof mode omits motion and saves only the initial frame. Keep it separate from the final render directory.

```sh
dist/blender-env/bin/python tools/cycles/photo.py conveyor --metal --proof --out dist/proofs
dist/blender-env/bin/python tools/cycles/photo.py claw --metal --proof --out dist/proofs
```

To rebuild both V3 animations, run

```sh
dist/blender-env/bin/python tools/cycles/photo.py conveyor --metal --samples 48
dist/blender-env/bin/python tools/cycles/photo.py claw --metal --samples 40
sh tools/cycles/encode.sh v3
```

The generated scenes and PNGs go under `dist/cycles-v3/<model>/`. To preserve hand edits, render PNGs directly from your edited file into that folder and run only the encoder. Use 24 fps, 960 × 640 for Conveyor (72 frames) and 960 × 848 for Claw (96 frames). Use Blender's Save As with relative path remapping when moving the editable scene to keep the guide link valid.

## V2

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
