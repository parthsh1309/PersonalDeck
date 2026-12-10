#!/bin/bash
# Politely close app windows, but keep terminals, dock and widgets
wmctrl -lx | while read -r id desktop class rest; do
  [ "$desktop" = "-1" ] && continue
  case "${class,,}" in *kitty*|*terminal*|*conky*|*plank*|*nemo-desktop*) continue ;; esac
  wmctrl -ic "$id"
done
