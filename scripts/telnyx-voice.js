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

async function speak(callControlId, text, voice, language) {
  console.log(`Speaking on ${callControlId} with voice="${voice}" lang="${language}"`);
  console.log(`Text: "${text.substring(0, 100)}${text.length > 100 ? "..." : ""}"`);

  const result = await telnyxPost(`/calls/${callControlId}/actions/speak`, {
    command_id: crypto.randomUUID(),
    payload: text,
    voice: voice,
    language: language,
  });

  console.log("OK — speak command sent");
  return result;
}

async function listenStart(callControlId, engine, language) {
  console.log(`Starting transcription on ${callControlId} engine="${engine}" lang="${language}"`);

  const body = {
    command_id: crypto.randomUUID(),
    language: language,
  };

  // Telnyx supports specifying the transcription engine
  if (engine && engine !== "telnyx") {
    body.transcription_engine = engine;
  }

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
        console.error('Usage: telnyx-voice.js speak <call_control_id> "text" [--voice name] [--language en-US]');
        process.exit(1);
      }
      await speak(
        callControlId,
        text,
        flags.voice || "Telnyx.KokoroTTS.af_nicole",
        flags.language || "en-US",
      );
      break;
    }

    case "listen": {
      const callControlId = positional[1];
      if (!callControlId) {
        console.error("Usage: telnyx-voice.js listen <call_control_id> [--engine telnyx|google|deepgram|azure] [--language en]");
        process.exit(1);
      }
      await listenStart(
        callControlId,
        flags.engine || "telnyx",
        flags.language || "en",
      );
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
  speak   <call_control_id> "text" [--voice name] [--language en-US]
  listen  <call_control_id> [--engine telnyx|google|deepgram|azure] [--language en]
  stop    <call_control_id>
  voices  [--provider telnyx|aws|azure|minimax|resemble|rime] [--language en]
  calls   — Show active and recent calls (with call_control_id)

Examples:
  node telnyx-voice.js voices                              — All 2000+ voices
  node telnyx-voice.js voices --provider telnyx            — Telnyx voices only
  node telnyx-voice.js voices --provider telnyx --language en  — English Telnyx voices
  node telnyx-voice.js calls
  node telnyx-voice.js speak v3:abc123 "Hello!" --voice Telnyx.NaturalHD.luna
  node telnyx-voice.js listen v3:abc123 --engine deepgram
  node telnyx-voice.js stop v3:abc123
`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
