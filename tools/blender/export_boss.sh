#!/bin/sh
# Re-export assets/models/boss.glb with its ten clips (about 5 minutes: the bake of his light runs on the CPU).
# Run from the repository's root: sh tools/blender/export_boss.sh   (extra env, e.g. REUSE=1 BOSS_EXPOSURE=1.2, passes through)
M="$(pwd -W 2>/dev/null || pwd)/art-src/mixamo"; P="$M/Pro Sword and Shield Pack/sword and shield"; LM="$M/Lite Magic Pack"
BLENDER="${BLENDER:-blender}"  # Blender 4.5; set BLENDER to its executable if it is not on the PATH
EXPORT=1 CLIP="idle=$LM/standing idle.fbx;typing=$M/loose/Typing.fbx;slam=$P attack.fbx;sweep=$P slash.fbx;chop=$P attack (4).fbx;eyes=$LM/Standing 2H Magic Area Attack 02.fbx;hit=$LM/Standing React Large From Front.fbx;death=$LM/Standing React Death Backward.fbx;taunt=$M/Gestures Pack Basic/being cocky.fbx;roar=$M/loose/Yelling.fbx" \
  "$BLENDER" --background --python tools/blender/build_boss.py
