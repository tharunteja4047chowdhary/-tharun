import { NextRequest } from "next/server";
import { requireAuthorizedOperator } from "@/lib/auth-guard";
import {
  ensureSimulationLoopStarted,
  getCommandCenterSnapshot,
  subscribeToStream,
} from "@/lib/engine";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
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

      // Immediately flush SSE preamble so reverse proxies & browsers don't stall
      try {
        controller.enqueue(encoder.encode(": connected\n\n"));
      } catch {
        return;
      }

      try {
        const initial = await getCommandCenterSnapshot();
        send(initial);
      } catch {
        // Ignore initial error
      }

      // On Vercel serverless, close stream cleanly after initial snapshot so the client uses /api/state?tick=1
      if (process.env.VERCEL === "1") {
        try {
          controller.enqueue(
            encoder.encode(`event: serverless\ndata: {"mode":"poll"}\n\n`)
          );
          controller.close();
        } catch {
          // Ignore close error
        }
        return;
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

      req.signal.addEventListener("abort", () => {
        if (cleanup) cleanup();
      });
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
      "X-Accel-Buffering": "no",
    },
  });
}
