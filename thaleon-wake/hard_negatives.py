#!/usr/bin/env python3
"""Adds hard negatives to a train.py feature cache: look-alike words inside whole sentences
("Italian food is great", "hey Taylor"), "Thaleon" after any word that isn't "hey"
("I asked Thaleon yesterday"), and ordinary talk. Same voices and licences as train.py.

The app listens to a stream and asks the model every 80 ms, so it sees every moment of a sentence,
not only its end. Each clip here is 4 s long and gives a negative for every other 80 ms step.

  python3 hard_negatives.py --voices DIR --cache in.npz --out out.npz [--n 3000]
then: python3 train.py --voices DIR --cache out.npz --out hey_thaleon.onnx
"""
import argparse
import multiprocessing as mp
import os
import random
import time

import numpy as np

from train import CONFUSE, CONFUSE_NL, SENTENCES, SR, WORDS, _synth, background, finish

LONG = 4 * SR

LOOK = ["Italian", "Italy", "Taylor", "tailor", "the alien", "an alien", "a lion", "the lion", "lie on", "rely on",
        "Thalia", "Talia", "Natalie", "Natalia", "Dalia", "stallion", "battalion", "medallion", "tell you on",
        "the eon", "Leon", "Theon", "Thailand", "Tyler", "Tallinn", "Daly on", "Hailey", "the lane", "Talon",
        "Valium", "Damien", "Julian", "Lillian", "Gillian", "Fabian", "Napoleon", "chameleon", "pavilion", "million"]
EN = ["{w} food is great", "I met {w} yesterday", "we talked about {w}", "{w} is coming tonight", "is that {w}?",
      "I think {w} said no", "my friend {w} called", "hey {w}", "hey, {w}", "hey, the {w}", "say hey to {w}",
      "okay {w}", "so {w} was there", "I asked {w} about the weather", "ask {w}", "you can always count on {w}",
      "what about {w}?", "hey there {w}", "that's {w}", "the {w} one", "hey, look, {w}", "I love {w}"]
NAME = ["Thaleon", "Thalion", "Taleon"]
BEFORE = ["I asked", "I told", "ask", "tell", "with", "and", "for", "the", "my", "okay", "thanks", "so", "about",
          "call", "open", "where is", "I like", "said", "maybe", "then", "use", "is it", "they made", "not", "play",
          "the new", "try", "show me", "it's", "dear", "yo", "good morning", "bye", "oh", "wait", "please"]
AFTER = ["", "", " yesterday", " later", " about the weather", " is smart", " said no", " can do that",
         " won't answer", " again", " today", " for me", " on my phone"]
NL = ["Italiaans eten is lekker", "ik vroeg het aan Thaleon", "met Thaleon", "de leeuw slaapt", "hé Leon",
      "hé daar", "dag Thaleon", "Thaleon zei nee", "vraag het Thaleon", "hé Taylor", "hé, de leeuw", "oké Thaleon",
      "Natalie belde", "in Italië", "hoi Natalia", "zeg tegen Thaleon"]


def texts(rng, n):
    out = []
    for i in range(n):
        k = rng.random()
        if k < 0.3:
            out.append(("en", rng.choice(EN).format(w=rng.choice(LOOK))))
        elif k < 0.6:
            out.append(("en", rng.choice(BEFORE) + " " + rng.choice(NAME) + rng.choice(AFTER)))
        elif k < 0.72:
            out.append(("en", rng.choice(CONFUSE)))
        elif k < 0.82:
            out.append(("en", rng.choice(SENTENCES[:-4])))
        elif k < 0.92:
            out.append(("en", " ".join(rng.choice(WORDS) for _ in range(rng.randint(5, 14)))))
        else:
            out.append(("nl", rng.choice(NL + CONFUSE_NL)))
    return out


def place_long(x, rng):
    """Somewhere in a 4 s clip, sometimes running past its end."""
    out = np.zeros(LONG, np.float32)
    x = x[: LONG]
    end = int(rng.uniform(min(len(x), int(1.3 * SR)), LONG + 0.3 * SR))
    start = end - len(x)
    a, b = max(0, start), min(LONG, end)
    if b > a:
        out[a:b] = x[a - start: b - start]
    return out


def windows(clips, stride=2):
    """Embeddings of every 16-frame window (1.28 s) along each clip, one every `stride` x 80 ms."""
    from openwakeword.utils import AudioFeatures
    F = AudioFeatures(inference_framework="onnx", ncpu=os.cpu_count() or 1)
    out = []
    for i in range(0, len(clips), 128):
        emb = F.embed_clips(np.stack(clips[i:i + 128]), batch_size=128)
        for e in emb:
            for j in range(16, e.shape[0] + 1, stride):
                out.append(e[j - 16:j])
    return np.stack(out).astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voices", required=True)
    ap.add_argument("--cache", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--n", type=int, default=3000)
    ap.add_argument("--seed", type=int, default=11)
    a = ap.parse_args()
    rng, nrng = random.Random(a.seed), np.random.default_rng(a.seed)
    en = os.path.join(a.voices, "en-us-libritts-high.onnx")
    nl = os.path.join(a.voices, "nl-rdh-medium.onnx")
    t0 = time.time()
    jobs = []
    for i, (lang, tx) in enumerate(texts(rng, a.n)):
        if lang == "en":
            jobs.append((en, tx, rng.randrange(904), rng.uniform(0.8, 1.3), rng.uniform(0.4, 0.9), rng.uniform(0.5, 1.0), i))
        else:
            jobs.append((nl, tx, None, rng.uniform(0.8, 1.3), rng.uniform(0.4, 0.9), rng.uniform(0.5, 1.0), i))
    talk_jobs = [(en, " ".join(rng.choice(WORDS) for _ in range(rng.randint(4, 10))), rng.randrange(904), 1.0, 0.667, 0.8, i)
                 for i in range(300)]
    with mp.Pool(os.cpu_count()) as pool:
        xs = pool.map(_synth, jobs, chunksize=16)
        pool_talk = [x for x in pool.map(_synth, talk_jobs, chunksize=16) if x is not None and len(x) > SR // 2]
    print("synth", len(xs), "%.0fs" % (time.time() - t0))
    clips = [finish(place_long(x, nrng), background(LONG, pool_talk, nrng), nrng, nrng.uniform(5, 30)) for x in xs if x is not None]
    X = windows(clips)
    d = np.load(a.cache)
    Xa = np.concatenate([d["X"], X])
    ya = np.concatenate([d["y"], np.zeros(len(X), dtype=d["y"].dtype)])
    sa = np.concatenate([d["spk"], np.full(len(X), -2, dtype=d["spk"].dtype)])
    np.savez_compressed(a.out, X=Xa, y=ya, spk=sa)
    print("added", X.shape, "total", Xa.shape, "%.0fs" % (time.time() - t0))


if __name__ == "__main__":
    main()
