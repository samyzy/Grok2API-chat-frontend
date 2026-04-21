import { NextResponse } from "next/server";
import { backendFetch, parseJsonResponse } from "@/lib/backend";
import { extractVideoState } from "@/lib/normalize";
import { requireApiAuth } from "@/lib/request-auth";

type Params = {
  params: {
    id: string;
  };
};

export async function GET(_: Request, { params }: Params): Promise<NextResponse> {
  const unauthorized = requireApiAuth();
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const response = await backendFetch(`/v1/videos/${params.id}`);
    const parsed = await parseJsonResponse(response);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error, raw: parsed.body },
        { status: parsed.status }
      );
    }

    const state = extractVideoState(parsed.body, params.id);
    return NextResponse.json({
      videoId: state.id,
      status: state.status,
      done: state.done,
      failed: state.failed,
      contentUrl: `/api/videos/${params.id}/content`,
      raw: parsed.body
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to query video task."
      },
      { status: 500 }
    );
  }
}
