"""Build static Vietnamese MP3s; Piper + ffmpeg are build-time only.
Audio is generated from public tour copy, never from visitor data. The shipped
site plays local files and makes no TTS service calls on a visitor's device.
"""
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import threading
import urllib.request
import shutil
import onnxruntime as ort
from piper_tts import PiperVoice, SynthesisConfig
from piper_tts.config import PiperConfig

job_file, root = Path(sys.argv[1]), Path(sys.argv[2])
jobs = json.loads(job_file.read_text(encoding='utf-8'))
cache = job_file.parent / 'segments'
cache.mkdir(parents=True, exist_ok=True)
output = root / 'public' / 'audio' / 'walk-vi'
output.mkdir(parents=True, exist_ok=True)
manifest_path = root / 'src' / 'data' / 'walkNarrationVi.js'
previous = json.loads(manifest_path.read_text(encoding='utf-8').split('export default ', 1)[1]) if manifest_path.exists() else {'tracks': {}}
PROFILE = 'piper-vi-v3'
MODEL_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/'
model = Path(os.environ.get('PIPER_VI_MODEL', str(job_file.parent / 'models' / 'vi_VN-vais1000-medium.onnx')))
model.parent.mkdir(parents=True, exist_ok=True)
for file, checksum in [(model, '0567643f67b8329a46b3f0b549befc58e1e7e21ef558677768068d23a41d8471'), (Path(str(model) + '.json'), '19240ab1eb13e5eb9c7dd00f9d1de5db08ff88d591c5008cbd24f1a25f51e13a')]:
    if not file.exists():
        temporary_model = Path(str(file) + '.tmp')
        with urllib.request.urlopen(MODEL_BASE + file.name, timeout=90) as response, temporary_model.open('wb') as destination:
            shutil.copyfileobj(response, destination)
        temporary_model.replace(file)
    if hashlib.sha256(file.read_bytes()).hexdigest() != checksum:
        raise ValueError('Voice model checksum mismatch: ' + file.name)
options = ort.SessionOptions()
options.intra_op_num_threads = 2
options.inter_op_num_threads = 1
voice = PiperVoice(session=ort.InferenceSession(str(model), sess_options=options, providers=['CPUExecutionProvider']), config=PiperConfig.from_dict(json.loads(Path(str(model) + '.json').read_text(encoding='utf-8'))))

def spoken_text(text):
    text = re.sub(r'\b3D\b', 'ba chiều', text)
    text = re.sub(r'\bUNESCO\b', 'U nét cô', text)
    text = re.sub(r'\btour\b', 'chuyến tham quan', text, flags=re.IGNORECASE)
    return text.replace("H'Mông", 'Mông')

def pcm_for(text, length_scale):
    text = spoken_text(text)
    identity = hashlib.sha256((PROFILE + str(length_scale) + text).encode('utf-8')).hexdigest()[:24]
    pcm_path = cache / (identity + '.pcm')
    if pcm_path.exists():
        cached = pcm_path.read_bytes()
        if len(cached) >= 2400 and len(cached) % 2 == 0:
            return cached
    source = bytearray()
    config = SynthesisConfig(length_scale=length_scale, noise_scale=.5, noise_w_scale=.35, normalize_audio=False)
    for index, piece in enumerate(voice.synthesize(text, config)):
        if index:
            source.extend(bytes(int(22050 * .14) * 2))
        source.extend(piece.audio_int16_bytes)
    decoded = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', '22050', '-ac', '1', '-i', 'pipe:0', '-f', 's16le', '-ar', '24000', '-ac', '1', 'pipe:1'], input=source, capture_output=True, check=True).stdout
    if len(decoded) < 2400:
        raise ValueError('TTS returned an empty or truncated segment')
    temporary_pcm = cache / (identity + '.' + str(threading.get_ident()) + '.tmp')
    temporary_pcm.write_bytes(decoded)
    temporary_pcm.replace(pcm_path)
    return decoded

def build(job):
    cues, audio = [], bytearray()
    for index, chunk in enumerate(job['chunks']):
        if index:
            audio.extend(bytes(int(24000 * [.0, .42, .55, .38][index]) * 2))
        cues.append(round(len(audio) / 48000, 4))
        audio.extend(pcm_for(chunk, [1.16, 1.13, 1.18, 1.1][index]))
    audio_hash = hashlib.sha256(audio).hexdigest()[:8]
    name = f"{job['name']}.{job['hash']}.{PROFILE}-{audio_hash}.mp3"
    target = output / name
    temporary = output / (name + '.tmp.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', 'pipe:0', '-af', 'loudnorm=I=-18:TP=-1.5:LRA=9', '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', str(temporary)], input=audio, check=True)
    temporary.replace(target)
    print(f"Ready {job['key']} ({len(audio) / 48000:.1f}s)", flush=True)
    return job['key'], {'src': '/audio/walk-vi/' + name, 'hash': job['hash'], 'cues': cues, 'duration': round(len(audio) / 48000, 4)}

with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
    tracks = dict(executor.map(build, jobs))
manifest = {'language': 'vi-VN', 'voice': 'Giọng kể tiếng Việt neural', 'profile': PROFILE, 'generator': 'Piper vais1000 medium; full-sentence prosody, -18 LUFS; 24 kHz mono MP3, 48 kbps', 'tracks': tracks}
temporary_manifest = manifest_path.with_suffix('.js.tmp')
temporary_manifest.write_text('// Generated by scripts/build-walk-narration.mjs. Do not edit audio cues by hand.\nexport default ' + json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
temporary_manifest.replace(manifest_path)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', '0.15', '-c:a', 'libmp3lame', '-b:a', '32k', str(output / 'ready-v1.mp3')], check=True)
# Archive superseded generated files after the complete new manifest exists.
archive = job_file.parent / 'previous-audio'
archive.mkdir(parents=True, exist_ok=True)
current = {track['src'] for track in tracks.values()}
for old in previous['tracks'].values():
    candidate = (root / 'public' / old['src'].lstrip('/')).resolve()
    if old['src'] not in current and candidate.parent == output.resolve() and candidate.is_file():
        candidate.replace(archive / candidate.name)
for job in jobs:
    for suffix in ['.nam-minh-v2.mp3', '.nam-minh-v2.mp3.tmp.mp3']:
        abandoned = output / f"{job['name']}.{job['hash']}{suffix}"
        if abandoned.is_file():
            abandoned.replace(archive / abandoned.name)
print(f"Built {len(tracks)} Vietnamese recordings ({sum(p.stat().st_size for p in output.glob('*.mp3')) / 1048576:.2f} MiB).", flush=True)
