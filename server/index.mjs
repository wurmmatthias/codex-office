import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const builtClient = join(root, 'dist', 'codex-office', 'browser');
const port = Number(process.env.CODEX_OFFICE_PORT ?? 4600);
const host = '127.0.0.1';
const agents = new Map();
const eventClients = new Set();
const demoTimers = new Set();

const statusAction = {
  idle: 'Bereit für den nächsten Task',
  working: 'Verarbeitet den aktuellen Auftrag',
  waiting: 'Benötigt eine Freigabe oder Eingabe',
  completed: 'Task erfolgreich abgeschlossen',
  failed: 'Task mit einem Fehler beendet',
};

function snapshot() {
  return [...agents.values()].sort((a, b) => a.deskIndex - b.deskIndex);
}

function sendSnapshot(response) {
  response.write(`event: snapshot\ndata: ${JSON.stringify(snapshot())}\n\n`);
}

function broadcast() {
  for (const client of eventClients) sendSnapshot(client);
}

function addActivity(agent, label, detail) {
  agent.activities.unshift({ at: new Date().toISOString(), label, detail: safeText(detail, 180) || undefined });
  agent.activities = agent.activities.slice(0, 16);
  agent.updatedAt = new Date().toISOString();
}

function safeText(value, maxLength = 240) {
  if (value === undefined || value === null) return '';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text
    .replace(/sk-[a-zA-Z0-9_-]{12,}/g, '[API key verborgen]')
    .replace(/(bearer\s+)[a-zA-Z0-9._-]+/gi, '$1[Token verborgen]')
    .replace(/("?(?:password|token|secret|api_key)"?\s*[:=]\s*)[^,\s}]+/gi, '$1[verborgen]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function getAgent(payload) {
  const id = String(payload.session_id ?? payload.sessionId ?? `session-${Date.now()}`);
  let agent = agents.get(id);
  if (!agent) {
    const usedDesks = new Set([...agents.values()].filter((item) => item.source !== 'demo').map((item) => item.deskIndex));
    const deskIndex = usedDesks.has(0) ? 1 : 0;
    const now = new Date().toISOString();
    agent = {
      id,
      name: `Codex Agent ${deskIndex + 1}`,
      avatar: deskIndex === 0 ? 'woman' : 'man',
      deskIndex,
      source: 'codex-hook',
      status: 'idle',
      task: 'Bereit für den nächsten Task',
      currentAction: statusAction.idle,
      cwd: safeText(payload.cwd, 280),
      startedAt: undefined,
      updatedAt: now,
      activities: [],
    };
    agents.set(id, agent);
  }
  return agent;
}

function toolSummary(payload) {
  const input = payload.tool_input ?? payload.toolInput ?? {};
  if (typeof input === 'string') return safeText(input, 150);
  return safeText(input.command ?? input.file_path ?? input.path ?? input.query ?? input, 150);
}

function handleHook(payload) {
  const event = String(payload.hook_event_name ?? payload.event ?? 'Unknown');
  const agent = getAgent(payload);
  agent.cwd = safeText(payload.cwd ?? agent.cwd, 280);

  switch (event) {
    case 'SessionStart':
      agent.status = 'idle';
      agent.currentAction = statusAction.idle;
      addActivity(agent, 'Codex Session geöffnet', safeText(payload.source ?? payload.matcher, 80));
      break;
    case 'UserPromptSubmit': {
      const prompt = safeText(payload.prompt ?? payload.user_prompt ?? payload.input, 360);
      agent.status = 'working';
      agent.task = prompt || 'Neuer Codex Task';
      agent.currentAction = 'Analysiert den Auftrag';
      agent.startedAt = new Date().toISOString();
      addActivity(agent, 'Task gestartet', prompt);
      break;
    }
    case 'PreToolUse': {
      const tool = safeText(payload.tool_name ?? payload.toolName ?? 'Werkzeug', 80);
      agent.status = 'working';
      agent.currentAction = `${tool} wird ausgeführt`;
      addActivity(agent, `${tool} gestartet`, toolSummary(payload));
      break;
    }
    case 'PostToolUse': {
      const tool = safeText(payload.tool_name ?? payload.toolName ?? 'Werkzeug', 80);
      agent.status = 'working';
      agent.currentAction = `${tool} abgeschlossen`;
      addActivity(agent, `${tool} abgeschlossen`);
      break;
    }
    case 'PermissionRequest':
      agent.status = 'waiting';
      agent.currentAction = statusAction.waiting;
      addActivity(agent, 'Wartet auf Freigabe', safeText(payload.tool_name, 80));
      break;
    case 'Stop':
      agent.status = payload.error ? 'failed' : 'completed';
      agent.currentAction = statusAction[agent.status];
      addActivity(agent, agent.status === 'failed' ? 'Task fehlgeschlagen' : 'Task abgeschlossen');
      setTimeout(() => {
        if (agents.get(agent.id)?.status === agent.status) {
          agent.status = 'idle';
          agent.currentAction = statusAction.idle;
          agent.startedAt = undefined;
          broadcast();
        }
      }, 6500);
      break;
    case 'SessionEnd':
      addActivity(agent, 'Codex Session geschlossen');
      setTimeout(() => {
        agents.delete(agent.id);
        broadcast();
      }, 1500);
      break;
    default:
      addActivity(agent, event);
  }
  broadcast();
}

