const express = require('express');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const PORT = 5002;
const CONFIG_PATH = path.join(__dirname, 'bot-config.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// ── Config persistence ──────────────────────────────────────────────────────

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return { botPath: null };
  }
}

function writeConfig(config) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

// ── Bot path helpers ────────────────────────────────────────────────────────

// Candidate relative paths to search for the bot, checked in order
const CANDIDATE_RELATIVE_PATHS = [
  '../discord-image-dashboard-bot',
  '../../discord-image-dashboard-bot',
  '../bot',
  '../../bot',
];

function resolveBotPath(p) {
  // Absolute paths pass through; relative paths resolve from __dirname
  return path.isAbsolute(p) ? p : path.resolve(__dirname, p);
}

function isBotDir(absPath) {
  try {
    return fs.existsSync(path.join(absPath, 'package.json'));
  } catch {
    return false;
  }
}

function discoverBotPath() {
  for (const rel of CANDIDATE_RELATIVE_PATHS) {
    const abs = path.resolve(__dirname, rel);
    if (isBotDir(abs)) return rel; // return the relative path
  }
  return null;
}

// ── Bot process management ──────────────────────────────────────────────────

let botProcess = null;
let botStartedAt = null;

function isBotRunning() {
  if (!botProcess) return false;
  // exitCode is null while still running
  return botProcess.exitCode === null;
}

function startBot(botPath) {
  if (isBotRunning()) {
    return { success: false, error: 'Bot is already running' };
  }

  const absPath = resolveBotPath(botPath);
  if (!absPath || !isBotDir(absPath)) {
    return { success: false, error: `Bot directory not found: ${botPath}` };
  }

  botStartedAt = Date.now();
  botProcess = spawn('npm', ['start'], {
    cwd: absPath,
    detached: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  botProcess.stdout.on('data', (d) => process.stdout.write(`[bot] ${d}`));
  botProcess.stderr.on('data', (d) => process.stderr.write(`[bot] ${d}`));

  botProcess.on('exit', (code) => {
    console.log(`[control] Bot process exited with code ${code}`);
    botProcess = null;
    botStartedAt = null;
  });

  return { success: true, pid: botProcess.pid };
}

function stopBot() {
  if (!isBotRunning()) {
    return { success: false, error: 'Bot is not running' };
  }
  botProcess.kill('SIGTERM');
  return { success: true };
}

// ── Express app ─────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());
app.use(express.static(PUBLIC_DIR));

// Config endpoints
app.get('/api/control/config', (_req, res) => {
  res.json({ success: true, data: readConfig() });
});

app.post('/api/control/config', (req, res) => {
  const { botPath } = req.body;
  if (typeof botPath !== 'string' || !botPath.trim()) {
    return res.status(400).json({ success: false, error: 'botPath is required' });
  }
  const trimmed = botPath.trim();
  const abs = resolveBotPath(trimmed);
  if (!isBotDir(abs)) {
    return res.status(400).json({ success: false, error: `Bot directory not found at: ${trimmed}` });
  }
  // Prefer storing relative paths; only keep absolute if it can't be made relative
  let toStore = trimmed;
  try {
    const rel = path.relative(__dirname, abs);
    if (!rel.startsWith('..') || rel.split(path.sep).length <= 3) {
      toStore = rel.startsWith('/') ? trimmed : rel;
    }
  } catch { /* keep trimmed */ }
  writeConfig({ botPath: toStore });
  res.json({ success: true, data: { botPath: toStore } });
});

// Auto-discover bot directory
app.get('/api/control/bot/discover', (_req, res) => {
  const config = readConfig();
  // If already configured and valid, return it
  if (config.botPath) {
    const abs = resolveBotPath(config.botPath);
    if (isBotDir(abs)) {
      return res.json({ success: true, data: { found: true, relativePath: config.botPath, alreadyConfigured: true } });
    }
  }
  // Try to discover
  const rel = discoverBotPath();
  if (rel) {
    return res.json({ success: true, data: { found: true, relativePath: rel, alreadyConfigured: false } });
  }
  res.json({ success: true, data: { found: false, relativePath: null, alreadyConfigured: false } });
});

// Bot status
app.get('/api/control/bot/status', (_req, res) => {
  const running = isBotRunning();
  res.json({
    success: true,
    data: {
      running,
      pid: running ? botProcess.pid : null,
      startedAt: running ? botStartedAt : null,
    },
  });
});

// Rescan (proxy to bot API)
app.post('/api/control/bot/rescan', async (_req, res) => {
  if (!isBotRunning()) {
    return res.status(400).json({ success: false, error: 'Bot is not running' });
  }
  try {
    const fetch = require('node-fetch');
    const botPort = 5001;
    const r = await fetch(`http://localhost:${botPort}/api/bot/rescan`, { method: 'POST' });
    const json = await r.json();
    res.json(json);
  } catch (err) {
    res.status(500).json({ success: false, error: `Could not reach bot API: ${err.message}` });
  }
});

// Start bot
app.post('/api/control/bot/start', (req, res) => {
  const config = readConfig();
  const botPath = req.body.botPath || config.botPath;

  if (!botPath) {
    return res.status(400).json({ success: false, error: 'Bot path not configured' });
  }

  // Save if a new path was provided in the request body
  if (req.body.botPath && req.body.botPath !== config.botPath) {
    const abs = resolveBotPath(req.body.botPath);
    let toStore = req.body.botPath;
    try {
      const rel = path.relative(__dirname, abs);
      if (!rel.startsWith('/')) toStore = rel;
    } catch { /* keep as-is */ }
    writeConfig({ botPath: toStore });
  }

  const result = startBot(botPath);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }
  res.json({ success: true, data: { pid: result.pid } });
});

// Stop bot
app.post('/api/control/bot/stop', (_req, res) => {
  const result = stopBot();
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`[control] Dashboard server running on http://localhost:${PORT}`);
});
