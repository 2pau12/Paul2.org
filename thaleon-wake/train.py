#!/usr/bin/env python3
"""Trains the "Hey Thaleon" wake word model for openWakeWord, from scratch, on a normal computer (no GPU).

Only "Hey Thaleon" wakes it: "Thaleon" on its own (in a sentence about Thaleon) must not.
Everything it learns from is made here, so the model is ours to use and sell:
  * "Hey Thaleon" spoken by 900+ synthetic voices (Piper en_US-libritts-high, trained only on LibriTTS,
    CC BY 4.0) and a Flemish voice (Piper nl-rdh-medium, CC0), in several pronunciations,
    speeds and rooms, over noise and background talk;
  * lots of things that are NOT "Hey Thaleon": "Thaleon" alone, "hey" + look-alikes ("hey Leon", "hey Siri"),
    look-alike words ("the lion", "Thalia", "stallion"...),
    ordinary sentences, noise and music-like sounds.
openWakeWord's own feature models (melspectrogram + Google's speech embedding, Apache 2.0) turn
audio into features; only a small network on top is trained here and saved as ONNX.

  python3 train.py --voices DIR --out thaleon.onnx [--positives 6000] [--negatives 9000]
"""
import argparse
import math
import multiprocessing as mp
import os
import random
import time

import numpy as np

SR = 16000
WIN = int(2.0 * SR)     # each training clip is 2 s; the model looks at the last 1.28 s

# How people may say it. The model learns all of them.
NAME = ["Thaleon", "Thalion", "Tha-lay-on", "Ta-lay-on", "Thay-lee-on", "Thal-ee-on", "Tah-lee-on", "Thalleon",
        "Taleon", "Talion"]
SAY = (["Hey " + n for n in NAME] + ["Hey, " + n for n in NAME[:4]] + ["Hey Thaleon.", "Hey Thaleon!", "Hey Thaleon?",
       "Hay Thaleon", "Hey Talion!", "Heyy Thaleon"])
SAY_NL = ["Hé Thaleon", "Hee Taleon", "Hey Talejon", "Hé Ta-lee-on", "Hey Thaleon"]
# the name alone, or in a sentence without "hey", must not wake it
NAME_ALONE = NAME + ["Thaleon.", "Thaleon!", "Thaleon?", "Thaleon, what time is it?", "I asked Thaleon yesterday.",
                     "Thaleon is my assistant.", "Okay Thaleon.", "Thanks Thaleon.", "They named it Thaleon."]
HEY_OTHER = ["hey Leon", "hey Taylor", "hey the lion", "hey Thalia", "hey Italian", "hey stallion", "hey Siri",
             "hey Google", "hey there", "hey Talia", "hey Natalia", "hey Napoleon", "hey Avalon", "hey you", "hey Theo",
             "hey Ellen", "hey Teflon", "hey Taiwan", "hey Toulon", "hey tell you on", "hey everyone", "hey Dylan",
             "hey Helen", "hey Allen", "hey Daniel", "hey Talon", "hey Valerie", "hey Natalie", "hey Tyler", "hey Jarvis",
             "hey Mycroft", "hey Alexa", "hey Siri, play music", "hey, how are you?", "hey hey"]

CONFUSE = ["the lion", "Thalia", "tally", "Taylor", "Italian", "stallion", "medallion", "battalion", "Napoleon",
           "chameleon", "galleon", "tell you on", "the Leon", "Leon", "Nathalie", "Natalia", "talent", "telephone",
           "Avalon", "Babylon", "pavilion", "million", "billion", "civilian", "the alien", "alien", "Thailand",
           "dandelion", "rebellion", "tale", "tell", "Dalian", "Valerie", "salon", "balloon", "the lawn", "Tallinn",
           "Thelonious", "tailor made", "Callie on", "Hailey", "Kaylee", "trillion", "pantheon", "neon", "aeon",
           "the eon", "Theo", "Thalassa", "thermal", "Tahini", "talk on", "tag along", "Daily on", "tell me on",
           "Pokémon", "Amazon", "Alexa", "Siri", "Hey Google", "Jarvis", "the alley", "then on", "felony",
           "melon", "Helen", "Ellen", "Allen", "Dylan", "Teflon", "Taiwan", "Tehran", "Toulon", "Thalys",
           "tell young", "tall one", "the line", "tail on", "Thalberg", "hey Leon", "say Leon", "Napoli",
           "mahogany", "Tagalog", "Galleon", "Caledonian", "Marathon", "Parthenon", "Thal"]
