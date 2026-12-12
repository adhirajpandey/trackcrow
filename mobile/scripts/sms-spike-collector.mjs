// Diagnostic endpoint for step 0. Accepts metadata only; no SMS import or credentials.
import { createServer } from 'node:http';

const host = process.argv[2] ?? '127.0.0.1';
const port = Number(process.argv[3] ?? 8093);
const allowed = new Set(['eventId', 'sender', 'receivedAt', 'parts', 'characters', 'multipartMatches', 'credentialReadable']);

createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/events') {
    response.writeHead(404).end();
    return;
  }
  let raw = '';
  try {
    for await (const chunk of request) {
      raw += chunk.toString();
      if (raw.length > 2048) { response.writeHead(413).end(); return; }
    }
    const metadata = JSON.parse(raw);
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)
      || Object.keys(metadata).some((key) => !allowed.has(key))
      || typeof metadata.eventId !== 'string' || metadata.eventId.length > 100
      || !['KOTAKB', 'HDFCBK', 'test'].includes(metadata.sender)
      || !['receivedAt', 'parts', 'characters'].every((key) => Number.isSafeInteger(metadata[key]) && metadata[key] >= 0)
      || typeof metadata.multipartMatches !== 'boolean' || typeof metadata.credentialReadable !== 'boolean') {
      response.writeHead(400).end();
      return;
    }
    console.log(JSON.stringify({ event: 'metadata-upload', ...metadata }));
    response.writeHead(204).end();
  } catch {
    response.writeHead(400).end();
  }
}).listen(port, host, () => console.log(`SMS spike collector listening on http://${host}:${port}/events`));
