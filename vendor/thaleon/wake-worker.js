/* The wake words ("Hey Thaleon" and "BingBing"), run on this device in a Web Worker. Nothing here sends audio anywhere.
   The same three steps as openWakeWord (Apache 2.0): mel spectrogram -> Google's speech embedding
   (TensorFlow.js, WebAssembly) -> Paul2's own small detector for each wake word. Weights: wake.bin / wake.json,
   made by thaleon-wake/export_web.py.
   Messages in:  {type:'init'}  {type:'audio', pcm: Float32Array (16 kHz, -1..1)}  {type:'reset'}
   Messages out: {type:'ready', backend, words}  {type:'score', s, w, all, at}  {type:'error', message}
     s = the highest score, w = the wake word that scored it ('thaleon' or 'bingbing'), all = {word: score} */
'use strict';
const ThaleonWake = (() => {
  function f16(h) {
    const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
    if (e === 0) return s * m * 5.960464477539063e-8;
    if (e === 31) return m ? NaN : s * Infinity;
    return s * (1 + m / 1024) * Math.pow(2, e - 15);
  }
  function arr(buf, ref) {
    const [off, n, kind] = ref;
    if (kind === 'f') return new Float32Array(buf.slice(off, off + n * 4));
    const u = new Uint16Array(buf.slice(off, off + n * 2)), out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = f16(u[i]);
    return out;
  }
  // in-place radix-2 FFT, n = 512
  function makeFFT(n) {
    const rev = new Uint16Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
    return (re, im) => {
      for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (let size = 2; size <= n; size <<= 1) {
        const half = size >> 1, step = n / size;
        for (let i = 0; i < n; i += size) for (let j = 0; j < half; j++) {
          const k = j * step, a = i + j, b = a + half;
          const tr = re[b] * cos[k] - im[b] * sin[k], ti = re[b] * sin[k] + im[b] * cos[k];
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    };
  }

  function create(tf, buf, spec) {
    const WIN = spec.win, HOP = spec.hop, CHUNK = spec.chunk, NB = WIN / 2 + 1;
    const window = arr(buf, spec.window), melW = arr(buf, spec.mel);
    const fft = makeFFT(WIN), re = new Float64Array(WIN), im = new Float64Array(WIN), pw = new Float64Array(NB);
    const layers = spec.embed.map(l => {
      if (l.t !== 'conv') return l;
      const [kh, kw, ci, co] = l.shape;
      return Object.assign({}, l, { W: tf.tensor4d(arr(buf, l.w), [kh, kw, ci, co]), B: tf.tensor1d(arr(buf, l.b)) });
    });
    const load = hd => hd.map(h => ({ W: arr(buf, h.w), b: arr(buf, h.b), n: h.in, m: h.out }));
    const heads = (spec.heads || [{ name: 'thaleon', head: spec.head }]).map(h => ({ name: h.name, layers: load(h.head) }));
    const FR = spec.frames;
    let raw = new Float32Array(0), pending = 0, mel = [], feats = [];

    function melFrames(x) {        // x: int16-scaled samples; ONNX melspectrogram.onnx, then /10 + 2
      const nf = Math.floor((x.length - WIN) / HOP) + 1, out = [];
      let top = -Infinity;
      for (let f = 0; f < nf; f++) {
        for (let i = 0; i < WIN; i++) { re[i] = x[f * HOP + i] * window[i]; im[i] = 0; }
        fft(re, im);
        for (let k = 0; k < NB; k++) pw[k] = re[k] * re[k] + im[k] * im[k];
        const row = new Float32Array(32);
        for (let m = 0; m < 32; m++) {
          let s = 0;
          for (let k = 0; k < NB; k++) s += pw[k] * melW[k * 32 + m];
          const v = 10 * Math.log(Math.max(s, 1e-10)) / 2.3025851;
          row[m] = v; if (v > top) top = v;
        }
        out.push(row);
      }
      for (const row of out) for (let m = 0; m < 32; m++) row[m] = Math.max(row[m], top - 80) / 10 + 2;
      return out;
    }

    function embed(frames) {        // 76 x 32 -> 96
      return tf.tidy(() => {
        const flat = new Float32Array(76 * 32);
        frames.forEach((r, i) => flat.set(r, i * 32));
        let x = tf.tensor4d(flat, [1, 76, 32, 1]);
        for (const l of layers) {
          if (l.t === 'pool') { x = tf.maxPool(x, l.k, l.s, 'valid'); continue; }
          const [t, lf, b, r] = l.pads;
          if (t || lf || b || r) x = tf.pad(x, [[0, 0], [t, b], [lf, r], [0, 0]]);
          x = l.leaky !== undefined
            ? tf.fused.conv2d({ x, filter: l.W, strides: 1, pad: 'valid', bias: l.B, activation: 'leakyrelu', leakyreluAlpha: l.leaky })
            : tf.fused.conv2d({ x, filter: l.W, strides: 1, pad: 'valid', bias: l.B });
          if (l.floor !== undefined) x = tf.maximum(x, l.floor);
        }
        return x.dataSync().slice(0, 96);
      });
    }

    function detect() {            // {s, w, all}: the best wake word and every word's score
      const x0 = new Float32Array(FR * 96);
      feats.slice(-FR).forEach((f, i) => x0.set(f, i * 96));
      const all = {};
      let best = { s: -1, w: '' };
      for (const hd of heads) {
        const s = run(hd.layers, x0);
        all[hd.name] = s;
        if (s > best.s) best = { s, w: hd.name };
      }
      return { s: best.s, w: best.w, all };
    }

    function run(head, x) {
      head.forEach((h, li) => {
        const y = new Float32Array(h.m);
        for (let j = 0; j < h.m; j++) {
          let s = h.b[j];
          for (let i = 0; i < h.n; i++) s += x[i] * h.W[i * h.m + j];
          y[j] = li < head.length - 1 ? Math.max(0, s) : 1 / (1 + Math.exp(-s));
        }
        x = y;
      });
      return x[0];
    }

    return {
      reset() { raw = new Float32Array(0); pending = 0; mel = []; feats = []; },
      // 16 kHz audio in (-1..1); returns the new results {s, w, all} (one per 80 ms), null while warming up
      feed(pcm) {
        const scores = [];
        const next = new Float32Array(raw.length + pcm.length);
        next.set(raw); for (let i = 0; i < pcm.length; i++) next[raw.length + i] = Math.max(-32768, Math.min(32767, Math.round(pcm[i] * 32767)));
        raw = next.length > 16000 * 3 ? next.slice(next.length - 16000 * 3) : next;
        pending += pcm.length;
        while (pending >= CHUNK) {
          const end = raw.length - (pending - CHUNK);
          pending -= CHUNK;
          if (end < CHUNK + HOP * 3) continue;
          for (const r of melFrames(raw.subarray(end - CHUNK - HOP * 3, end))) mel.push(r);
          if (mel.length > 97) mel = mel.slice(-97);
          if (mel.length < 76) { scores.push(null); continue; }
          feats.push(embed(mel.slice(-76)));
          if (feats.length > FR + 4) feats = feats.slice(-FR - 4);
          scores.push(feats.length >= FR ? detect() : null);
        }
        return scores;
      },
      melFrames, embed, words: heads.map(h => h.name)
    };
  }
  return { create };
})();

if (typeof self !== 'undefined' && typeof importScripts === 'function') {
  let engine = null, queue = [];
  const base = self.location.href.replace(/[^/]*$/, '');
  self.onmessage = async (ev) => {
    const d = ev.data || {};
    if (d.type === 'init') {
      try {
        importScripts(base + '../tf.min.js', base + 'tf-backend-wasm.min.js');
        tf.wasm.setWasmPaths(base);
        let backend = 'wasm';
        try { if (!(await tf.setBackend('wasm'))) throw 0; } catch (e) { backend = 'cpu'; await tf.setBackend('cpu'); }
        await tf.ready();
        const v = d.v ? '?v=' + d.v : '';
        const [spec, buf] = await Promise.all([fetch(base + 'wake.json' + v).then(r => r.json()), fetch(base + 'wake.bin' + v).then(r => r.arrayBuffer())]);
        engine = ThaleonWake.create(tf, buf, spec);
        self.postMessage({ type: 'ready', backend, words: engine.words });
        for (const p of queue.splice(0)) self.onmessage({ data: p });
      } catch (e) { self.postMessage({ type: 'error', message: String(e && e.message || e) }); }
      return;
    }
    if (d.type === 'reset') { if (engine) engine.reset(); return; }
    if (d.type === 'audio') {
      if (!engine) { if (queue.length < 4) queue.push(d); return; }
      const t0 = performance.now();
      const scores = engine.feed(d.pcm);
      const ms = performance.now() - t0;
      for (const r of scores) if (r !== null) self.postMessage({ type: 'score', s: r.s, w: r.w, all: r.all, ms, at: d.at || 0 });
    }
  };
}
if (typeof module !== 'undefined') module.exports = ThaleonWake;
