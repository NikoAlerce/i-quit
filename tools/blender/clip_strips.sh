#!/bin/sh
# Pictures of the Boss's clips to judge the motion: design/clip/<clip>-NN.png, MOMENTS frames of each (default 6),
# rendered in Blender from the player's side (no light bake). Run from the repository's root.
M="$(pwd -W 2>/dev/null || pwd)/art-src/mixamo"; P="$M/Pro Sword and Shield Pack/sword and shield"; LM="$M/Lite Magic Pack"
BLENDER="${BLENDER:-blender}"  # Blender 4.5; set BLENDER to its executable if it is not on the PATH
MOMENTS="${MOMENTS:-6}" CLIP="idle=$LM/standing idle.fbx;typing=$M/loose/Typing.fbx;slam=$P attack.fbx;sweep=$P slash.fbx;chop=$P attack (4).fbx;eyes=$LM/Standing 2H Magic Area Attack 02.fbx;hit=$LM/Standing React Large From Front.fbx;death=$LM/Standing React Death Backward.fbx;taunt=$M/Gestures Pack Basic/being cocky.fbx;roar=$M/loose/Yelling.fbx" \
  "$BLENDER" --background --python tools/blender/build_boss.py
