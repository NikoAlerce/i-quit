#!/bin/sh
# The fight's music, cut from one recording: Mussorgsky, "Night on Bald Mountain", public domain, from Wikimedia Commons
# (https://commons.wikimedia.org/wiki/File:Modest_Mussorgsky_-_night_on_bald_mountain.ogg, credited there to Musopen).
# Put the file at art-src/music/bald/bald.ogg and run from the repository's root: sh tools/make_music.sh
#   -> assets/sounds/music-fight.ogg  its opening, 0:00-1:40 (phase 1)
#      assets/sounds/music-rage.ogg   its fiercest stretch, 5:30-8:20 (from his first rage on)
#      assets/sounds/music-calm.ogg   its quiet close, 8:45-10:45 (while he types, and after he falls)
cut() { # name, start, length, fade in, fade out, loudness
  ffmpeg -loglevel error -y -ss "$2" -t "$3" -i art-src/music/bald/bald.ogg \
    -af "afade=t=in:d=$4,afade=t=out:st=$(awk "BEGIN{print $3-$5}"):d=$5,loudnorm=I=$6:TP=-1.5:LRA=11" \
    -ar 44100 -ac 2 -c:a libvorbis -q:a 2 "assets/sounds/music-$1.ogg"
}
cut fight 0 100 0.05 1.5 -17
cut rage 330 170 0.6 1.5 -16
cut calm 525 120 2 3 -24
