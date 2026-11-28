"""Original "Spidey" voice for the homepage speech bubbles, made with Spark-TTS voice design (no reference
speaker, so the voice imitates nobody), then every line is spoken with that one voice.

    taskset -c 16-31 /home/robot/miniconda3/envs/voice/bin/python -s spidey_voice.py design      # 8 candidate voices
    taskset -c 16-31 /home/robot/miniconda3/envs/voice/bin/python -s spidey_voice.py lines [k]   # all lines with voice k

Outputs go next to this file: voices/vNN.wav (+ .npy global tokens), lines/<slug>.wav, report.json.
"""
import difflib, json, os, re, sys, pathlib
os.environ.setdefault("HF_HUB_OFFLINE", "1")
import numpy as np, soundfile as sf, torch, librosa

VOICE = pathlib.Path("/media/robot/PHILIPS/voice/common")
sys.path.insert(0, str(VOICE / "Spark-TTS"))
from transformers import AutoTokenizer, AutoModelForCausalLM
from sparktts.models.audio_tokenizer import BiCodecTokenizer
from faster_whisper import WhisperModel

HERE = pathlib.Path(__file__).resolve().parent
SR = 16000
DESIGN_TEXT = "Surprise! I'm your good neighbor Spidey, just hanging around!"
LINES = ["Surprise!", "Good neighbor Spidey!", "Thwip!", "Just hanging around.", "Hang in there!",
         "Spidey sense tingling!", "Look, no hands!", "Hey!", "Whoa!", "That tickles!"]
# what the TTS is asked to say when the bubble text alone is too short to synthesise well
SPOKEN = {"Thwip!": "Thwip! Thwip!", "Hey!": "Hey hey!", "Whoa!": "Whoa, whoa!"}

tok = AutoTokenizer.from_pretrained(str(VOICE / "Spark-TTS-0.5B/LLM"))
lm = AutoModelForCausalLM.from_pretrained(str(VOICE / "Spark-TTS-0.5B/LLM"), torch_dtype=torch.bfloat16).to("cuda").eval()
codec = BiCodecTokenizer(str(VOICE / "Spark-TTS-0.5B"), device="cuda")
asr = WhisperModel(str(VOICE / "whisper-small"), device="cuda", compute_type="float16")


def norm(t):
    return re.sub(r"[^a-z ]", "", t.lower()).split()


def score(text, wav):
    got = " ".join(s.text for s in asr.transcribe(wav, language="en", beam_size=5)[0])
    return difflib.SequenceMatcher(None, norm(text), norm(got)).ratio(), got.strip()


def f0_median(wav):
    f0, voiced, _ = librosa.pyin(wav, fmin=70, fmax=500, sr=SR)
    f0 = f0[voiced] if voiced is not None else f0
    return float(np.nanmedian(f0)) if np.isfinite(f0).any() else 0.0


@torch.inference_mode()
def generate(prompt, seed, global_ids=None):
    torch.manual_seed(seed); np.random.seed(seed)
    inp = tok([prompt], return_tensors="pt").to("cuda")
    out = lm.generate(**inp, max_new_tokens=3000, do_sample=True, temperature=0.8, top_k=50, top_p=0.95,
                      eos_token_id=tok.eos_token_id, pad_token_id=tok.pad_token_id)
    txt = tok.batch_decode(out[:, inp.input_ids.shape[1]:], skip_special_tokens=False)[0]
    sem = [int(x) for x in re.findall(r"bicodec_semantic_(\d+)", txt)]
    if not sem:
        return None, None
    if global_ids is None:
        gl = [int(x) for x in re.findall(r"bicodec_global_(\d+)", txt)]
        if len(gl) != 32:
            return None, None
        global_ids = np.array(gl)
    g = torch.tensor(global_ids).long().reshape(1, 1, -1).to("cuda")
    wav = codec.detokenize(g.squeeze(0), torch.tensor(sem).long().unsqueeze(0).to("cuda"))
    return np.asarray(wav, dtype=np.float32), np.asarray(global_ids)


def design(n=8):
    out = HERE / "voices"; out.mkdir(exist_ok=True)
    rows = []
    for i in range(n):
        pitch = "very_high" if i % 4 == 3 else "high"           # mostly high, a few very high
        prompt = ("<|task_controllable_tts|><|start_content|>" + DESIGN_TEXT + "<|end_content|>"
                  f"<|start_style_label|><|gender_1|><|pitch_label_{3 if pitch == 'high' else 4}|><|speed_label_3|><|end_style_label|>")
        wav, g = generate(prompt, seed=100 + i)
        if wav is None:
            print(i, "no audio"); continue
        sf.write(out / f"v{i:02d}.wav", wav, SR); np.save(out / f"v{i:02d}.npy", g)
        ratio, got = score(DESIGN_TEXT, wav)
        rows.append({"k": i, "pitch_label": pitch, "f0_hz": round(f0_median(wav), 1), "sec": round(len(wav) / SR, 2), "asr": got, "match": round(ratio, 3)})
        print(rows[-1], flush=True)
    json.dump(rows, open(out / "report.json", "w"), ensure_ascii=False, indent=1)


def lines(k, cands=6):
    g = np.load(HERE / "voices" / f"v{k:02d}.npy")
    out = HERE / "lines"; out.mkdir(exist_ok=True)
    report = []
    for text in LINES:
        say = SPOKEN.get(text, text)
        gt = "".join(f"<|bicodec_global_{int(i)}|>" for i in g)
        prompt = f"<|task_tts|><|start_content|>{say}<|end_content|><|start_global_token|>{gt}<|end_global_token|><|start_semantic_token|>"
        best = None
        for c in range(cands):
            wav, _ = generate(prompt, seed=1000 + c, global_ids=g)
            if wav is None or len(wav) < 0.25 * SR or len(wav) > 4.0 * SR:
                continue
            ratio, got = score(say, wav)
            if best is None or ratio > best[0]:
                best = (ratio, got, wav, c)
        slug = re.sub(r"[^a-z]+", "-", text.lower()).strip("-")
        sf.write(out / f"{slug}.wav", best[2], SR)
        report.append({"text": text, "spoken": say, "slug": slug, "asr": best[1], "match": round(best[0], 3), "sec": round(len(best[2]) / SR, 2), "cand": best[3]})
        print(report[-1], flush=True)
    json.dump({"voice": k, "lines": report}, open(out / "report.json", "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    if sys.argv[1] == "design":
        design()
    else:
        lines(int(sys.argv[2]) if len(sys.argv) > 2 else 0)
