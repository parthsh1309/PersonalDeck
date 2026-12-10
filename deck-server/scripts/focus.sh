#!/bin/bash
# Toggle notification popups (Cinnamon)
key="org.cinnamon.desktop.notifications display-notifications"
if [ "$(gsettings get $key)" = "true" ]; then
  notify-send "Focus mode on"
  sleep 2
  gsettings set $key false
else
  gsettings set $key true
  notify-send "Focus mode off"
fi
