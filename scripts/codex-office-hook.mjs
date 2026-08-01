let input = '';
for await (const chunk of process.stdin) input += chunk;

try {
  const payload = input ? JSON.parse(input) : {};
  const port = process.env.CODEX_OFFICE_PORT ?? '4600';
  await fetch(`http://127.0.0.1:${port}/api/hooks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(800),
  });
} catch {
  // Codex must keep working even when the local Office server is not running.
}

process.stdout.write('{}');
