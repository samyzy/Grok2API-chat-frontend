import { NextResponse } from "next/server";
import { backendFetch, parseJsonResponse } from "@/lib/backend";
import { extractModels } from "@/lib/normalize";
import { requireApiAuth } from "@/lib/request-auth";

export async function GET(): Promise<NextResponse> {
  const unauthorized = requireApiAuth();
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const response = await backendFetch("/v1/models");
    const parsed = await parseJsonResponse(response);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error, raw: parsed.body },
        { status: parsed.status }
      );
    }

    const models = extractModels(parsed.body);
    return NextResponse.json({
      models,
      raw: parsed.body
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to fetch models from backend."
      },
      { status: 500 }
    );
  }
}
