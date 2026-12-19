import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { verifyAccessToken } from '@hms/shared';
import { createGatewayApp } from './app.js';

const PORT = Number(process.env.GATEWAY_PORT || 8080);

interface TenantSocket {
  ws: WebSocket;
  tenantId: string;
}

const clients = new Set<TenantSocket>();

function broadcastToTenant(tenantId: string, event: unknown): void {
  const payload = JSON.stringify(event);
  for (const client of clients) {
    if (
      client.tenantId === tenantId &&
      client.ws.readyState === WebSocket.OPEN
    ) {
      client.ws.send(payload);
    }
  }
}

const app = createGatewayApp(broadcastToTenant);
const server = http.createServer(app);

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws, req) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host}`);
    const token = url.searchParams.get('token');
    if (!token) {
      ws.close(4001, 'Missing JWT token');
      return;
    }
    const decoded = verifyAccessToken(token);
    const entry: TenantSocket = { ws, tenantId: decoded.tenant_id };
    clients.add(entry);
    ws.send(
      JSON.stringify({
        topic: 'system.connected',
        tenant_id: decoded.tenant_id,
        timestamp: new Date().toISOString(),
        payload: { message: 'WebSocket connected to HMS Gateway' },
      })
    );
    ws.on('close', () => clients.delete(entry));
  } catch {
    ws.close(4003, 'Invalid JWT token');
  }
});

server.listen(PORT, () => {
  console.log(`[API Gateway] Listening on http://localhost:${PORT} (WS: /ws)`);
});
