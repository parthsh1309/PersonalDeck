#!/bin/bash
# Example "open an app" script. Replace "code" with any program that starts from a terminal.
setsid code >/dev/null 2>&1 &
