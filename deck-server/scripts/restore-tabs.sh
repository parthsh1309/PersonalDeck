#!/bin/bash
# Chrome open: press Ctrl+Shift+T. Chrome closed: reopen the last session.
if pgrep -x chrome >/dev/null; then
  wmctrl -xa google-chrome
  sleep 0.5
  xdotool key --clearmodifiers ctrl+shift+t
else
  setsid google-chrome --restore-last-session >/dev/null 2>&1 &
fi
