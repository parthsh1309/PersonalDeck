#!/bin/bash
# First tap starts recording, second tap stops it
if pgrep -f "ffmpeg.*x11grab" >/dev/null; then
  pkill -INT -f "ffmpeg.*x11grab"
  notify-send "Recording saved in Videos"
else
  mkdir -p ~/Videos
  size=$(xdpyinfo | awk '/dimensions/{print $2}')
  notify-send "Recording started"
  setsid ffmpeg -f x11grab -framerate 30 -video_size "$size" -i "$DISPLAY" \
    -pix_fmt yuv420p ~/Videos/rec-$(date +%F_%H-%M-%S).mp4 >/dev/null 2>&1 &
fi
