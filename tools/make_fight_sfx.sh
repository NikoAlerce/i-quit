#!/bin/sh
# The fight's sound effects, cut and layered from recordings (they replace the synthesised ones of
# tools/make_fight_sounds.py under the same names). Every source is CC0 (CREDITS.md lists them): Freesound sounds, as
# their preview mp3s, in art-src/sfx/fs/<id>.mp3 (art-src/sfx/fs/sources.json names each), and one footstep from
# "100 CC0 SFX #2" in art-src/sfx/cc0b/. Run from the repository's root: sh tools/make_fight_sfx.sh
# The recordings are used close to as they are (a first version slowed and stacked everything and sounded made-up):
# a cut, at most a second layer for weight, a little lower where it is the Boss's own body.
F=art-src/sfx/fs; O=assets/sounds
mk() { n=$1; shift; ffmpeg -loglevel error -y "$@" -map "[o2]" -ac 1 -ar 44100 -c:a libvorbis -q:a 5 "$O/fight-$n.ogg" 2>&1 | head -3; }
cut() { echo "atrim=$1:$2,asetpts=PTS-STARTPTS"; }
low() { echo "asetrate=44100*$1,aresample=44100"; }
fin() { echo "alimiter=limit=0.95,loudnorm=I=$1:TP=-1.0:LRA=16[o2]"; }

# his fist on the desk: a fist on a table, a table's slam, and a deep film impact under them
mk slam -i $F/529396.mp3 -i $F/364835.mp3 -i $F/754422.mp3 -filter_complex \
 "[0]$(cut 0 0.5),$(low 0.72),volume=1.2[a];[1]$(low 0.7),volume=0.9[b];[2]$(cut 0 3.6),volume=1.0,afade=t=out:st=2.4:d=1.2[c];[a][b][c]amix=inputs=3:normalize=0,$(fin -13)"
# his arm through the air
mk whoosh -i $F/475135.mp3 -filter_complex "[0]$(low 0.85),$(fin -17)"
# his breath of fire: a real flamethrower's burst over a big fire
mk fire -i $F/395039.mp3 -i $F/387924.mp3 -filter_complex \
 "[0]$(cut 14.4 19.9),afade=t=out:st=4.6:d=0.9[a];[1]$(cut 2 7.5),lowpass=f=900,volume=0.45,afade=t=in:d=0.3,afade=t=out:st=4.4:d=1.1[b];[a][b]amix=inputs=2:normalize=0,$(fin -15)"
# his roar (until his own voice has one)
mk roar -i $F/546391.mp3 -filter_complex "[0]$(cut 0.4 4.5),$(low 0.86),afade=t=in:d=0.08,afade=t=out:st=3.9:d=0.8,$(fin -14)"
# a long breath of cigar smoke
mk smoke -i $F/155516.mp3 -filter_complex "[0]$(cut 0.5 4.5),$(low 0.7),lowpass=f=2400,afade=t=in:d=0.6,afade=t=out:st=3.6:d=2.0,$(fin -21)"
# you are hit
mk hurt -i $F/685204.mp3 -i $F/686320.mp3 -filter_complex "[0]anull[a];[1]volume=0.8[b];[a][b]amix=inputs=2:normalize=0,$(fin -14)"
# you land on his skull: a very heavy body blow and a thud on wood
mk pow -i $F/504626.mp3 -i $F/447922.mp3 -i $F/529396.mp3 -filter_complex \
 "[0]$(cut 0.3 1.6)[a];[1]volume=0.9[b];[2]$(cut 0.9 1.4),$(low 0.8),volume=0.8[c];[a][b][c]amix=inputs=3:normalize=0,$(fin -13)"
# bone cracks
mk crack -i $F/269025.mp3 -i $F/403646.mp3 -filter_complex "[0]anull[a];[1]adelay=70,volume=0.9[b];[a][b]amix=inputs=2:normalize=0,$(fin -14)"
# one tick of an old clock
mk tick -i $F/790019.mp3 -filter_complex "[0]$(cut 0.98 1.5),afade=t=out:st=0.42:d=0.1,$(fin -22)"
# your heart on the last life
mk heart -i $F/701100.mp3 -filter_complex "[0]$(cut 0 1.65),$(fin -18)"
# he signs: a gong
mk win -i $F/486240.mp3 -filter_complex "[0]$(cut 0 6),afade=t=out:st=4:d=2,$(fin -15)"
# you are fired: a film impact
mk fired -i $F/749465.mp3 -filter_complex "[0]$(cut 0.2 4.2),afade=t=out:st=3:d=1,$(fin -14)"
# the elevator arrives
mk ding -i $F/588718.mp3 -filter_complex "[0]anull,$(fin -18)"
# extras for the new fight
mk rumble -i $F/483287.mp3 -filter_complex "[0]$(cut 1 8),afade=t=in:d=0.5,afade=t=out:st=5:d=2,$(fin -16)"
mk glass -i $F/565638.mp3 -i $F/848312.mp3 -filter_complex "[0]anull[a];[1]$(cut 0.35 2.2),adelay=40,volume=0.8[b];[a][b]amix=inputs=2:normalize=0,$(fin -15)"
mk paper -i $F/272015.mp3 -filter_complex "[0]$(cut 0.2 2.6),$(fin -21)"
mk gong -i $F/486240.mp3 -filter_complex "[0]$(cut 0 5),$(low 0.8),afade=t=out:st=4.2:d=2,$(fin -14)"
mk crash -i $F/257752.mp3 -filter_complex "[0]$(cut 0 3),$(fin -14)"
mk step -i art-src/sfx/cc0b/sfx100v2_footstep_wood_01.ogg -filter_complex "[0]volume=3,$(fin -22)"
