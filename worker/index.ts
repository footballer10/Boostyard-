// Runs on Cloudflare: answers /api/scores. Everything else is served straight from the built game files.
import { onRequestGet, onRequestPost } from '../functions/api/scores';
type Env = Parameters<typeof onRequestGet>[0]['env'];
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === '/api/scores') {
      if (request.method === 'GET') return onRequestGet({ request, env });
      if (request.method === 'POST') return onRequestPost({ request, env });
      return new Response('Method not allowed', { status: 405 });
    }
    return new Response('Not found', { status: 404 });
  },
};
