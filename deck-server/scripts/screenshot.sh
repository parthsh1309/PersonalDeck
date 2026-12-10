#!/bin/bash
mkdir -p ~/Pictures/Screenshots
gnome-screenshot -f ~/Pictures/Screenshots/shot-$(date +%F_%H-%M-%S).png
