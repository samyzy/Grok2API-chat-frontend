import { NextResponse } from "next/server";
import { backendFetch, parseJsonResponse } from "@/lib/backend";
import { requireApiAuth } from "@/lib/request-auth";

type Params = {
  params: {
    id: string;
  };
};

export async function GET(_: Request, { params }: Params): Promise<Response> {
  const unauthorized = requireApiAuth();
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const response = await backendFetch(`/v1/videos/${params.id}/content`);
    if (!response.ok) {
      const parsed = await parseJsonResponse(response);
      return NextResponse.json(
        { error: parsed.error, raw: parsed.body },
        { status: parsed.status }
      );
    }

    const headers = new Headers();
    headers.set(
      "Content-Type",
      response.headers.get("Content-Type") || "video/mp4"
    );
    headers.set(
      "Content-Disposition",
      response.headers.get("Content-Disposition") ||
        `inline; filename="${params.id}.mp4"`
    );
    headers.set("Cache-Control", "no-store");

    return new Response(response.body, {
      status: response.status,
      headers
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to fetch video content."
      },
      { status: 500 }
    );
  }
}
