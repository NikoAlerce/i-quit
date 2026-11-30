"""The Boss's voice: every line he says, spoken by Google's Gemini speech model and then made monstrous here (dropped in
pitch with its throat, a second voice an octave under it, grit, the hollow of a big dark office).

  GEMINI_API_KEY=... python -I tools/make_voice.py [id ...]     (or GEMINI_KEY_FILE=<a file holding the key>)
      -> assets/sounds/voice-<id>.ogg        (the takes as spoken are kept in art-src/voice/, git-ignored)

Needs ffmpeg on the PATH. With ids, only those lines are made again; RETAKE=1 asks the model again instead of reusing
the kept take. The key is never written anywhere."""
import base64
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(ROOT, 'assets', 'sounds')
RAW = os.path.join(ROOT, 'art-src', 'voice')
# (a free key gets about ten requests a day from each speech model: when one says it is spent, the next is asked)
MODELS = os.environ.get('VOICE_MODELS', 'gemini-2.5-flash-preview-tts,gemini-2.5-pro-preview-tts,gemini-3.1-flash-tts-preview,'
                        'gemini-3.8-flash-lite-tts,gemini-3.8-flash-tts').split(',')
VOICE = os.environ.get('VOICE_NAME', 'Algenib')
PACE = float(os.environ.get('PACE', 1.08))  # how fast he talks against the take (first made at 0.94: heard as a little slow)

WHO = ('as a colossal undead office tyrant, the final boss of a video game, in a very deep, gravelly, cruel '
       "classic villain's voice, at a normal speaking pace")  # (asked to be slow, the model takes twenty seconds a line)
# id: (how to say it, what he says)
LINES = {
    'intro': ('Low, a threat that needs no volume', 'Nobody quits... before midnight.'),
    'quit': ('Disbelief turning into rage, the second word a shout', 'You... QUIT?!'),
    'laugh': ('A long evil villain laugh, deep in the chest, rising', 'Mwah ha ha ha ha ha ha haaa!'),
    'denied': ('One barked word, like a rubber stamp coming down', 'DENIED!'),
    'backtowork': ('Dismissive, amused, looking down at an insect', 'Back to work.'),
    'pay': ('Smug, enjoying it', 'That comes out of your pay.'),
    'deadline': ('A bellow as he strikes', 'DEADLINE!'),
    'paperwork': ('Gleeful, sing-song menace', 'Paperwork!'),
    'fired': ('A roar from the pit of his chest, drawn out', "YOU'RE FIIIRED!"),
    'smokebreak': ('Lazy, satisfied, breathing out', 'Smoke break.'),
    'insolent': ('Hurt and furious, spitting the words', 'Insolent intern!'),
    'skull': ('In pain, outraged', 'Argh! My skull!'),
    'regret': ('Cold, quiet, a promise', 'You will regret that.'),
    'overtime': ('Building to a shout on the last word', 'Overtime starts... NOW!'),
    'company': ('Megalomaniac, thunderous', 'I AM the Firm!'),
    'cleanout': ('Bored cruelty, final', 'Clean out your desk.'),
    'midnight': ('Triumphant, savouring each word, a mob boss', 'Welcome to the family... forever.'),
    'firm': ('Low, a mob boss stating a law, a threat that needs no volume', 'Nobody leaves the Firm.'),
    'death': ('Dying, fading, pathetic, the last words a whisper', "It was... just business..."),
    'wheeze': ('Out of breath after a huge effort: only heavy, rattling wheezing and panting, no words', 'Hhhhh... hhhuh... hhhhh... hhuh...'),
    'roar': ('A furious wordless monster roar, long, from the chest', 'RRRAAAAAAAAAAAAARGH!'),
    # (cut from the kept take of 'intro' at its pause: ffmpeg -i intro.wav -t 2.36 ..., no request made)
    'nobody': ('Low, a threat that needs no volume', 'Nobody quits.'),
    # (the raise story, 30 Nov)
    'araise': ('Disbelief turning into rage, the last word a shout', 'A... RAISE?!'),
    'nobodyraise': ('Low, a mob boss stating a law, a threat that needs no volume', 'Nobody gets a raise.'),
    'takeit': ('Beaten, furious, giving up, the last words spat out', 'FINE! Take it... take your raise!'),
    'payrollclosed': ('Smug, final, enjoying it', 'Payroll is closed.'),
    'named': ('A sentence passed by a judge, final', 'You... are FIRED.'),
}

# The player's own voice (ids starting "you-"): a tired young office worker, another prebuilt voice, left human (only
# levelled and given the room), so the two are never mistaken for each other.
YOU_WHO = ('as a tired young office worker standing up to a terrifying boss, in a natural, human, slightly shaky but '
           'determined voice, at a normal speaking pace')
