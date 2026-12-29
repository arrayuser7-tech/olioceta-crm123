import { httpServerHandler } from 'cloudflare:node';
import { waitUntil as cfWaitUntil } from 'cloudflare:workers';
import { setRuntimeKind, setWaitUntilFallback, runWithWaitUntil } from './runtime';
import app from './app';
import { outboxDispatcher } from './services/outbox.service';

setRuntimeKind('cloudflare');
setWaitUntilFallback((p) => cfWaitUntil(p));

app.listen(3000);
const nodeHandler = httpServerHandler({ port: 3000 });

export default {
  async fetch(request: Request, env: Record<string, unknown>, ctx: ExecutionContext) {
    if (!nodeHandler.fetch) {
      return new Response('Express handler unavailable', { status: 500 });
    }
    return runWithWaitUntil(
      (p) => ctx.waitUntil(p),
      () => nodeHandler.fetch!(request as Parameters<NonNullable<typeof nodeHandler.fetch>>[0], env, ctx),
    );
  },

  async scheduled(_controller: ScheduledController, _env: Record<string, unknown>, ctx: ExecutionContext) {
    ctx.waitUntil(outboxDispatcher.processBatch());
  },
};
