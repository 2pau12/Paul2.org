#!/usr/bin/env python3
"""Packs the wake words for the Paul2 app (vendor/thaleon/wake.bin + wake.json): "Hey Thaleon" and, since
Dec 21, "BingBing" (bingbing.py). Both share steps 1 and 2; each has its own small detector (step 3).

The app runs openWakeWord's three steps itself, in a Web Worker, so no audio leaves the device:
  1. mel spectrogram (window + mel matrix from openWakeWord's melspectrogram.onnx; the FFT runs in JS)
  2. Google's speech embedding (the 20 small convolutions of embedding_model.onnx, run with TensorFlow.js)
  3. a detector per wake word (the small networks that train.py and bingbing.py make). "head" is Hey Thaleon's
     (older app versions read only that one); "heads" lists every word: [{name, head}]
Weights are stored as float16 to halve the download. Each stored array is [byte offset, count, 'h' (float16) or 'f' (float32)].

  python export_web.py --head hey_thaleon.onnx --extra bingbing=bingbing.onnx --out ../vendor/thaleon
"""
import argparse, json, os
import numpy as np
import onnx
from onnx import numpy_helper


def oww_models():
    import openwakeword
    return os.path.join(os.path.dirname(openwakeword.__file__), "resources", "models")


def attrs(n):
    return {a.name: onnx.helper.get_attribute_value(a) for a in n.attribute}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--head", required=True, help="the Thaleon detector made by train.py")
    ap.add_argument("--out", required=True)
    ap.add_argument("--models", default=None, help="folder with melspectrogram.onnx and embedding_model.onnx")
    ap.add_argument("--extra", action="append", default=[], help="name=detector.onnx, another wake word")
    a = ap.parse_args()
    src = a.models or oww_models()

    blob = bytearray()
    def put(arr):
        arr = np.ascontiguousarray(arr, dtype=np.float16)
        off = len(blob)
        blob.extend(arr.tobytes())
        while len(blob) % 4:
            blob.append(0)
        return [off, int(arr.size), "h"]

    spec = {"version": 1, "rate": 16000, "chunk": 1280, "hop": 160, "win": 512}

    # 1. mel spectrogram: real conv weight row 0 is the window; the rest is a plain DFT (checked below)
    mm = onnx.load(os.path.join(src, "melspectrogram.onnx"))
    ini = {i.name: numpy_helper.to_array(i) for i in mm.graph.initializer}
    wr = ini["0.stft.conv_real.weight"][:, 0, :]
    wi = ini["0.stft.conv_imag.weight"][:, 0, :]
    w = wr[0].astype(np.float64)
    n = np.arange(512)
    k = np.arange(257)[:, None]
    assert np.abs(wr - w * np.cos(2 * np.pi * k * n / 512)).max() < 1e-5
    assert np.abs(wi + w * np.sin(2 * np.pi * k * n / 512)).max() < 1e-5
    # window and mel matrix stay float32: they decide the scale of everything after them
    def put32(arr):
        arr = np.ascontiguousarray(arr, dtype=np.float32)
        off = len(blob)
        blob.extend(arr.tobytes())
        return [off, int(arr.size), "f"]
    spec["window"] = put32(w)
    spec["mel"] = put32(ini["1.melW"]) + [257, 32]

    # 2. speech embedding: Conv (+bias) -> LeakyRelu(0.2) -> Max(x, -0.4), with MaxPools between
    em = onnx.load(os.path.join(src, "embedding_model.onnx"))
    ini = {i.name: numpy_helper.to_array(i) for i in em.graph.initializer}
    layers = []
    for node in em.graph.node:
        at = attrs(node)
        if node.op_type == "Conv":
            W = ini[node.input[1]]                       # O I kh kw
            b = ini[node.input[2]] if len(node.input) > 2 else np.zeros(W.shape[0], np.float32)
            pads = list(at.get("pads", [0, 0, 0, 0]))    # top left bottom right
            layers.append({"t": "conv", "w": put(W.transpose(2, 3, 1, 0)), "shape": [int(W.shape[2]), int(W.shape[3]), int(W.shape[1]), int(W.shape[0])],
                           "b": put(b), "pads": pads})
        elif node.op_type == "LeakyRelu":
            layers[-1]["leaky"] = float(at["alpha"])
        elif node.op_type == "Max":
            layers[-1]["floor"] = float(ini[node.input[1]].ravel()[0])
        elif node.op_type == "MaxPool":
            layers.append({"t": "pool", "k": list(at["kernel_shape"]), "s": list(at["strides"])})
        elif node.op_type == "Reshape":
            pass
        else:
            raise SystemExit("unexpected op " + node.op_type)
    spec["embed"] = layers

    # 3. the Thaleon detector: Reshape -> (MatMul Add Relu) x2 -> MatMul Add Sigmoid
    def detector(path):
        hm = onnx.load(path)
        ini = {i.name: numpy_helper.to_array(i) for i in hm.graph.initializer}
        head = []
        for i in range(3):
            W, b = ini["W%d" % i], ini["b%d" % i]
            head.append({"w": put(W), "in": int(W.shape[0]), "out": int(W.shape[1]), "b": put(b)})
        return head
    head = detector(a.head)
    spec["head"] = head
    spec["frames"] = int(head[0]["in"] // 96)
    spec["heads"] = [{"name": "thaleon", "head": head}]
    for x in a.extra:
        name, path = x.split("=", 1)
        spec["heads"].append({"name": name, "head": detector(path)})

    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, "wake.bin"), "wb") as f:
        f.write(blob)
    with open(os.path.join(a.out, "wake.json"), "w") as f:
        json.dump(spec, f, separators=(",", ":"))
    print("wake.bin %.0f KB, %d embedding layers" % (len(blob) / 1024, len(layers)))


if __name__ == "__main__":
    main()
