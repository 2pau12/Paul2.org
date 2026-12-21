# Wake word detectors

The small networks on top of openWakeWord's feature models (melspectrogram.onnx + embedding_model.onnx,
Apache 2.0, shipped with the `openwakeword` Python package). Input `[1, 16, 96]` (16 speech embeddings,
1.28 s), output `[1, 1]` (0..1). They load directly in openWakeWord: `Model(wakeword_models=[path])`.

- `hey_thaleon.onnx`: "Hey Thaleon" (train.py + hard_negatives.py, Dec 21).
- `bingbing.onnx`: "BingBing" (bingbing.py, Dec 21). An easter egg and backup for when "Hey Thaleon" isn't
  recognised: it works, but it isn't advertised anywhere in the app (Paul2's wish).

The web app uses the same weights from `vendor/thaleon/wake.bin` + `wake.json` (export_web.py: "head" is
Hey Thaleon, "heads" lists both). The app wakes when a score is >= 0.8 once or >= 0.5 twice in a row, then
checks the words with speech to text before it chimes (Hey.afterWake in messenger-src/src/voice.js).

Trained only on speech from Piper en_US-libritts-high (CC BY 4.0) and nl-rdh-medium (CC0), so the models
can be used and sold.
