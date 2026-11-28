"""Trim, level and encode the Spidey lines, and synthesise the web-shooter "thwip" effect."""
import json, pathlib, subprocess, numpy as np, soundfile as sf, librosa
HERE = pathlib.Path(__file__).resolve().parent
OUT = pathlib.Path("/media/robot/PHILIPS/github-page/assets/spidey")
SR = 16000

def finish(wav, sr):
    wav, _ = librosa.effects.trim(wav, top_db=38)
    fade = int(0.012 * sr); ramp = np.linspace(0, 1, fade)
    wav[:fade] *= ramp; wav[-fade:] *= ramp[::-1]
    return np.pad(wav / (np.abs(wav).max() + 1e-9) * 0.89, (int(0.02 * sr), int(0.04 * sr)))   # peak about -1 dBFS

def mp3(wav, sr, name, kbps):
    tmp = HERE / f"_{name}.wav"; sf.write(tmp, wav, sr)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-ac", "1", "-codec:a", "libmp3lame", "-b:a", f"{kbps}k", str(OUT / f"{name}.mp3")], check=True)
    tmp.unlink()

rep = json.load(open(HERE / "lines/report.json"))
for row in rep["lines"]:
    if row["slug"] == "thwip":
        continue
    wav, sr = sf.read(HERE / "lines" / f"{row['slug']}.wav")
    mp3(finish(wav.astype(np.float32), sr), sr, row["slug"], 32)

# thwip: a fast descending chirp riding on a short hiss, like a web line shooting out
sr = 22050; t = np.arange(int(0.24 * sr)) / sr
rng = np.random.default_rng(7)
f = 2900 * (480 / 2900) ** (t / t[-1])                       # exponential sweep 2.9 kHz -> 480 Hz
chirp = np.sin(2 * np.pi * np.cumsum(f) / sr)
env = np.minimum(t / 0.004, 1) * np.exp(-t / 0.055)
hiss = rng.standard_normal(len(t)); hiss = hiss - np.convolve(hiss, np.ones(6) / 6, mode="same")   # crude high-pass
hiss_env = np.minimum(t / 0.002, 1) * np.exp(-t / 0.02)
x = 0.75 * chirp * env + 0.45 * hiss * hiss_env
x = np.concatenate([x, 0.35 * x[: int(0.12 * sr)] * np.exp(-np.arange(int(0.12 * sr)) / sr / 0.03)])   # a second, softer thwip
mp3(finish(x.astype(np.float32), sr), sr, "thwip", 48)
for p in sorted(OUT.glob("*.mp3")):
    d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)], capture_output=True, text=True).stdout)
    print(f"{p.name:28s} {p.stat().st_size // 1024:3d} KB  {d:.2f} s")
