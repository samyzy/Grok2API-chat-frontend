import { NextResponse } from "next/server";
import { backendFetch, parseJsonResponse } from "@/lib/backend";
import { extractVideoState } from "@/lib/normalize";
import { requireApiAuth } from "@/lib/request-auth";

export async function POST(request: Request): Promise<NextResponse> {
  const unauthorized = requireApiAuth();
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const form = await request.formData();
    if (!form.get("model") || !form.get("prompt")) {
      return NextResponse.json(
        { error: "Missing required fields: model/prompt." },
        { status: 400 }
      );
    }

    const response = await backendFetch("/v1/videos", {
      method: "POST",
      body: form
    });
    const parsed = await parseJsonResponse(response);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error, raw: parsed.body },
        { status: parsed.status }
      );
    }

    const state = extractVideoState(parsed.body, "");
    return NextResponse.json({
      videoId: state.id,
      status: state.status,
      raw: parsed.body
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to start video task."
      },
      { status: 500 }
    );
  }
}
