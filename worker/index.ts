import { Room } from './room';

export { Room };

declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof import('./index');
      durableNamespaces: 'Room';
    }
  }
}

export default {
  async fetch(request: Request, _env: unknown, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/api\/room\/([A-Za-z0-9]{3,12})\/ws$/);
    if (match) {
      const code = match[1].toUpperCase();
      const fwd = new URL(request.url);
      fwd.searchParams.set('code', code);
      return ctx.exports.Room.getByName(code).fetch(new Request(fwd, request));
    }
    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler;
