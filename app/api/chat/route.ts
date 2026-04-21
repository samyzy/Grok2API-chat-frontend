import { NextResponse } from "next/server";
import { backendFetch, parseJsonResponse } from "@/lib/backend";
import { extractAssistantText } from "@/lib/normalize";
import { requireApiAuth } from "@/lib/request-auth";

type ChatRequestBody = {
  model: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  temperature?: number;
};

export async function POST(request: Request): Promise<NextResponse> {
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
    stream: false,
    temperature: body.temperature ?? 0.7,
    messages: body.messages
  };

  try {
    const response = await backendFetch("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const parsed = await parseJsonResponse(response);

    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error, raw: parsed.body },
        { status: parsed.status }
      );
    }

    return NextResponse.json({
      content: extractAssistantText(parsed.body),
      raw: parsed.body
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to send chat request."
      },
      { status: 500 }
    );
  }
}
