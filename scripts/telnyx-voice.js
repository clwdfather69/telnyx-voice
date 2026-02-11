#!/usr/bin/env node
/**
 * Telnyx Voice Control — speak with any voice, manage STT on active calls.
 *
 * Usage:
 *   node telnyx-voice.js speak   <call_control_id> "Hello world" [--voice Telnyx.KokoroTTS.af] [--language en-US]
 *   node telnyx-voice.js listen  <call_control_id> [--engine telnyx] [--language en]
 *   node telnyx-voice.js stop    <call_control_id>
 *   node telnyx-voice.js voices
 *   node telnyx-voice.js calls
 *
 * Environment:
 *   TELNYX_API_KEY — Telnyx API v2 key (falls back to openclaw.json)
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

function getApiKey() {
  if (process.env.TELNYX_API_KEY) return process.env.TELNYX_API_KEY;

  // Fall back to openclaw.json
  const configPaths = [
    path.join(process.env.HOME || process.env.USERPROFILE || "", ".openclaw", "openclaw.json"),
  ];
  for (const p of configPaths) {
    try {
      const cfg = JSON.parse(fs.readFileSync(p, "utf-8"));
      const key =
        cfg.plugins?.entries?.["voice-call"]?.config?.telnyx?.apiKey ||
        cfg.env?.TELNYX_API_KEY;
      if (key) return key;
    } catch {}
  }
  return null;
}

const API_KEY = getApiKey();
const BASE = "https://api.telnyx.com/v2";

// ---------------------------------------------------------------------------
// API helpers
// ---------------------------------------------------------------------------

async function telnyxPost(endpoint, body) {
  if (!API_KEY) {
    console.error("Error: TELNYX_API_KEY not found in env or openclaw.json");
    process.exit(1);
  }
  const res = await fetch(`${BASE}${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Telnyx API ${res.status}: ${text}`);
    process.exit(1);
  }
  return text ? JSON.parse(text) : {};
}

async function telnyxGet(endpoint) {
  if (!API_KEY) {
    console.error("Error: TELNYX_API_KEY not found in env or openclaw.json");
    process.exit(1);
  }
  const res = await fetch(`${BASE}${endpoint}`, {
    headers: { Authorization: `Bearer ${API_KEY}` },
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Telnyx API ${res.status}: ${text}`);
    process.exit(1);
  }
  return text ? JSON.parse(text) : {};
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

async function speak(callControlId, text, flags) {
  const voice = flags.voice || "Telnyx.KokoroTTS.af_heart";
  const language = flags.language || "en-US";
  const payloadType = flags.ssml ? "ssml" : "text";
  const speed = flags.speed ? parseFloat(flags.speed) : undefined;

  console.log(`Speaking on ${callControlId}`);
  console.log(`  voice:    ${voice}`);
  console.log(`  language: ${language}`);
  console.log(`  type:     ${payloadType}`);
  if (speed) console.log(`  speed:    ${speed}`);
  console.log(`  text:     "${text.substring(0, 100)}${text.length > 100 ? "..." : ""}"`);

  const body = {
    command_id: crypto.randomUUID(),
    payload: text,
    voice: voice,
    language: language,
    payload_type: payloadType,
    service_level: "premium",
  };

  // Telnyx voice_settings for speed control
  if (speed) {
    body.voice_settings = { voice_speed: speed };
  }

  // Stop current audio first if requested
  if (flags.stop) {
    body.stop = flags.stop; // "current" or "all"
  }

  const result = await telnyxPost(`/calls/${callControlId}/actions/speak`, body);
  console.log("OK — speak command sent");
  return result;
}

async function listenStart(callControlId, flags) {
  const engine = (flags.engine || "Telnyx").charAt(0).toUpperCase() + (flags.engine || "Telnyx").slice(1);
  const language = flags.language || "en";
  const model = flags.model || undefined;
  const tracks = flags.tracks || "inbound";
  const interim = flags.interim === "true" || flags.interim === true;

  console.log(`Starting transcription on ${callControlId}`);
  console.log(`  engine:  ${engine}`);
  console.log(`  language: ${language}`);
  console.log(`  tracks:  ${tracks}`);
  if (model) console.log(`  model:   ${model}`);
  if (interim) console.log(`  interim: enabled`);

  const body = {
    command_id: crypto.randomUUID(),
    transcription_engine: engine,
    transcription_tracks: tracks,
  };

  // Engine-specific config
  const engineConfig = { language };

  if (engine === "Google" && interim) {
    engineConfig.interim_results = true;
  }

  if (model) {
    engineConfig.transcription_model = model;
  }

  // Deepgram keyword boosting
  if (flags.keywords) {
    engineConfig.keywords_boosting = {};
    for (const kw of flags.keywords.split(",")) {
      engineConfig.keywords_boosting[kw.trim()] = 5;
    }
  }

  body.transcription_engine_config = engineConfig;

  const result = await telnyxPost(
    `/calls/${callControlId}/actions/transcription_start`,
    body,
  );

  console.log("OK — transcription started");
  return result;
}

async function listenStop(callControlId) {
  console.log(`Stopping transcription on ${callControlId}`);

  const result = await telnyxPost(
    `/calls/${callControlId}/actions/transcription_stop`,
    { command_id: crypto.randomUUID() },
  );

  console.log("OK — transcription stopped");
  return result;
}

async function listVoices(filterProvider, filterLang) {
  console.log("\nFetching voices from Telnyx API...\n");

  const data = await telnyxGet("/text-to-speech/voices");
  const voices = data.voices || [];

  // Group by provider
  const byProvider = {};
  for (const v of voices) {
    const p = (v.provider || "unknown").toUpperCase();
    if (filterProvider && p !== filterProvider.toUpperCase()) continue;
    if (filterLang && v.language && !v.language.startsWith(filterLang)) continue;
    if (!byProvider[p]) byProvider[p] = [];
    byProvider[p].push(v);
  }

  // Deduplicate by voice id within each provider
  for (const p of Object.keys(byProvider)) {
    const seen = new Set();
    byProvider[p] = byProvider[p].filter((v) => {
      if (seen.has(v.id)) return false;
      seen.add(v.id);
      return true;
    });
  }

  let total = 0;
  for (const [provider, pvs] of Object.entries(byProvider).sort()) {
    total += pvs.length;
    console.log(`=== ${provider} === (${pvs.length} voices)`);
    for (const v of pvs.sort((a, b) => a.id.localeCompare(b.id))) {
      const gender = v.gender || "?";
      const lang = v.language || "?";
      console.log(`  ${v.id}  (${v.name}, ${gender}, ${lang})`);
    }
    console.log();
  }

  console.log(`Total: ${total} voices`);
  if (!filterProvider && !filterLang) {
    console.log("\nFilter with: --provider telnyx  or  --language en");
  }
  console.log("Use with: node telnyx-voice.js speak <id> \"text\" --voice <voice-id>");
}

async function listActiveCalls() {
  // Read from OpenClaw call logs
  const logPath = path.join(
    process.env.HOME || process.env.USERPROFILE || "",
    ".openclaw",
    "voice-calls",
    "calls.jsonl",
  );

  if (!fs.existsSync(logPath)) {
    console.log("No call logs found at", logPath);
    return;
  }

  const lines = fs.readFileSync(logPath, "utf-8").trim().split("\n").filter(Boolean);

  // Get the last state per callId
  const callMap = new Map();
  for (const line of lines) {
    try {
      const call = JSON.parse(line);
      callMap.set(call.callId, call);
    } catch {}
  }

  const terminal = new Set([
    "completed",
    "failed",
    "error",
    "hangup-bot",
    "hangup-user",
    "busy",
    "no-answer",
    "voicemail",
    "timeout",
  ]);

  console.log("\nCall Records:\n");

  let hasActive = false;
  for (const [id, call] of callMap) {
    const active = !terminal.has(call.state);
    if (active) hasActive = true;

    const status = active ? "ACTIVE" : "ended";
    const provId = call.providerCallId || "n/a";

    console.log(
      `  [${status}] ${call.direction} ${call.from} -> ${call.to}`,
    );
    console.log(`    callId:         ${id}`);
    console.log(`    providerCallId: ${provId}`);
    console.log(`    state:          ${call.state}`);
    console.log(`    started:        ${new Date(call.startedAt).toLocaleString()}`);
    if (call.endedAt) {
      console.log(`    ended:          ${new Date(call.endedAt).toLocaleString()}`);
    }
    console.log();
  }

  if (!hasActive) {
    console.log("  No active calls. Start a call first with the voice-call plugin.");
  }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(args) {
  const flags = {};
  const positional = [];

  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      const key = args[i].slice(2);
      flags[key] = args[i + 1] || true;
      i++;
    } else {
      positional.push(args[i]);
    }
  }

  return { flags, positional };
}

async function main() {
  const { flags, positional } = parseArgs(process.argv.slice(2));
  const command = positional[0];

  switch (command) {
    case "speak": {
      const callControlId = positional[1];
      const text = positional[2];
      if (!callControlId || !text) {
        console.error('Usage: telnyx-voice.js speak <call_control_id> "text" [--voice name] [--language en-US] [--speed 1.0] [--ssml] [--stop current|all]');
        process.exit(1);
      }
      await speak(callControlId, text, flags);
      break;
    }

    case "listen": {
      const callControlId = positional[1];
      if (!callControlId) {
        console.error("Usage: telnyx-voice.js listen <call_control_id> [--engine Google|Telnyx|Deepgram|Azure] [--language en] [--model name] [--tracks inbound|outbound|both] [--interim true] [--keywords word1,word2]");
        process.exit(1);
      }
      await listenStart(callControlId, flags);
      break;
    }

    case "stop": {
      const callControlId = positional[1];
      if (!callControlId) {
        console.error("Usage: telnyx-voice.js stop <call_control_id>");
        process.exit(1);
      }
      await listenStop(callControlId);
      break;
    }

    case "voices":
      await listVoices(flags.provider, flags.language);
      break;

    case "calls":
      await listActiveCalls();
      break;

    default:
      console.log(`
Telnyx Voice Control — speak with premium voices, manage STT on active calls.

Commands:
  speak   <call_control_id> "text" [options]
            --voice <name>       Voice ID (default: Telnyx.KokoroTTS.af_heart)
            --language <code>    Language (default: en-US)
            --speed <0.1-2.0>    Speech speed (Telnyx voices only)
            --ssml               Treat text as SSML markup
            --stop <current|all> Stop current audio before speaking

  listen  <call_control_id> [options]
            --engine <name>      Google (default) | Telnyx | Deepgram | Azure
            --language <code>    Language (default: en)
            --model <name>       STT model (engine-specific, see below)
            --tracks <leg>       inbound | outbound | both (default: inbound)
            --interim true       Enable interim results (Google only)
            --keywords w1,w2     Boost keywords (Deepgram only)

  stop    <call_control_id>
  voices  [--provider name] [--language code]
  calls

STT Models:
  Telnyx:   openai/whisper-tiny (default), openai/whisper-large-v3-turbo
  Deepgram: deepgram/nova-2, deepgram/nova-3
  Google:   phone_call, latest_long, latest_short, command_and_search, video, medical_conversation

Examples:
  node telnyx-voice.js voices --provider telnyx --language en
  node telnyx-voice.js speak v3:abc "Hello!" --voice Telnyx.NaturalHD.luna --speed 1.2
  node telnyx-voice.js listen v3:abc --engine Deepgram --model deepgram/nova-3
  node telnyx-voice.js listen v3:abc --engine Google --interim true
  node telnyx-voice.js listen v3:abc --engine Telnyx --model openai/whisper-large-v3-turbo
`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
