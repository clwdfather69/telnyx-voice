# telnyx-voice

OpenClaw skill for premium TTS and STT on voice calls via Telnyx Call Control API.

**2,287 voices** across 6 providers. **4 STT engines** with model selection. Zero extra API keys — runs on your existing Telnyx account.

## Why

OpenClaw's built-in voice-call plugin defaults to Telnyx's basic `"female"` voice and doesn't expose engine/model selection for transcription. This skill calls the Telnyx Call Control API directly, giving you access to everything Telnyx offers.

## Install

Drop the `telnyx-voice/` folder into your OpenClaw workspace skills directory:

```
~/.openclaw/workspace/skills/telnyx-voice/
```

OpenClaw picks it up automatically — no restart needed.

**Requires:** An active [Telnyx](https://telnyx.com) account with a Call Control connection and the `voice-call` plugin enabled in OpenClaw.

## TTS — 2,287 Voices

Speak on active calls with any voice from 6 providers:

| Provider | Voices | Highlights |
|----------|--------|------------|
| **Telnyx** KokoroTTS | 27 | Fast, low-latency, natural |
| **Telnyx** Natural | 150+ | Wide selection, good quality |
| **Telnyx** NaturalHD | 19 | Premium, expressive, human-like |
| **MiniMax** | 996 | Expressive multilingual |
| **Azure** Neural/HD | 632 | Enterprise-grade, 90+ languages |
| **Resemble** | 205 | Emotion-preserving |
| **AWS Polly** | 123 | Reliable, standard + neural |
| **Rime** | 63 | Ultra-fast |

```bash
# Browse voices
node telnyx-voice.js voices --provider telnyx --language en

# Speak on a call
node telnyx-voice.js speak <call_control_id> "Hello, how can I help?" \
  --voice Telnyx.NaturalHD.luna

# Speed control (Telnyx voices)
node telnyx-voice.js speak <call_control_id> "Quick update for you" \
  --voice Telnyx.KokoroTTS.af_heart --speed 1.3

# SSML markup
node telnyx-voice.js speak <call_control_id> \
  '<speak><prosody rate="slow">Take your time.</prosody></speak>' --ssml
```

### TTS Options

| Flag | Description | Default |
|------|-------------|---------|
| `--voice` | Voice ID (`Provider.Engine.Name`) | `Telnyx.KokoroTTS.af_heart` |
| `--language` | Language code | `en-US` |
| `--speed` | Speech rate 0.1–2.0 (Telnyx only) | 1.0 |
| `--ssml` | Parse payload as SSML | off |
| `--stop` | `current` or `all` — stop queued audio first | — |

## STT — 4 Engines

Start real-time transcription on active calls with engine and model selection:

| Engine | Models | Best For |
|--------|--------|----------|
| **Telnyx** | `openai/whisper-tiny`, `openai/whisper-large-v3-turbo` | Low latency, general |
| **Deepgram** | `deepgram/nova-2`, `deepgram/nova-3` | Accuracy, keyword boosting |
| **Google** | `phone_call`, `latest_long`, `command_and_search`, `video`, `medical_conversation` | Interim results, diarization |
| **Azure** | default | 60+ languages, accents |

```bash
# Deepgram nova-3 (best accuracy)
node telnyx-voice.js listen <call_control_id> --engine Deepgram --model deepgram/nova-3

# Whisper large (best Telnyx model)
node telnyx-voice.js listen <call_control_id> --engine Telnyx --model openai/whisper-large-v3-turbo

# Google with real-time partial results
node telnyx-voice.js listen <call_control_id> --engine Google --model phone_call --interim true

# Transcribe both sides
node telnyx-voice.js listen <call_control_id> --engine Deepgram --tracks both

# Boost keywords
node telnyx-voice.js listen <call_control_id> --engine Deepgram --keywords "openclaw,telnyx,agent"

# Stop transcription
node telnyx-voice.js stop <call_control_id>
```

### STT Options

| Flag | Description | Default |
|------|-------------|---------|
| `--engine` | `Google`, `Telnyx`, `Deepgram`, `Azure` | `Telnyx` |
| `--language` | Language code | `en` |
| `--model` | Engine-specific model name | engine default |
| `--tracks` | `inbound`, `outbound`, `both` | `inbound` |
| `--interim` | Enable partial results (Google) | off |
| `--keywords` | Comma-separated boost words (Deepgram) | — |

## Usage

```bash
# 1. List active calls to get the call_control_id
node telnyx-voice.js calls

# 2. Speak
node telnyx-voice.js speak v3:abc123 "Hello!" --voice Telnyx.NaturalHD.luna

# 3. Listen
node telnyx-voice.js listen v3:abc123 --engine Deepgram --model deepgram/nova-3

# 4. Stop listening
node telnyx-voice.js stop v3:abc123
```

## Configuration

The script reads your Telnyx API key automatically from:

1. `TELNYX_API_KEY` environment variable
2. `~/.openclaw/openclaw.json` → `plugins.entries.voice-call.config.telnyx.apiKey`

No configuration file needed for the skill itself.

## License

MIT
