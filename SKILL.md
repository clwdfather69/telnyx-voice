---
name: telnyx-voice
description: Control Telnyx TTS voices and STT engines on active voice calls. Use when making voice calls with specific voices (KokoroTTS, Natural, NaturalHD, AWS Polly, Azure, MiniMax, Resemble, Rime — 2,287 voices), speaking custom text with SSML or speed control, starting transcription with a specific engine (Google, Telnyx, Deepgram, Azure) and model, or listing available voices. Requires an active call via the voice-call plugin.
---

# Telnyx Voice Control

Premium TTS (2,287 voices, 6 providers) and STT (4 engines) for active voice calls.

## Quick Reference

```bash
SCRIPT="C:/Users/bot42/.openclaw/workspace/skills/telnyx-voice/scripts/telnyx-voice.js"

# List voices
node "$SCRIPT" voices --provider telnyx --language en

# Show active calls (get the call_control_id)
node "$SCRIPT" calls

# Speak with a premium voice
node "$SCRIPT" speak <call_control_id> "Hello!" --voice Telnyx.NaturalHD.luna

# Speak faster
node "$SCRIPT" speak <call_control_id> "Quick update..." --voice Telnyx.KokoroTTS.af_heart --speed 1.3

# Start transcription with Deepgram nova-3
node "$SCRIPT" listen <call_control_id> --engine Deepgram --model deepgram/nova-3

# Stop transcription
node "$SCRIPT" stop <call_control_id>
```

## TTS — Speak Command

```
speak <call_control_id> "text" [options]
  --voice <id>          Voice ID (default: Telnyx.KokoroTTS.af_heart)
  --language <code>     Language code (default: en-US)
  --speed <0.1-2.0>     Speech speed (Telnyx voices only, default: 1.0)
  --ssml                Treat payload as SSML markup
  --stop <current|all>  Stop current audio before speaking
```

### Available Voices (2,287 total)

Run `node "$SCRIPT" voices` for full list. Filter: `--provider telnyx` and `--language en`.

| Provider | Count | Best For |
|----------|-------|----------|
| **Telnyx** KokoroTTS / Natural / NaturalHD | 268 | Best quality + lowest latency |
| **MiniMax** | 996 | Expressive multilingual |
| **Azure** Neural / NeuralHD / DragonHD | 632 | Enterprise-grade |
| **Resemble** | 205 | Emotion-preserving (Chatterbox) |
| **AWS Polly** Standard / Neural | 123 | Reliable, wide language |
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

## STT — Listen Command

```
listen <call_control_id> [options]
  --engine <name>       Google | Telnyx | Deepgram | Azure (default: Telnyx)
  --language <code>     Language (default: en)
  --model <name>        STT model (engine-specific)
  --tracks <leg>        inbound | outbound | both (default: inbound)
  --interim true        Enable interim/partial results (Google only)
  --keywords w1,w2      Boost specific keywords (Deepgram only)
```

### STT Engines + Models

| Engine | Models | Notes |
|--------|--------|-------|
| **Telnyx** | `openai/whisper-tiny` (default), `openai/whisper-large-v3-turbo` | In-house, low latency |
| **Deepgram** | `deepgram/nova-2`, `deepgram/nova-3` | High accuracy, keyword boosting |
| **Google** | `phone_call`, `latest_long`, `latest_short`, `command_and_search`, `video`, `medical_conversation` | Interim results, speaker diarization |
| **Azure** | (default) | 60+ languages, multi-accent |

### STT Examples

```bash
# Best accuracy (Deepgram nova-3)
node "$SCRIPT" listen <id> --engine Deepgram --model deepgram/nova-3

# Best for phone calls (Google phone_call model)
node "$SCRIPT" listen <id> --engine Google --model phone_call --interim true

# Whisper large (best Telnyx model)
node "$SCRIPT" listen <id> --engine Telnyx --model openai/whisper-large-v3-turbo

# Both sides of conversation
node "$SCRIPT" listen <id> --engine Deepgram --tracks both
```

## Environment

Reads `TELNYX_API_KEY` from environment or `~/.openclaw/openclaw.json` automatically.