function clearDemo() {
  for (const timer of demoTimers) clearInterval(timer);
  demoTimers.clear();
  for (const [id, agent] of agents) if (agent.source === 'demo') agents.delete(id);
  broadcast();
}

function demoAgent(id, name, avatar, deskIndex) {
  const now = new Date().toISOString();
  return {
    id,
    name,
    avatar,
    deskIndex,
    source: 'demo',
    status: 'idle',
    task: 'Bereit für den nächsten Task',
    currentAction: statusAction.idle,
    cwd: 'C:\\projects\\codex-office',
    startedAt: undefined,
    updatedAt: now,
    activities: [{ at: now, label: 'Codex Session geöffnet' }],
  };
}

function startDemo() {
  clearDemo();
  const first = demoAgent('demo-ada', 'Ada', 'woman', 0);
  const second = demoAgent('demo-linus', 'Linus', 'man', 1);
  agents.set(first.id, first);
  agents.set(second.id, second);

  const phases = [
    () => {
      first.status = 'working'; first.task = 'Dashboard-Komponente implementieren'; first.currentAction = 'Analysiert die Angular-Struktur'; first.startedAt = new Date().toISOString();
      addActivity(first, 'Task gestartet', first.task);
    },
    () => {
      first.currentAction = 'Bearbeitet office-scene.component.ts';
      addActivity(first, 'Dateiänderung', 'office-scene.component.ts');
    },
    () => {
      second.status = 'working'; second.task = 'Tests und Dokumentation ergänzen'; second.currentAction = 'Prüft die vorhandenen Dateien'; second.startedAt = new Date().toISOString();
      addActivity(second, 'Task gestartet', second.task);
    },
    () => {
      first.status = 'waiting'; first.currentAction = statusAction.waiting;
      addActivity(first, 'Wartet auf Freigabe', 'Build-Befehl ausführen');
    },
    () => {
      first.status = 'completed'; first.currentAction = statusAction.completed;
      second.currentAction = 'Führt den Angular Build aus';
      addActivity(first, 'Task abgeschlossen'); addActivity(second, 'Build gestartet');
    },
    () => {
      first.status = 'idle'; first.currentAction = statusAction.idle; first.startedAt = undefined;
      second.status = 'completed'; second.currentAction = statusAction.completed;
      addActivity(second, 'Task abgeschlossen');
    },
    () => {
      second.status = 'idle'; second.currentAction = statusAction.idle; second.startedAt = undefined;
    },
  ];
  let phase = 0;
  broadcast();
  const timer = setInterval(() => {
    phases[phase % phases.length]();
    phase += 1;
    broadcast();
  }, 4200);
  demoTimers.add(timer);
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error('Request body too large');
  }
  return body ? JSON.parse(body) : {};
}

function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

function serveClient(request, response) {
  if (!existsSync(builtClient)) {
    json(response, 404, { error: 'Frontend not built. Run npm run build or npm run dev.' });
    return;
  }
  const urlPath = decodeURIComponent(new URL(request.url, `http://${host}`).pathname);
  const relative = urlPath === '/' ? 'index.html' : normalize(urlPath).replace(/^[/\\]+/, '');
  let file = join(builtClient, relative);
  if (!file.startsWith(builtClient) || !existsSync(file) || statSync(file).isDirectory()) file = join(builtClient, 'index.html');
  response.writeHead(200, { 'Content-Type': mimeTypes[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, `http://${host}`).pathname;
  try {
    if (request.method === 'GET' && pathname === '/api/health') return json(response, 200, { ok: true });
    if (request.method === 'GET' && pathname === '/api/agents') return json(response, 200, snapshot());
    if (request.method === 'GET' && pathname === '/api/events') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      eventClients.add(response);
      sendSnapshot(response);
      request.on('close', () => eventClients.delete(response));
      return;
    }
    if (request.method === 'POST' && pathname === '/api/hooks') {
      handleHook(await readJson(request));
      return json(response, 202, { accepted: true });
    }
    if (request.method === 'POST' && pathname === '/api/demo/start') {
      startDemo();
      return json(response, 200, { started: true });
    }
    if (request.method === 'POST' && pathname === '/api/demo/stop') {
      clearDemo();
      return json(response, 200, { stopped: true });
    }
    if (pathname.startsWith('/api/')) return json(response, 404, { error: 'Not found' });
    serveClient(request, response);
  } catch (error) {
    console.error(error);
    json(response, 400, { error: 'Invalid request' });
  }
});

const heartbeat = setInterval(() => {
  for (const client of eventClients) client.write(': heartbeat\n\n');
}, 20_000);

server.listen(port, host, () => {
  console.log(`Codex Office läuft auf http://${host}:${port}`);
});

function shutdown() {
  clearInterval(heartbeat);
  clearDemo();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
