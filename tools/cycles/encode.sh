#!/bin/sh
# Run from the project root after rendering both sequences.
set -eu
for slug in conveyor claw; do
  dir="dist/cycles/$slug"
  web="web/$slug-v2"
  frames=72
  if [ "$slug" = claw ]; then frames=96; fi
  test -s "$dir/$(printf '%04d' "$frames").png"
  ffmpeg -v error -y -i "$dir/0001.png" -frames:v 1 -q:v 2 -pix_fmt yuvj444p "$web/still.jpg"
  ffmpeg -v error -y -framerate 24 -start_number 1 -i "$dir/%04d.png" \
    -frames:v "$frames" -an -c:v libvpx-vp9 -row-mt 1 -threads 8 -cpu-used 2 \
    -crf 21 -b:v 0 -pix_fmt yuv420p "$web/draw.webm"
  actual=$(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 "$web/draw.webm")
  test "$actual" = "$frames"
  if [ "$slug" = claw ]; then
    ffmpeg -v error -y -i "$dir/0096.png" -frames:v 1 -q:v 2 -pix_fmt yuvj444p "$web/lifted.jpg"
    ffmpeg -v error -y -framerate 24 -start_number 1 -i "$dir/%04d.png" -vf reverse \
      -frames:v 96 -an -c:v libvpx-vp9 -row-mt 1 -threads 8 -cpu-used 2 \
      -crf 21 -b:v 0 -pix_fmt yuv420p "$web/return.webm"
  fi
done
