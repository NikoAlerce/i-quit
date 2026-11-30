#!/bin/sh
# The fight's sound effects, cut and layered from recordings (they replace the synthesised ones of
# tools/make_fight_sounds.py under the same names). Every source is CC0 (CREDITS.md lists them): Freesound sounds, as
# their preview mp3s, in art-src/sfx/fs/<id>.mp3 (art-src/sfx/fs/sources.json names each), and one footstep from
# "100 CC0 SFX #2" in art-src/sfx/cc0b/. Run from the repository's root: sh tools/make_fight_sfx.sh
# The recordings are used close to as they are; what makes them hit is level and weight: each blow is compressed,
# pushed loud (the music sits at -16 LUFS: the blows are 6 to 9 dB over it) and has a sub-bass drop under it.
F=art-src/sfx/fs; O=assets/sounds
mk() { n=$1; shift; ffmpeg -loglevel error -y "$@" -map "[o2]" -ac 1 -ar 44100 -c:a libvorbis -q:a 5 "$O/fight-$n.ogg" 2>&1 | head -3; }
cut() { echo "atrim=$1:$2,asetpts=PTS-STARTPTS"; }
low() { echo "asetrate=44100*$1,aresample=44100"; }
fin() { echo "acompressor=threshold=-18dB:ratio=4:attack=2:release=120:makeup=4,alimiter=limit=0.97,loudnorm=I=$1:TP=-0.5:LRA=14[o2]"; }
# a sub-bass drop: a sine falling from $1 Hz to $2 Hz over $3 s, dying at rate $4 (a -f lavfi input)
sub() { echo "aevalsrc=sin(2*PI*($1*t-($1-$2)/(2*$3)*t*t))*exp(-$4*t):d=$3:s=44100"; }

# his fist on the desk: BOOM. A fist on a table, a table's slam, a film impact, wood breaking, the sub drop
mk slam -i $F/529396.mp3 -i $F/364835.mp3 -i $F/754422.mp3 -f lavfi -i "$(sub 95 30 1.1 3.2)" -i $F/257752.mp3 -filter_complex "[0]$(cut 0 0.5),$(low 0.7),volume=1.6[a];[1]$(low 0.66),volume=1.3[b];[2]$(cut 0 3.6),volume=1.5,afade=t=out:st=2.4:d=1.2[c];[3]volume=1.6[d];[4]$(cut 0 1.2),$(low 0.8),volume=0.5,afade=t=out:st=0.7:d=0.5[e];[a][b][c][d][e]amix=inputs=5:normalize=0,$(fin -8)"
# a boom on its own (the tantrum's pounds, the stomp, anything that must shake the room)
mk boom -i $F/754422.mp3 -f lavfi -i "$(sub 80 26 1.4 2.6)" -i $F/749465.mp3 -filter_complex "[0]$(cut 0 4),volume=1.6[a];[1]volume=1.8[b];[2]$(cut 0.2 2.2),volume=0.8,afade=t=out:st=1.2:d=0.8[c];[a][b][c]amix=inputs=3:normalize=0,afade=t=out:st=2.8:d=1.2,$(fin -7)"
# his arm through the air
mk whoosh -i $F/475135.mp3 -filter_complex "[0]$(low 0.78),volume=1.5,$(fin -12)"
# his breath of fire: a real flamethrower's burst over a big fire
mk fire -i $F/395039.mp3 -i $F/387924.mp3 -filter_complex "[0]$(cut 14.4 19.9),afade=t=out:st=4.6:d=0.9[a];[1]$(cut 2 7.5),lowpass=f=900,volume=0.45,afade=t=in:d=0.3,afade=t=out:st=4.4:d=1.1[b];[a][b]amix=inputs=2:normalize=0,$(fin -10)"
# his roar (until his own voice has one)
mk roar -i $F/546391.mp3 -filter_complex "[0]$(cut 0.4 4.5),$(low 0.86),afade=t=in:d=0.08,afade=t=out:st=3.9:d=0.8,$(fin -9)"
# a long breath of cigar smoke
mk smoke -i $F/155516.mp3 -filter_complex "[0]$(cut 0.5 4.5),$(low 0.7),lowpass=f=2400,afade=t=in:d=0.6,afade=t=out:st=3.6:d=2.0,$(fin -19)"
# you are hit, and it hurts: a body blow, a punch, a bone's crack, a heavy fall, a short sub drop
mk hurt -i $F/685204.mp3 -i $F/686320.mp3 -i $F/269025.mp3 -f lavfi -i "$(sub 140 45 0.5 6)" -i $F/504626.mp3 -filter_complex "[0]volume=1.5[a];[1]volume=1.3[b];[2]adelay=25,volume=1.1[c];[3]volume=1.2[d];[4]$(cut 0.3 1.2),volume=0.9[e];[a][b][c][d][e]amix=inputs=5:normalize=0,$(fin -8)"
# you land on his skull: a very heavy body blow and a thud on wood
mk pow -i $F/504626.mp3 -i $F/447922.mp3 -i $F/529396.mp3 -f lavfi -i "$(sub 100 35 0.7 4)" -filter_complex "[0]$(cut 0.3 1.6),volume=1.5[a];[1]volume=1.2[b];[2]$(cut 0.9 1.4),$(low 0.8),volume=1.2[c];[3]volume=1.3[d];[a][b][c][d]amix=inputs=4:normalize=0,$(fin -8)"
# bone cracks
mk crack -i $F/269025.mp3 -i $F/403646.mp3 -filter_complex "[0]volume=1.4[a];[1]adelay=70,volume=1.3[b];[a][b]amix=inputs=2:normalize=0,$(fin -9)"
# his cigar's stub bursting on his face
mk burst -i $F/749465.mp3 -i $F/387924.mp3 -f lavfi -i "$(sub 110 40 0.7 4.5)" -i $F/269025.mp3 -filter_complex "[0]$(cut 0.2 2.4),volume=1.3[a];[1]$(cut 2 3.6),volume=0.9,afade=t=out:st=0.8:d=0.8[b];[2]volume=1.3[c];[3]volume=1.0[d];[a][b][c][d]amix=inputs=4:normalize=0,afade=t=out:st=1.6:d=0.6,$(fin -8)"
# one tick of an old clock
mk tick -i $F/790019.mp3 -filter_complex "[0]$(cut 0.98 1.5),afade=t=out:st=0.42:d=0.1,$(fin -20)"
# your heart on the last life
mk heart -i $F/701100.mp3 -filter_complex "[0]$(cut 0 1.65),$(fin -14)"
# he signs: a gong
mk win -i $F/486240.mp3 -filter_complex "[0]$(cut 0 6),afade=t=out:st=4:d=2,$(fin -11)"
# you are fired: a film impact
mk fired -i $F/749465.mp3 -f lavfi -i "$(sub 70 24 1.6 2.2)" -filter_complex "[0]$(cut 0.2 4.2),afade=t=out:st=3:d=1[a];[1]volume=1.4[b];[a][b]amix=inputs=2:normalize=0,$(fin -9)"
# the elevator arrives
mk ding -i $F/588718.mp3 -filter_complex "[0]anull,$(fin -15)"
# extras
mk rumble -i $F/483287.mp3 -filter_complex "[0]$(cut 1 8),afade=t=in:d=0.5,afade=t=out:st=5:d=2,$(fin -11)"
mk glass -i $F/565638.mp3 -i $F/848312.mp3 -filter_complex "[0]anull[a];[1]$(cut 0.35 2.2),adelay=40,volume=0.8[b];[a][b]amix=inputs=2:normalize=0,$(fin -11)"
mk paper -i $F/272015.mp3 -filter_complex "[0]$(cut 0.2 2.6),$(fin -18)"
mk gong -i $F/486240.mp3 -filter_complex "[0]$(cut 0 5),$(low 0.8),afade=t=out:st=4.2:d=2,$(fin -10)"
mk crash -i $F/257752.mp3 -filter_complex "[0]$(cut 0 3),$(fin -9)"
mk step -i art-src/sfx/cc0b/sfx100v2_footstep_wood_01.ogg -filter_complex "[0]volume=3,$(fin -20)"

