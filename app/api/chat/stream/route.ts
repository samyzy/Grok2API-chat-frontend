import { NextResponse } from "next/server";
import { backendFetch, parseJsonResponse } from "@/lib/backend";
import { extractAssistantDelta } from "@/lib/normalize";
import { requireApiAuth } from "@/lib/request-auth";

type ChatRequestBody = {
  model: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  temperature?: number;
};

function formatSse(data: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`);
}

export async function POST(request: Request): Promise<Response> {
  const unauthorized = requireApiAuth();
  if (unauthorized) {
    return unauthorized;
  }

  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.model || !Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json(
      { error: "Missing required fields: model/messages." },
      { status: 400 }
    );
  }

  const payload = {
    model: body.model,
    stream: true,
    temperature: body.temperature ?? 0.7,
    messages: body.messages
  };

  const upstream = await backendFetch("/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!upstream.ok) {
    const parsed = await parseJsonResponse(upstream);
    return NextResponse.json(
      { error: parsed.error, raw: parsed.body },
      { status: parsed.status }
    );
  }

  if (!upstream.body) {
    return NextResponse.json(
      { error: "Upstream stream body is empty." },
      { status: 502 }
    );
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      void (async () => {
        const reader = upstream.body!.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        const rawChunks: unknown[] = [];

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              break;
            }
            buffer += decoder.decode(value, { stream: true });

            let newlineIndex = buffer.indexOf("\n");
            while (newlineIndex !== -1) {
              const line = buffer.slice(0, newlineIndex).trim();
              buffer = buffer.slice(newlineIndex + 1);
              newlineIndex = buffer.indexOf("\n");

              if (!line.startsWith("data:")) {
                continue;
              }

              const dataText = line.slice(5).trim();
              if (!dataText) {
                continue;
              }

              if (dataText === "[DONE]") {
                controller.enqueue(formatSse({ type: "done", raw: rawChunks }));
                controller.close();
                return;
              }

              try {
                const parsed = JSON.parse(dataText) as unknown;
                rawChunks.push(parsed);
                const delta = extractAssistantDelta(parsed);
                if (delta) {
                  controller.enqueue(formatSse({ type: "delta", delta }));
                }
              } catch {
                continue;
              }
            }
          }

          controller.enqueue(formatSse({ type: "done", raw: rawChunks }));
          controller.close();
        } catch (error) {
          controller.enqueue(
            formatSse({
              type: "error",
              error: error instanceof Error ? error.message : "Stream failed"
            })
          );
          controller.close();
        } finally {
          reader.releaseLock();
        }
      })();
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}