CONFUSE = CONFUSE + NAME_ALONE * 3 + HEY_OTHER
CONFUSE_NL = ["Thaleon", "Taleon", "hé Leon", "hé daar", "hoi Thaleon?", "de leeuw", "Thalia", "taal", "Italië", "Napoleon", "kameleon", "talent", "telefoon", "Leon",
              "Natalie", "ballon", "salon", "miljoen", "de lijn", "tal van", "dag Leon", "Valentijn"]

WORDS = ("the of and to in is you that it he was for on are as with his they at be this have from or one had by "
         "word but not what all were we when your can said there use an each which she do how their if will up other "
         "about out many then them these so some her would make like him into time has look two more write go see "
         "number no way could people my than first water been call who oil its now find long down day did get come "
         "made may part music play weather morning tomorrow today plan study school friend phone call song playlist "
         "spotify kitchen dinner lunch homework television movie game football mother father brother sister house "
         "car train bus street city Brussels Antwerp Ghent coffee tea pizza pasta chicken bread hello thanks please "
         "yes okay sure maybe never always sometimes really very quite tired happy sad late early night week month "
         "year Monday Tuesday Wednesday Thursday Friday Saturday Sunday minute hour second timer alarm light door "
         "window table chair book paper pen computer laptop message email picture video question answer lesson test").split()

SENTENCES = [
    "What time is it?", "Turn up the volume.", "Can you play some music?", "I'm going to the shop later.",
    "Did you see the game last night?", "Dinner is ready.", "Where are my keys?", "Let's watch a movie tonight.",
    "The weather is terrible today.", "I have a test tomorrow.", "Call me when you get home.",
    "That was a great song.", "Can you help me with my homework?", "We need more milk.", "Good morning everyone.",
    "Hey, how are you doing?", "I don't know what you mean.", "Open the window please.", "It's getting late.",
    "Tell me a joke.", "My phone is almost dead.", "The train leaves at seven.", "What are we having for lunch?",
    "Set a timer for ten minutes.", "I really like this playlist.", "Hello, can you hear me?", "Thank you very much.",
    "Goedemorgen, hoe gaat het?", "Wat eten we vanavond?", "Ik ben moe.", "Zet de muziek wat stiller.",
]


# ------------------------------------------------------------------ synthesis (one Piper voice per worker)
_voice = {}


def _load(path):
    if path not in _voice:
        try:
            from piper_tts import PiperVoice
        except ImportError:
            from piper import PiperVoice
        v = PiperVoice.load(path)
        # one thread per worker: the workers already use every core
        import onnxruntime as ort
        so = ort.SessionOptions()
        so.intra_op_num_threads = 1
        so.inter_op_num_threads = 1
        v.session = ort.InferenceSession(path, sess_options=so, providers=["CPUExecutionProvider"])
        _voice[path] = v
    return _voice[path]


def _synth(job):
    path, text, speaker, ls, ns, nw, seed = job
    try:
        from piper_tts import SynthesisConfig
    except ImportError:
        from piper import SynthesisConfig
    v = _load(path)
    sc = SynthesisConfig(speaker_id=speaker, length_scale=ls, noise_scale=ns, noise_w_scale=nw, normalize_audio=True)
    chunks = [c.audio_float_array for c in v.synthesize(text, syn_config=sc)]
    if not chunks:
        return None
    x = np.concatenate(chunks)
    # resample 22050 -> 16000
    sr = v.config.sample_rate
    n = int(len(x) * SR / sr)
    x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
    # trim silence
    a = np.abs(x)
    idx = np.where(a > 0.02 * a.max())[0]
    if len(idx):
        x = x[max(0, idx[0] - 400): idx[-1] + 800]
    return x