# ── The owner's own choices (he picked these by ear after rejecting three mixes of mine): eight sounds from Pixabay,
#    in art-src/sfx/user/ (CREDITS.md names each; Pixabay Content License). They REPLACE the cues above of the same
#    name and are used as they are: a cut, loudness, at most two of his own sounds together. ──
U=art-src/sfx/user
mk slam -i $U/impact.mp3 -filter_complex "[0]$(cut 0 2.9),$(fin -8)"
mk boom -i $U/explosion.mp3 -i $U/impact.mp3 -filter_complex "[0]$(cut 0 4.6),afade=t=out:st=3.6:d=1.0[a];[1]$(cut 0 2.0),volume=0.9[b];[a][b]amix=inputs=2:normalize=0,$(fin -7)"
mk burst -i $U/explosion.mp3 -filter_complex "[0]$(cut 0 3.8),afade=t=out:st=2.8:d=1.0,$(fin -8)"
mk crash -i $U/crash.mp3 -filter_complex "[0]anull,$(fin -8)"
mk pow -i $U/hugecrack.mp3 -i $U/impact.mp3 -filter_complex "[0]volume=1.2[a];[1]$(cut 0 1.6),volume=0.8[b];[a][b]amix=inputs=2:normalize=0,$(fin -7)"
mk crack -i $U/bone.mp3 -filter_complex "[0]$(cut 0.1 1.3),$(fin -8)"
mk hurt -i $U/umph.mp3 -i $U/impact.mp3 -filter_complex "[0]$(cut 0.6 1.4),volume=1.5[a];[1]$(cut 0 0.6),volume=0.45,afade=t=out:st=0.3:d=0.3[b];[a][b]amix=inputs=2:normalize=0,$(fin -8)"
mk fire -i $U/flame.mp3 -filter_complex "[0]$(cut 0 5.6),afade=t=in:d=0.05,afade=t=out:st=4.6:d=1.0,$(fin -9)"
mk whoosh -i $U/swoosh.mp3 -filter_complex "[0]$(cut 0.05 1.4),afade=t=out:st=1.0:d=0.35,$(fin -11)"
# (two more of his own, 30 Nov: the pens rolling and the beams of his eyes)
mk roll -i $U/roll.mp3 -filter_complex "[0]$(cut 0.2 4.2),afade=t=in:d=0.08,afade=t=out:st=3.2:d=0.8,$(fin -10)"
mk laser -i $U/laser.mp3 -filter_complex "[0]$(cut 0.3 5.3),afade=t=in:d=0.05,afade=t=out:st=4.2:d=0.8,$(fin -9)"
