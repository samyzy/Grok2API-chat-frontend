import { NextResponse } from "next/server";
import { backendFetch, parseJsonResponse } from "@/lib/backend";
import { extractImageAssets } from "@/lib/normalize";
import { requireApiAuth } from "@/lib/request-auth";

type ImageGenerationBody = {
  model: string;
  prompt: string;
  n?: number;
  size?: string;
  response_format?: "url" | "b64_json";
};

export async function POST(request: Request): Promise<NextResponse> {
  const unauthorized = requireApiAuth();
  if (unauthorized) {
    return unauthorized;
  }

  let body: ImageGenerationBody;
  try {
    body = (await request.json()) as ImageGenerationBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.model || !body.prompt) {
    return NextResponse.json(
      { error: "Missing required fields: model/prompt." },
      { status: 400 }
    );
  }

  const payload = {
    model: body.model,
    prompt: body.prompt,
    n: body.n ?? 1,
    size: body.size ?? "1024x1024",
    response_format: body.response_format ?? "url"
  };

  try {
    const response = await backendFetch("/v1/images/generations", {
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
      items: extractImageAssets(parsed.body),
      raw: parsed.body
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate image."
      },
      { status: 500 }
    );
  }
}
