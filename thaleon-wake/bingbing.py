#!/usr/bin/env python3
"""Trains the second wake word, "BingBing" (Paul2, Dec 21: "it should wake up with BingBing").

Same recipe and same licences as train.py: only Piper en_US-libritts-high (904 voices, CC BY 4.0) and
nl-rdh-medium (CC0) speak, so the model is ours to use and sell. openWakeWord's feature models
(Apache 2.0) turn audio into features; only the small network on top is trained here.

It learns from:
  * "BingBing" in several spellings (so several pronunciations), speeds and rooms, over noise and talk;
  * things that are NOT "BingBing": "Bing" once, "bing bong", "ping pong", "ding dong", "bling bling",
    "bingo", "Beijing"... alone and inside sentences (every 80 ms of a 4 s sentence, like the app listens);
  * everything Hey Thaleon learned from (train.py + hard_negatives.py cache), including "Hey Thaleon"
    itself, all as "not BingBing", so the two wake words never mix up.

  python3 bingbing.py --voices DIR --base full_hn2.npz --out bingbing.onnx [--positives 6000] [--more 3000]
(the first run saves bingbing-cache.npz, the second pass bingbing-cache-more.npz; run again with
 --cache bingbing-cache-more.npz to only train)
"""
import argparse
import multiprocessing as mp
import os
import random
import time

import numpy as np

from hard_negatives import LONG, place_long, windows
from train import (SENTENCES, SR, WIN, WORDS, _synth, background, features, finish, fit, jobs_for, music,
                   noise, place_end, place_random)

SAY = ["BingBing", "Bing Bing", "Bing bing", "Bing bing!", "Bing, bing", "Bing-bing", "Bingbing?", "Bing bing.",
       "BingBing!", "Bing, Bing!", "Bingbing", "BING BING", "Bing bing?", "Binng bing", "Bing  bing"]
SAY_NL = ["Bing Bing", "Bingbing", "Bing, bing", "Bing bing!", "Bing-bing"]

ALONE = ["Bing", "Bing.", "Bing!", "Bing?", "bing", "Bing, what time is it?", "I searched it on Bing.",
         "Bing is a search engine.", "Open Bing.", "Ask Bing.", "Bing it.", "Bing Crosby", "Bing said no."]
LOOK = ["bing bong", "bing bang", "ping pong", "ping ping", "ding dong", "ding ding", "bling bling", "ring ring",
        "King Kong", "Ming Ming", "sing sing", "thing thing", "wing wing", "zing zing", "being being", "being",
        "bring bring", "bingo", "Bingo!", "bingo bingo", "Bingley", "binge", "bingeing", "Beijing", "Peking",
        "big bang", "Big Ben", "bin bag", "bean bag", "pink pink", "think think", "drink drink", "tick tock",
        "bang bang", "boing boing", "bonk bonk", "ching ching", "cha-ching", "jingle jingle", "Ling Ling",
        "Bin Bin", "Beng Beng", "bingbong", "ding a ling", "ping", "ding", "bong", "bang", "bin", "Ben Ben",
        "Penguin", "pudding", "building", "beginning", "bidding", "bedding", "kingdom", "being honest",
        "hey Bing", "okay Bing", "hey Thaleon", "Hey Siri", "Hey Google", "Alexa"]
CONFUSE = ALONE * 3 + LOOK * 2 + SENTENCES
CONFUSE_NL = ["Bing", "bing bong", "ping pong", "ding dong", "pingpong", "bingo", "Beijing", "binnen", "bink",
              "ding", "hé Bing", "hé Thaleon", "dingen", "bingo bingo", "kink", "zing", "ding ding"]

EN = ["{w} is great", "I said {w}", "we talked about {w}", "the bell went {w}", "my phone went {w}",
      "is that {w}?", "I think {w} said no", "the microwave went {w}", "hey {w}", "okay {w}", "so {w} was there",
      "search it on {w}", "ask {w}", "what about {w}?", "that's {w}", "I love {w}", "the {w} one",
      "let's play {w}", "{w}, then nothing", "I heard {w} again"]
