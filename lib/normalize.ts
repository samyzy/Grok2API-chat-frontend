import "server-only";

type UnknownRecord = Record<string, unknown>;

function asRecord(input: unknown): UnknownRecord | null {
  return typeof input === "object" && input !== null
    ? (input as UnknownRecord)
    : null;
}

export function extractModels(payload: unknown): string[] {
  const root = asRecord(payload);
  const data = root?.data;
  if (!Array.isArray(data)) {
    return [];
  }

  return data
    .map((entry) => asRecord(entry)?.id)
    .filter((id): id is string => typeof id === "string");
}

function normalizeContentItem(item: unknown): string {
  if (typeof item === "string") {
    return item;
  }

  const record = asRecord(item);
  if (!record) {
    return "";
  }

  if (typeof record.text === "string") {
    return record.text;
  }

  if (typeof record.output_text === "string") {
    return record.output_text;
  }

  return "";
}

function normalizeDeltaContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }

  if (!Array.isArray(content)) {
    return "";
  }

  return content
    .map((item) => {
      const record = asRecord(item);
      if (!record) {
        return "";
      }

      if (typeof record.text === "string") {
        return record.text;
      }

      if (typeof record.content === "string") {
        return record.content;
      }

      return "";
    })
    .filter(Boolean)
    .join("");
}

export function extractAssistantText(payload: unknown): string {
  const root = asRecord(payload);
  const choices = root?.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return "";
  }

  const firstChoice = asRecord(choices[0]);
  const message = asRecord(firstChoice?.message);
  const content = message?.content;

  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    const merged = content.map(normalizeContentItem).filter(Boolean).join("\n");
    return merged.trim();
  }

  return "";
}

export function extractAssistantDelta(payload: unknown): string {
  const root = asRecord(payload);
  const choices = root?.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return "";
  }

  const firstChoice = asRecord(choices[0]);
  const delta = asRecord(firstChoice?.delta);
  if (!delta) {
    return "";
  }

  return normalizeDeltaContent(delta.content);
}

export type ImageAsset = {
  url: string | null;
  b64Json: string | null;
};

export function extractImageAssets(payload: unknown): ImageAsset[] {
  const root = asRecord(payload);
  const data = root?.data;
  if (!Array.isArray(data)) {
    return [];
  }

  const assets: ImageAsset[] = [];
  for (const item of data) {
    const record = asRecord(item);
    const url = typeof record?.url === "string" ? record.url : null;
    const b64Json =
      typeof record?.b64_json === "string" ? record.b64_json : null;
    assets.push({ url, b64Json });
  }
  return assets;
}

export type VideoState = {
  id: string;
  status: string;
  done: boolean;
  failed: boolean;
};

export function extractVideoState(payload: unknown, fallbackId: string): VideoState {
  const root = asRecord(payload);
  const id =
    (typeof root?.id === "string" && root.id) ||
    (typeof root?.video_id === "string" && root.video_id) ||
    fallbackId;

  const rawStatus =
    (typeof root?.status === "string" && root.status) ||
    (typeof root?.state === "string" && root.state) ||
    "pending";

  const status = rawStatus.toLowerCase();
  const done = ["completed", "succeeded", "done", "success", "finished"].includes(
    status
  );
  const failed = ["failed", "error", "canceled", "cancelled"].includes(status);

  return { id, status: rawStatus, done, failed };
}
