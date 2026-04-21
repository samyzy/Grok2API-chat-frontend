import { NextResponse } from "next/server";
import { backendFetchUrl, resolveAssetUrl } from "@/lib/backend";
import { requireApiAuth } from "@/lib/request-auth";

export async function GET(request: Request): Promise<Response> {
  const unauthorized = requireApiAuth();
  if (unauthorized) {
    return unauthorized;
  }

  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url");
  if (!rawUrl) {
    return NextResponse.json({ error: "Missing query parameter: url" }, { status: 400 });
  }

  try {
    const target = resolveAssetUrl(rawUrl);
    const response = await backendFetchUrl(target);
    if (!response.ok) {
      const text = await response.text();
      return NextResponse.json(
        {
          error: response.statusText || "Failed to fetch asset.",
          raw: text
        },
        { status: response.status }
      );
    }

    const headers = new Headers();
    headers.set(
      "Content-Type",
      response.headers.get("Content-Type") || "application/octet-stream"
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
            : "Invalid or blocked asset URL."
      },
      { status: 400 }
    );
  }
}
