import { createServer } from 'node:http';

const host = process.env.MOCK_BSC_RPC_HOST ?? '127.0.0.1';
const port = Number(process.env.MOCK_BSC_RPC_PORT ?? '55525');

function abiString(value) {
  const hex = Buffer.from(value, 'utf8').toString('hex');
  const padded = hex.padEnd(Math.ceil(hex.length / 64) * 64, '0');
  const length = (hex.length / 2).toString(16).padStart(64, '0');
  return `0x${(32).toString(16).padStart(64, '0')}${length}${padded}`;
}

function rpcCallResult(data) {
  if (data.startsWith('0x06fdde03')) return abiString('Chainlink');
  if (data.startsWith('0x95d89b41')) return abiString('LINK');
  if (data.startsWith('0x313ce567')) return `0x${(18).toString(16).padStart(64, '0')}`;
  return `0x${'0'.repeat(64)}`;
}

const server = createServer((request, response) => {
  const url = request.url ?? '/';

  if (request.method === 'GET') {
    if (url === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: true }));
      return;
    }

    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'not found' }));
    return;
  }

  let body = '';
  request.on('data', (chunk) => {
    body += chunk.toString();
  });
  request.on('end', () => {
    let payload = {};
    try {
      payload = JSON.parse(body);
    } catch {
      response.writeHead(400, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700 } }));
      return;
    }

    const method = typeof payload.method === 'string' ? payload.method : '';
    const params = Array.isArray(payload.params) ? payload.params : [];
    const call = params[0] ?? {};
    const data = typeof call.data === 'string' ? call.data : '';
    const result =
      method === 'eth_chainId'
        ? '0x38'
        : method === 'eth_call'
          ? rpcCallResult(data)
          : `0x${'0'.repeat(64)}`;

    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ jsonrpc: '2.0', id: payload.id ?? 1, result }));
  });
});

server.listen(port, host, () => {
  console.log(`mock BSC RPC listening on http://${host}:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
