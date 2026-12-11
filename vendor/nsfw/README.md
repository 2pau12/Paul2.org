On-device picture safety check (used before sending and after receiving an end-to-end encrypted photo or video).

- `model.json` + `group1-shard1of1`: NSFW MobileNetV2 model (224x224, quantized) from the
  NSFWJS 4.4.0 npm package (https://github.com/infinitered/nsfwjs, MIT licence; model from
  https://github.com/GantMan/nsfw_model, MIT licence). Classes: Drawing, Hentai, Neutral, Porn, Sexy.
- `../tf.min.js`: TensorFlow.js 4.22.0 (Apache-2.0).

The pictures never leave the device for this check.
