---
name: telnyx-voice
description: Control Telnyx TTS voices and STT engines on active voice calls. Use when making voice calls with specific voices (KokoroTTS, Natural, NaturalHD, AWS Polly, Azure), speaking custom text on a call with a chosen voice, starting/stopping transcription with a specific engine (telnyx, google, deepgram, azure), or listing available voices. Requires an active call via the voice-call plugin.
---

# Telnyx Voice Control

Speak with premium Telnyx voices and control STT engines on active voice calls.

## Quick Reference

```bash
SCRIPT="C:/Users/bot42/.openclaw/workspace/skills/telnyx-voice/scripts/telnyx-voice.js"

# List all available voices
node "$SCRIPT" voices

# Show active calls (get the call_control_id you need)
node "$SCRIPT" calls

# Speak on a call with a premium voice
node "$SCRIPT" speak <call_control_id> "Hello, how are you today?" --voice Telnyx.KokoroTTS.af_nicole

# Start STT transcription
node "$SCRIPT" listen <call_control_id> --engine deepgram --language en

# Stop STT transcription
node "$SCRIPT" stop <call_control_id>
```

## Workflow

1. Initiate a call using the `voice_call` tool (`initiate_call` action)
2. Run `node "$SCRIPT" calls` to get the `providerCallId` (a.k.a. `call_control_id`)
3. Use `speak` to talk with a premium voice instead of the default
4. Use `listen` to start transcription with a specific engine
5. Use `stop` to end transcription

## Available Voices (2,287 total)

Run `node "$SCRIPT" voices` to see all. Filter with `--provider` and `--language`.

| Provider | Count | Best For |
|----------|-------|----------|
| **Telnyx** (KokoroTTS, Natural, NaturalHD) | 268 | Best quality + lowest latency |
| **MiniMax** | 996 | Expressive multilingual |
| **Azure** (Neural, NeuralHD, DragonHD) | 632 | Enterprise-grade |
| **Resemble** | 205 | Emotion-preserving |
| **AWS Polly** | 123 | Reliable, wide language support |
| **Rime** | 63 | Ultra-fast |

### Top Picks

| Voice | Style |
|-------|-------|
| `Telnyx.NaturalHD.luna` | Premium female, expressive |
| `Telnyx.NaturalHD.orion` | Premium male |
| `Telnyx.KokoroTTS.af_heart` | Warm female, fast |
| `Telnyx.KokoroTTS.am_adam` | Clear male, fast |
| `Telnyx.Natural.ember` | Natural female |
| `Telnyx.Natural.storm` | Natural male |
| `Minimax.speech-2.6-turbo.English_expressive_narrator` | Dramatic narration |

## STT Engines

| Engine | Notes |
|--------|-------|
| `telnyx` | Default, Telnyx built-in (free with voice) |
| `google` | Google Cloud Speech |
| `deepgram` | High accuracy, good for noisy environments |
| `azure` | Azure AI Speech, multi-language |

## Environment

Reads `TELNYX_API_KEY` from environment or from `~/.openclaw/openclaw.json` automatically.