YOU_VOICE = os.environ.get('YOU_VOICE', 'Puck')
LINES.update({
    'you-raise': ('Nervous, clearing the throat, then firm', 'Boss... I want a raise.'),
    'you-quit': ('Hurt, then defiant, the last two words loud and clear', 'Then... I QUIT!'),
    'you-insist': ('Angry now, standing firm, the last four words loud and clear', 'I said... I WANT A RAISE!'),
    'you-win': ('Overjoyed, shouting, laughing with relief', 'YES! I got the raise!'),
    'you-out': ('Out of breath, relieved, a small laugh', "I'm out."),
})
HUMAN = ('[0:a]{pre}aformat=sample_fmts=fltp:sample_rates=48000,highpass=f=90,'
         'aecho=0.8:0.4:45|110:0.18|0.1,alimiter=limit=0.92,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=32000')

# what makes him a monster (ffmpeg): the take slowed and dropped with its throat, an octave under it, grit, a room
MONSTER = (
    '[0:a]{pre}aformat=sample_fmts=fltp:sample_rates=48000,asplit=2[a][b];'
    '[a]asetrate=48000*{drop},aresample=48000,atempo={tempo},highpass=f=55,'
    'equalizer=f=140:t=q:w=1:g=5,equalizer=f=2600:t=q:w=1.2:g=3[main];'
    '[b]asetrate=48000*{sub},aresample=48000,atempo={subtempo},lowpass=f=900,volume=0.55[under];'
    '[main][under]amix=inputs=2:normalize=0,'
    'acrusher=level_in=2.2:level_out=0.55:bits=10:mode=log:aa=1:mix=0.22,'
    'aecho=0.8:0.55:38|95|170:0.32|0.2|0.12,'
    'alimiter=limit=0.92,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=32000'
)


def key():
    k = os.environ.get('GEMINI_API_KEY')
    if not k and os.environ.get('GEMINI_KEY_FILE'):
        k = open(os.environ['GEMINI_KEY_FILE'], encoding='utf-8').read()
    if not k:
        sys.exit('set GEMINI_API_KEY or GEMINI_KEY_FILE')
    return k.strip()


def speak(how, text, who=WHO, voice=VOICE):
    body = {
        # (the model reads aloud everything that is not plainly a direction: one short "Say ...:" and the line in quotes)
        'contents': [{'parts': [{'text': f'Say {who}, {how[0].lower()}{how[1:]}: "{text}"'}]}],
        'generationConfig': {'responseModalities': ['AUDIO'],
                             'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voice}}}},
    }
    while MODELS:
        req = urllib.request.Request(
            f'https://generativelanguage.googleapis.com/v1beta/models/{MODELS[0]}:generateContent',
            data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': key()})
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=180) as r:
                    d = json.load(r)
                part = d['candidates'][0]['content']['parts'][0]['inlineData']
                mime = part.get('mimeType', '')
                # (older models answer bare 16-bit samples and say their rate; newer ones a finished .wav)
                return base64.b64decode(part['data']), (0 if 'wav' in mime else int(mime.split('rate=')[-1].split(';')[0]))
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    break
                print('  retry', attempt + 1, MODELS[0], e.code)
                time.sleep(5 * (attempt + 1))
            except Exception as e:
                print('  retry', attempt + 1, MODELS[0], type(e).__name__, str(e)[:100])
                time.sleep(5 * (attempt + 1))
        print('  spent or silent:', MODELS.pop(0))
    sys.exit('no speech model answered')


os.makedirs(RAW, exist_ok=True)
for name in (sys.argv[1:] or list(LINES)):
    how, text = LINES[name]
    raw = os.path.join(RAW, f'{name}.wav')
    if os.environ.get('KEPT_ONLY') and not os.path.exists(raw):   # (only what has a kept take: no request is made)
        continue
    if os.environ.get('RETAKE') or not os.path.exists(raw):
        for take in range(2):
            pcm, rate = speak(how, text, *((YOU_WHO, YOU_VOICE) if name.startswith('you-') else ()))
            secs = len(pcm) / 2 / (rate or 24000)
            if secs < 3.0 + 0.9 * len(text.split()):   # (far longer than the line: he read the direction aloud too)
                break
            print('  take', take + 1, 'too long:', round(secs, 1), 's')
        if not rate:
            open(raw, 'wb').write(pcm)
        else:
            with wave.open(raw, 'wb') as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(rate)
                w.writeframes(pcm)
    # a take that came out far too slow (some models drag every word): its pauses are closed up and it is played faster
    with wave.open(raw, 'rb') as w:
        secs = w.getnframes() / w.getframerate()
    want = 1.6 + 0.55 * len(text.split())
    pre = ''
    if secs > want * 1.6:
        pre = (f'silenceremove=stop_periods=-1:stop_duration=0.25:stop_threshold=-38dB,'
               f'atempo={min(2.0, max(1.0, secs * 0.6 / want)):.3f},')
    drop = float(os.environ.get('DROP', 0.76))
    sub = drop / 2
    f = MONSTER.format(pre=pre, drop=drop, tempo=min(2.0, PACE / drop), sub=sub, subtempo=f'2.0,atempo={PACE / drop:.4f}')
    if name.startswith('you-'):
        f = HUMAN.format(pre=pre)
    out = os.path.join(OUT, f'voice-{name}.ogg')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', raw, '-filter_complex', f, '-ac', '1',
                    '-c:a', 'libvorbis', '-q:a', '4', out], check=True)
    print('voice', name, os.path.getsize(out), 'bytes')
