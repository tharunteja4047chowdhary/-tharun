import { requireAuthorizedOperator } from "@/lib/auth-guard";
import {
  ensureSimulationLoopStarted,
  getCommandCenterSnapshot,
  subscribeToStream,
} from "@/lib/engine";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireAuthorizedOperator();
  if (!auth.ok) return auth.response;

  ensureSimulationLoopStarted();
  const encoder = new TextEncoder();

  let cleanup: (() => void) | null = null;
  let heartbeat: NodeJS.Timeout | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          // Stream closed
        }
      };

      try {
        const initial = await getCommandCenterSnapshot();
        send(initial);
      } catch {
        // Ignore initial error
      }

      const unsubscribe = subscribeToStream((snapshot) => {
        send(snapshot);
      });

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          // Stream closed
        }
      }, 15000);

      cleanup = () => {
        unsubscribe();
        if (heartbeat) clearInterval(heartbeat);
      };
    },
    cancel() {
      if (cleanup) cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