NL = ["de bel ging {w}", "ik zei {w}", "zoek het op {w}", "{w} is leuk", "hé {w}", "oké {w}", "is dat {w}?"]


def texts(rng, n):
    out = []
    for i in range(n):
        k = rng.random()
        if k < 0.55:
            out.append(("en", rng.choice(EN).format(w=rng.choice(LOOK + ALONE[:5]))))
        elif k < 0.7:
            out.append(("en", rng.choice(ALONE)))
        elif k < 0.8:
            # "Bing" twice with words in between is not the wake word
            out.append(("en", "Bing " + " ".join(rng.choice(WORDS) for _ in range(rng.randint(1, 3))) + " bing"))
        elif k < 0.9:
            out.append(("en", " ".join(rng.choice(WORDS) for _ in range(rng.randint(5, 14)))))
        else:
            out.append(("nl", rng.choice(NL).format(w=rng.choice(CONFUSE_NL))))
    return out


def shift(x, r):
    """Higher or lower voice (and a bit faster or slower): more kinds of voices than the TTS alone makes."""
    n = int(len(x) / r)
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def more_voices(a, X, y, spk, voices, rng, nrng):
    """Second pass: "BingBing" and the look-alikes again, each voice made higher or lower (pitch -3..+3 semitones).
    Look-alikes get the same treatment, so a shifted voice alone never means "BingBing"."""
    t0 = time.time()
    with mp.Pool(os.cpu_count()) as pool:
        pj = jobs_for(voices, {"en": SAY, "nl": SAY_NL}, a.more, rng)
        pos = pool.map(_synth, pj, chunksize=16)
        cj = jobs_for(voices, {"en": ALONE * 2 + LOOK, "nl": CONFUSE_NL}, a.more * 2 // 3, rng, speed=(0.8, 1.3))
        conf = pool.map(_synth, cj, chunksize=16)
        talk = [x for x in pool.map(_synth, [(voices[0][0], " ".join(rng.choice(WORDS) for _ in range(8)), rng.randrange(904),
                                                1.0, 0.667, 0.8, i) for i in range(150)], chunksize=16) if x is not None]
    clips, y2, s2 = [], [], []
    for job, x in zip(pj, pos):
        if x is None:
            continue
        x = shift(x, 2 ** (nrng.uniform(-3, 3) / 12))
        clips.append(finish(place_end(x, nrng), background(WIN, talk, nrng), nrng, nrng.uniform(3, 30)))
        y2.append(1)
        s2.append(job[2] if job[2] is not None else -1)
    for x in conf:
        if x is None:
            continue
        x = shift(x, 2 ** (nrng.uniform(-3, 3) / 12))
        clips.append(finish(place_end(x, nrng) if nrng.random() < 0.7 else place_random(x, nrng),
                            background(WIN, talk, nrng), nrng, nrng.uniform(3, 30)))
        y2.append(0)
        s2.append(-2)
    X2 = features(clips)
    print("more voices", X2.shape, "%.0fs" % (time.time() - t0), flush=True)
    X, y, spk = np.concatenate([X, X2]), np.concatenate([y, np.array(y2)]), np.concatenate([spk, np.array(s2)])
    np.savez_compressed(a.cache.replace(".npz", "") + "-more.npz", X=X, y=y, spk=spk)
    return X, y, spk


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voices", required=True)
    ap.add_argument("--base", required=True, help="Hey Thaleon's feature cache (all of it counts as 'not BingBing')")
    ap.add_argument("--out", default="bingbing.onnx")
    ap.add_argument("--positives", type=int, default=6000)
    ap.add_argument("--confuse", type=int, default=3000)
    ap.add_argument("--sentences", type=int, default=2500)
    ap.add_argument("--seed", type=int, default=21)
    ap.add_argument("--cache", default="bingbing-cache.npz")
    ap.add_argument("--more", type=int, default=3000, help="extra higher/lower voice samples (0 = none)")
    a = ap.parse_args()
    rng, nrng = random.Random(a.seed), np.random.default_rng(a.seed)
    en = os.path.join(a.voices, "en-us-libritts-high.onnx")
    nl = os.path.join(a.voices, "nl-rdh-medium.onnx")
    voices = [(en, 904, "en")] * 6 + [(nl, 1, "nl")]
    t0 = time.time()
    if os.path.exists(a.cache):
        d = np.load(a.cache)
        X, y, spk = d["X"], d["y"], d["spk"]
        print("loaded cached features", X.shape)
    else:
        with mp.Pool(os.cpu_count()) as pool:
            pj = jobs_for(voices, {"en": SAY, "nl": SAY_NL}, a.positives, rng)
            pos = pool.map(_synth, pj, chunksize=16)
            print("positives", len(pos), "%.0fs" % (time.time() - t0), flush=True)
            cj = jobs_for(voices, {"en": CONFUSE, "nl": CONFUSE_NL}, a.confuse, rng, speed=(0.8, 1.3))
            conf = pool.map(_synth, cj, chunksize=16)
            tj = []
            for i, (lang, tx) in enumerate(texts(rng, a.sentences)):
                path, nspk = (en, 904) if lang == "en" else (nl, 1)
                tj.append((path, tx, rng.randrange(nspk) if nspk > 1 else None, rng.uniform(0.8, 1.3),
                           rng.uniform(0.4, 0.9), rng.uniform(0.5, 1.0), i))
            sent = pool.map(_synth, tj, chunksize=16)
            talk_jobs = [(en, " ".join(rng.choice(WORDS) for _ in range(rng.randint(4, 10))), rng.randrange(904),
                          1.0, 0.667, 0.8, i) for i in range(300)]
            talk = [x for x in pool.map(_synth, talk_jobs, chunksize=16) if x is not None and len(x) > SR // 2]
            print("negatives", len(conf) + len(sent), "%.0fs" % (time.time() - t0), flush=True)
        clips, y, spk = [], [], []
        for job, x in zip(pj, pos):
            if x is None:
                continue
            clips.append(finish(place_end(x, nrng), background(WIN, talk, nrng), nrng, nrng.uniform(3, 30)))
            y.append(1)
            spk.append(job[2] if job[2] is not None else -1)
        # only the first "Bing" (the word cut short): must NOT fire
        for job, x in list(zip(pj, pos))[: a.positives // 4]:
            if x is None:
                continue
            cut = x[: int(len(x) * nrng.uniform(0.3, 0.55))]
            clips.append(finish(place_end(cut, nrng), background(WIN, talk, nrng), nrng, nrng.uniform(5, 30)))
            y.append(0)
            spk.append(-2)
        for x in conf:
            if x is None:
                continue
            clips.append(finish(place_end(x, nrng) if nrng.random() < 0.7 else place_random(x, nrng),
                                background(WIN, talk, nrng), nrng, nrng.uniform(3, 30)))
            y.append(0)
            spk.append(-2)
        for i in range(400):
            x = music(WIN, nrng) if i % 2 else noise(["white", "pink", "brown"][i % 3], WIN, nrng)
            clips.append(finish(x, None, nrng, 0))
            y.append(0)
            spk.append(-2)
        X = features(clips)
        print("features", X.shape, "%.0fs" % (time.time() - t0), flush=True)
        long_clips = [finish(place_long(x, nrng), background(LONG, talk, nrng), nrng, nrng.uniform(5, 30))
                      for x in sent if x is not None]
        Xs = windows(long_clips)
        print("sentence windows", Xs.shape, "%.0fs" % (time.time() - t0), flush=True)
        b = np.load(a.base)
        X = np.concatenate([X, Xs, b["X"]])
        y = np.concatenate([np.array(y), np.zeros(len(Xs) + len(b["X"]), dtype=int)])
        spk = np.concatenate([np.array(spk), np.full(len(Xs) + len(b["X"]), -2)])
        np.savez_compressed(a.cache, X=X, y=y, spk=spk)
        print("all", X.shape, "%.0fs" % (time.time() - t0), flush=True)
    if a.more and "more" not in os.path.basename(a.cache):
        X, y, spk = more_voices(a, X, y, spk, voices, rng, nrng)
    fit(X, y, spk, a.out, a.seed, "BingBing")
    print("saved", a.out, "%.0fs" % (time.time() - t0))


if __name__ == "__main__":
    main()