def jobs_for(voices, texts, n, rng, speed=(0.75, 1.35)):
    out = []
    for i in range(n):
        path, nspk, tset = voices[rng.randrange(len(voices))]
        text = rng.choice(tset if texts is None else texts[tset])
        spk = rng.randrange(nspk) if nspk > 1 else None
        out.append((path, text, spk, rng.uniform(*speed), rng.uniform(0.4, 0.9), rng.uniform(0.5, 1.0), i))
    return out


# ------------------------------------------------------------------ backgrounds and rooms
def noise(kind, n, rng):
    w = rng.standard_normal(n).astype(np.float32)
    if kind == "white":
        return w
    f = np.fft.rfft(w)
    k = np.arange(len(f)) + 1.0
    f /= (np.sqrt(k) if kind == "pink" else k)
    x = np.fft.irfft(f, n).astype(np.float32)
    return x / (np.abs(x).max() + 1e-9)


def music(n, rng):
    """Music-like sound: chords with harmonics and a beat (no real recordings needed)."""
    t = np.arange(n) / SR
    out = np.zeros(n, np.float32)
    step = int(SR * rng.uniform(0.25, 0.6))
    for start in range(0, n, step):
        root = 110 * 2 ** (rng.integers(0, 24) / 12)
        seg = slice(start, min(n, start + step))
        tt = t[seg] - t[start]
        env = np.exp(-tt * rng.uniform(1, 6))
        for ratio in (1, 1.25, 1.5, 2):
            for h in (1, 2, 3):
                out[seg] += (np.sin(2 * np.pi * root * ratio * h * tt) * env / (h * 4)).astype(np.float32)
        if rng.random() < 0.5:
            out[seg][: int(0.03 * SR)] += rng.standard_normal(min(int(0.03 * SR), len(tt))).astype(np.float32) * 0.5
    return out / (np.abs(out).max() + 1e-9)


def reverb(x, rng):
    rt60 = rng.uniform(0.15, 0.8)
    L = int(SR * rt60)
    t = np.arange(L) / SR
    ir = rng.standard_normal(L).astype(np.float32) * np.exp(-6.9 * t / rt60).astype(np.float32)
    ir[0] = 1.0
    ir /= np.sqrt((ir ** 2).sum())
    y = np.convolve(x, ir)[: len(x)]
    return y / (np.abs(y).max() + 1e-9) * np.abs(x).max()


def mix(fg, bg, snr_db):
    pf = np.mean(fg ** 2) + 1e-9
    pb = np.mean(bg ** 2) + 1e-9
    return fg + bg * math.sqrt(pf / (pb * 10 ** (snr_db / 10)))


