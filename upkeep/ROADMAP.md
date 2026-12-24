# Technology roadmap

Last reviewed: 24 December 2026. The weekly watch reports changes. This page records what was decided and why. Nothing here is a promise.

The target is one laptop: Ryzen 5 2500U, 16 GB of memory, Radeon RX 560X with 4 GB, no CUDA. A tool that cannot run there is not taken, however good it is.

## Done

| What | App | Why |
|---|---|---|
| Update with a stored previous version, and one-click return | Download Manager 3.1, Voice Studio 1.1, Character Studio 1.1 | A broken update puts the old version back by itself |
| Return to the previous version from the Start menu | OmniFile 1.2 | Same reason |
| Replaceable engines behind a versioned contract | Same three | An app keeps working when a model or a tool disappears. Engines are off until the owner allows them |
| Go 1.24.7 to 1.27.5 | OmniFile 1.2 | 1.24 no longer gets security fixes |
| Pillow 12.0.0 to 13.0.0 | Character Studio 1.1 | The first weekly watch found known security holes in 12.0.0. One is left, in a function the app does not use |
| Parakeet v3 for transcription | Voice Studio 1.1 | Measured, see below |

### Measurement: transcription

Synthetic speech, two processor cores, word error rate on clean and noisy sound. Real recordings will give higher numbers.

| Model | Danish | English | Speed | Memory |
|---|---|---|---|---|
| Whisper Base | 47 / 54 % | 1.2 / 2.0 % | 4x real time | 840 MB |
| Whisper Turbo | 13.2 / 12.8 % | 1.2 / 1.2 % | 1.1x | 3260 MB |
| Parakeet v3 | 6.0 / 7.3 % | 0.8 / 0.8 % | 12x | 1065 MB |

Parakeet does not know Turkish, so Whisper stays.

## Next

1. **A successor for Supertonic 3** (Voice Studio). Its makers closed the project in July 2026. The installed model keeps working offline and is fetched from the sherpa-onnx releases with a fixed checksum, so nothing breaks today. It gets no more fixes, so Turkish and Danish need a second voice that is as good.
2. **Translation for dubbing** (Voice Studio). Measure Vexira against OPUS-MT, Turkish and English.
3. **Voice cloning in Turkish and Danish** (Voice Studio). Test the ONNX version of Chatterbox Multilingual without CUDA. Cloning keeps asking for the consent of the voice's owner.
4. **Real speech.** Repeat the transcription measurement with recordings instead of synthetic speech.

## Waiting

| Project | Waiting for |
|---|---|
| SkinTokens | A version that needs neither CUDA nor 14 GB of video memory |
| TRELLIS.2 | A pipeline without NVIDIA's non-commercial parts, small enough for 4 GB |
| Pixal3D | The same |
| zerre-tts | Clear consent papers for its two voices |
| NumPy 2.5 | It needs Python 3.12, and the apps still support older versions |

## Rejected

| Project | Reason |
|---|---|
| Hunyuan3D | Its licence excludes the EU, the UK and South Korea |
| Plugins for OmniFile | It opens a laptop's files to a phone. Foreign code there is a risk without a matching gain |
| Automatic installation of updates | The owner decides. The apps find a package, check it and ask |
