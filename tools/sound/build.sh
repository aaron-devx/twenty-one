#!/bin/sh
# Makes snd/ again, all of it or only the files named: sh tools/sound/build.sh [cards tv ...]
# Needs ffmpeg, RHVoice-test and flite, and the two packs in /tmp/npmx. Python packages go into a folder outside the game.
set -e
here=$(cd "$(dirname "$0")" && pwd)
env=${SOUND_ENV:-/tmp/sound-env}
if [ ! -x "$env/bin/python" ]; then
  python3 -m venv "$env"
  "$env/bin/pip" install -q numpy scipy "setuptools<80" pyworld
fi
cd "$here" && PYTHONDONTWRITEBYTECODE=1 exec "$env/bin/python" build.py "$@"
