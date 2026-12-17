# Afterlight synthetic voice pilot

The dialogue is original to Afterlight. The characters use synthetic voice styles. No audio from the game or from a reference speaker was provided to the speech model.

- [Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad. [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). The FP32 [ONNX export](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) is run offline using [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) 0.6.1, MIT.
- Original synthetic voice styles by [n33kos](https://github.com/n33kos/kokoro-voices#provenance) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The pilot blends Amber, Mica, Quartz, Ash, Granite, and Slate without voice cloning. The author describes each style as a synthetic construction independent of an identifiable speaker.
- [eSpeak NG](https://github.com/espeak-ng/espeak-ng) is used offline for linguistic analysis. All speech inference and AAC encoding take place locally. No weights, reference voices, libraries, interpreters or generation tools are required in the game.

The model's training corpus includes human and synthetic audio. The CC0 provenance statement applies to the six style presets.