def background(n, speech_pool, rng):
    kind = rng.random()
    if kind < 0.15:
        return np.zeros(n, np.float32) + rng.standard_normal(n).astype(np.float32) * 1e-4
    if kind < 0.45:
        return noise(rng.choice(["white", "pink", "brown"]), n, rng)
    if kind < 0.7:
        return music(n, rng)
    # other people talking
    out = np.zeros(n, np.float32)
    pos = 0
    while pos < n:
        s = speech_pool[rng.integers(len(speech_pool))]
        take = min(len(s), n - pos)
        out[pos:pos + take] += s[:take]
        pos += take + int(rng.integers(0, SR // 2))
    return out


def place_end(clip, rng, end_jitter=0.12):
    """Puts the clip so it ends just before the end of a 2 s window (where the model listens)."""
    out = np.zeros(WIN, np.float32)
    clip = clip[-int(1.9 * SR):]
    end = WIN - int(rng.uniform(0, end_jitter) * SR)
    start = max(0, end - len(clip))
    out[start:end] = clip[-(end - start):]
    return out


def place_random(clip, rng):
    out = np.zeros(WIN, np.float32)
    if len(clip) >= WIN:
        s = rng.integers(0, len(clip) - WIN + 1)
        return clip[s:s + WIN].copy()
    s = rng.integers(0, WIN - len(clip) + 1)
    out[s:s + len(clip)] = clip
    return out


def finish(x, bg, rng, snr):
    if rng.random() < 0.5:
        x = reverb(x, rng)
    y = mix(x, bg, snr) if bg is not None else x
    y = y / (np.abs(y).max() + 1e-9) * rng.uniform(0.05, 0.95)
    return (np.clip(y, -1, 1) * 32767).astype(np.int16)


# ------------------------------------------------------------------ features + model
def features(clips):
    from openwakeword.utils import AudioFeatures
    F = AudioFeatures(inference_framework="onnx", ncpu=os.cpu_count() or 1)
    out = []
    for i in range(0, len(clips), 256):
        emb = F.embed_clips(np.stack(clips[i:i + 256]), batch_size=256)
        out.append(emb[:, -16:, :])
    return np.concatenate(out).astype(np.float32)


def save_onnx(mlp, path):
    import onnx
    from onnx import TensorProto, helper, numpy_helper
    nodes, inits = [], []
    x = "flat"
    nodes.append(helper.make_node("Reshape", ["input", "shape"], ["flat"]))
    inits.append(numpy_helper.from_array(np.array([1, 16 * 96], np.int64), "shape"))
    for i, (W, b) in enumerate(zip(mlp.coefs_, mlp.intercepts_)):
        inits += [numpy_helper.from_array(W.astype(np.float32), "W%d" % i),
                  numpy_helper.from_array(b.astype(np.float32), "b%d" % i)]
        nodes.append(helper.make_node("MatMul", [x, "W%d" % i], ["m%d" % i]))
        nodes.append(helper.make_node("Add", ["m%d" % i, "b%d" % i], ["a%d" % i]))
        last = i == len(mlp.coefs_) - 1
        nodes.append(helper.make_node("Sigmoid" if last else "Relu", ["a%d" % i], ["output" if last else "h%d" % i]))
        x = "h%d" % i
    g = helper.make_graph(nodes, "thaleon", [helper.make_tensor_value_info("input", TensorProto.FLOAT, [1, 16, 96])],
                          [helper.make_tensor_value_info("output", TensorProto.FLOAT, [1, 1])], inits)
    m = helper.make_model(g, opset_imports=[helper.make_opsetid("", 13)], producer_name="thaleon-speaker")
    m.ir_version = 8
    onnx.checker.check_model(m)
    onnx.save(m, path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voices", required=True, help="folder with en-us-libritts-high.onnx(.json) and nl-rdh-medium.onnx(.json)")
    ap.add_argument("--out", default="thaleon.onnx")
    ap.add_argument("--positives", type=int, default=6000)
    ap.add_argument("--negatives", type=int, default=9000)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--cache", default="wakeword-cache.npz")
    a = ap.parse_args()
    rng = random.Random(a.seed)
    nrng = np.random.default_rng(a.seed)
    en = os.path.join(a.voices, "en-us-libritts-high.onnx")
    nl = os.path.join(a.voices, "nl-rdh-medium.onnx")
    voices_pos = [(en, 904, "en")] * 6 + ([(nl, 1, "nl")] if os.path.exists(nl) else [])
    texts_pos = {"en": SAY, "nl": SAY_NL}
    texts_neg = {"en": CONFUSE + SENTENCES, "nl": CONFUSE_NL + SENTENCES[-4:]}

    t0 = time.time()
    if os.path.exists(a.cache):
        d = np.load(a.cache)
        X, y, spk = d["X"], d["y"], d["spk"]
        print("loaded cached features", X.shape)
    else:
        with mp.Pool(os.cpu_count()) as pool:
            pj = jobs_for(voices_pos, texts_pos, a.positives, rng)
            pos = pool.map(_synth, pj, chunksize=16)
            print("positives", len(pos), "%.0fs" % (time.time() - t0))
            cj = jobs_for(voices_pos, texts_neg, a.negatives // 2, rng, speed=(0.8, 1.3))
            conf = pool.map(_synth, cj, chunksize=16)
            # random word strings: ordinary talk
            rj = []
            for i in range(a.negatives // 4):
                path, nspk, _ = voices_pos[rng.randrange(len(voices_pos))]
                text = " ".join(rng.choice(WORDS) for _ in range(rng.randint(3, 12)))
                rj.append((path, text, rng.randrange(nspk) if nspk > 1 else None, rng.uniform(0.8, 1.25), 0.667, 0.8, i))
            talk = pool.map(_synth, rj, chunksize=16)
            print("negatives", len(conf) + len(talk), "%.0fs" % (time.time() - t0))
        speech_pool = [x for x in talk if x is not None and len(x) > SR // 2]
        clips, y, spk = [], [], []
        for job, x in zip(pj, pos):
            if x is None:
                continue
            bg = background(WIN, speech_pool, nrng)
            clips.append(finish(place_end(x, nrng), bg, nrng, nrng.uniform(3, 30)))
            y.append(1)
            spk.append(job[2] if job[2] is not None else -1)
        # the wake word cut short / not at the end: must NOT fire (it fires only once the word is done)
        for job, x in list(zip(pj, pos))[: a.positives // 6]:
            if x is None:
                continue
            cut = x[: int(len(x) * nrng.uniform(0.3, 0.6))]
            clips.append(finish(place_end(cut, nrng), background(WIN, speech_pool, nrng), nrng, nrng.uniform(5, 30)))
            y.append(0)
            spk.append(-2)
        for x in conf:
            if x is None:
                continue
            clips.append(finish(place_end(x, nrng) if nrng.random() < 0.7 else place_random(x, nrng),
                                background(WIN, speech_pool, nrng), nrng, nrng.uniform(3, 30)))
            y.append(0)
            spk.append(-2)
        for x in talk:
            if x is None:
                continue
            clips.append(finish(place_random(x, nrng), background(WIN, speech_pool, nrng), nrng, nrng.uniform(5, 30)))
            y.append(0)
            spk.append(-2)
        for i in range(a.negatives // 4):
            kind = nrng.random()
            x = music(WIN, nrng) if kind < 0.4 else noise(["white", "pink", "brown"][i % 3], WIN, nrng)
            clips.append(finish(x, None, nrng, 0))
            y.append(0)
            spk.append(-2)
        print("clips", len(clips), "%.0fs" % (time.time() - t0))
        X = features(clips)
        y, spk = np.array(y), np.array(spk)
        np.savez_compressed(a.cache, X=X, y=y, spk=spk)
        print("features", X.shape, "%.0fs" % (time.time() - t0))

    fit(X, y, spk, a.out, a.seed, "Thaleon")
    print("saved", a.out, "%.0fs" % (time.time() - t0))


def fit(X, y, spk, out, seed, name):
    """Trains the small network on the features and saves it as ONNX (also used by bingbing.py)."""
    # hold out 10% of the voices (speakers) and 10% of the negatives to check the model honestly
    held = set(range(0, 904, 10))
    test = np.array([(s in held) if yy == 1 else (i % 10 == 0) for i, (yy, s) in enumerate(zip(y, spk))])
    Xf = X.reshape(len(X), -1)
    from sklearn.neural_network import MLPClassifier
    # negatives count more: a false wake-up is worse than having to say it twice
    # (with the streaming negatives from hard_negatives.py there are already many more of them)
    idx = np.where(~test)[0]
    npos, nneg = int((y[idx] == 1).sum()), int((y[idx] == 0).sum())
    reps = np.concatenate([idx] + ([idx[y[idx] == 0]] * 2 if nneg < 4 * npos else [idx[y[idx] == 1]] * 2))
    mlp = MLPClassifier(hidden_layer_sizes=(128, 128), alpha=1e-3, batch_size=256, learning_rate_init=1e-3,
                        max_iter=60, early_stopping=True, validation_fraction=0.1, random_state=seed)
    mlp.fit(Xf[reps], y[reps])
    p = mlp.predict_proba(Xf[test])[:, 1]
    yt = y[test]
    for th in (0.3, 0.5, 0.7, 0.9):
        rec = (p[yt == 1] >= th).mean()
        fp = (p[yt == 0] >= th).mean()
        print("threshold %.1f: hears %s %.1f%% of the time, false wake on %.2f%% of other clips" % (th, name, rec * 100, fp * 100))
    save_onnx(mlp, out)
    return mlp


if __name__ == "__main__":
    main()
