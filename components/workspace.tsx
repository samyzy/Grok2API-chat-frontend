"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import mediumZoom from "medium-zoom";

type ActiveTab = "chat" | "image" | "video";
type ChatRole = "user" | "assistant";

type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
};

type ModelsResponse = {
  models: string[];
  raw: unknown;
  error?: string;
};

type ImageResponse = {
  items: Array<{ url: string | null; b64Json: string | null }>;
  raw: unknown;
  error?: string;
};

type VideoCreateResponse = {
  videoId: string;
  status: string;
  raw: unknown;
  error?: string;
};

type VideoStatusResponse = {
  videoId: string;
  status: string;
  done: boolean;
  failed: boolean;
  contentUrl: string;
  raw: unknown;
  error?: string;
};

type StreamEvent =
  | { type: "delta"; delta: string }
  | { type: "done"; raw: unknown }
  | { type: "error"; error: string };

type ImagePreview = {
  id: string;
  src: string;
  kind: "proxy-url" | "b64";
};

type PickerOption = {
  value: string;
  label: string;
};

type ModelPickerProps = {
  value: string;
  options: PickerOption[];
  onChange: (next: string) => void;
  disabled?: boolean;
};

function ModelPicker({
  value,
  options,
  onChange,
  disabled = false
}: ModelPickerProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const actualDisabled = disabled || options.length === 0;
  const selectedLabel =
    options.find((option) => option.value === value)?.label ?? value;

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleClickOutside(event: MouseEvent): void {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div className={`model-picker ${open ? "open" : ""}`} ref={wrapRef}>
      <button
        type="button"
        className="model-picker-trigger"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={actualDisabled}
      >
        <span className="model-picker-value">
          {options.length > 0 ? selectedLabel : "暂无可用选项"}
        </span>
        <span className="model-picker-caret" aria-hidden />
      </button>

      {open && options.length > 0 ? (
        <div className="model-picker-menu" role="listbox">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              className={
                option.value === value ? "model-picker-option active" : "model-picker-option"
              }
              aria-selected={option.value === value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function normalizeApiError(path: string, message: string): string {
  const text = message.toLowerCase();
  const isBadGateway = text.includes("bad gateway") || text.includes("502");

  if (!isBadGateway) {
    return message;
  }

  if (path.startsWith("/api/images/")) {
    return "图像请求被网关拦截或内容过滤，请调整提示词后重试。";
  }

  if (path.startsWith("/api/videos")) {
    return "视频请求被网关拦截或内容过滤，请调整提示词或参考图后重试。";
  }

  return "服务网关暂时不可用，请稍后重试。";
}

async function toEditImageFile(src: string): Promise<File> {
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error("无法读取返回图像，请先下载后再上传。");
  }

  const blob = await response.blob();
  const extension = blob.type.includes("png")
    ? "png"
    : blob.type.includes("jpeg")
      ? "jpg"
      : "bin";

  return new File([blob], `image-edit-source.${extension}`, {
    type: blob.type || "application/octet-stream"
  });
}

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function toAssetProxy(url: string): string {
  return `/api/assets?url=${encodeURIComponent(url)}`;
}

function readStreamDataLine(block: string): string | null {
  const line = block
    .split("\n")
    .map((item) => item.trim())
    .find((item) => item.startsWith("data:"));
  if (!line) {
    return null;
  }
  return line.slice(5).trim();
}

function toPickerOptions(values: string[]): PickerOption[] {
  return values.map((value) => ({ value, label: value }));
}

function toImagePreviews(
  items: Array<{ url: string | null; b64Json: string | null }>
): ImagePreview[] {
  return items
    .map((item) => {
      if (item.b64Json) {
        return {
          id: createId(),
          src: `data:image/png;base64,${item.b64Json}`,
          kind: "b64" as const
        };
      }
      if (item.url) {
        return {
          id: createId(),
          src: toAssetProxy(item.url),
          kind: "proxy-url" as const
        };
      }
      return null;
    })
    .filter((item): item is ImagePreview => item !== null);
}

function mapVideoStatus(status: string): {
  phase: "queued" | "processing" | "done" | "error";
  progress: number;
  text: string;
} {
  const key = status.toLowerCase();
  if (["completed", "succeeded", "done", "success", "finished"].includes(key)) {
    return { phase: "done", progress: 100, text: "视频已生成完成" };
  }
  if (["failed", "error", "canceled", "cancelled"].includes(key)) {
    return { phase: "error", progress: 100, text: "视频任务失败" };
  }
  if (["running", "processing", "generating", "in_progress"].includes(key)) {
    return { phase: "processing", progress: 65, text: "视频正在生成中" };
  }
  return { phase: "queued", progress: 30, text: "任务排队中" };
}

async function apiRequest<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  let json: (T & { error?: string }) | null = null;

  try {
    json = (await response.json()) as T & { error?: string };
  } catch {
    json = null;
  }

  if (!response.ok) {
    const message =
      json?.error && typeof json.error === "string"
        ? json.error
        : `Request failed: ${response.status}`;
    throw new Error(normalizeApiError(path, message));
  }

  if (!json) {
    throw new Error("响应解析失败，请稍后重试。");
  }

  return json;
}

export function Workspace(): JSX.Element {
  const router = useRouter();
  const chatLogRef = useRef<HTMLDivElement | null>(null);
  const imageZoomRef = useRef<ReturnType<typeof mediumZoom> | null>(null);

  const [tab, setTab] = useState<ActiveTab>("chat");

  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatModel, setChatModel] = useState("grok-4.20-auto");
  const [chatRaw, setChatRaw] = useState<unknown>(null);

  const [imageMode, setImageMode] = useState<"generate" | "edit">("generate");
  const [imagePrompt, setImagePrompt] = useState("");
  const [imageModel, setImageModel] = useState("grok-imagine-image");
  const [imageEditModel, setImageEditModel] = useState("grok-imagine-image-edit");
  const [imageSize, setImageSize] = useState("1024x1024");
  const [imageCount, setImageCount] = useState(1);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageFileInputKey, setImageFileInputKey] = useState(0);
  const [imageEditSource, setImageEditSource] = useState<ImagePreview | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [imagePreviews, setImagePreviews] = useState<ImagePreview[]>([]);
  const [imageRaw, setImageRaw] = useState<unknown>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageStatusText, setImageStatusText] = useState("等待提交图像任务");
  const [imageProgress, setImageProgress] = useState(0);

  const [videoPrompt, setVideoPrompt] = useState("");
  const [videoModel, setVideoModel] = useState("grok-imagine-video");
  const [videoSeconds, setVideoSeconds] = useState("10");
  const [videoSize, setVideoSize] = useState("1792x1024");
  const [videoResolution, setVideoResolution] = useState("720p");
  const [videoPreset, setVideoPreset] = useState("normal");
  const [videoRefImage, setVideoRefImage] = useState<File | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoTaskId, setVideoTaskId] = useState<string>("");
  const [videoStatus, setVideoStatus] = useState<string>("");
  const [videoDone, setVideoDone] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoRaw, setVideoRaw] = useState<unknown>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoStatusText, setVideoStatusText] = useState("等待创建视频任务");
  const [videoProgress, setVideoProgress] = useState(0);

  const imageSizeOptions: PickerOption[] = [
    { value: "1024x1024", label: "1024x1024" },
    { value: "1280x720", label: "1280x720" },
    { value: "720x1280", label: "720x1280" },
    { value: "1792x1024", label: "1792x1024" },
    { value: "1024x1792", label: "1024x1792" }
  ];

  const videoSecondsOptions: PickerOption[] = [
    { value: "6", label: "6 秒" },
    { value: "10", label: "10 秒" },
    { value: "12", label: "12 秒" },
    { value: "16", label: "16 秒" },
    { value: "20", label: "20 秒" }
  ];

  const videoSizeOptions: PickerOption[] = [
    { value: "720x1280", label: "720x1280" },
    { value: "1280x720", label: "1280x720" },
    { value: "1024x1024", label: "1024x1024" },
    { value: "1024x1792", label: "1024x1792" },
    { value: "1792x1024", label: "1792x1024" }
  ];

  const videoResolutionOptions: PickerOption[] = [
    { value: "480p", label: "480p" },
    { value: "720p", label: "720p" }
  ];

  const videoPresetOptions: PickerOption[] = [
    { value: "fun", label: "fun" },
    { value: "normal", label: "normal" },
    { value: "spicy", label: "spicy" },
    { value: "custom", label: "custom" }
  ];

  const chatModelOptions = useMemo(
    () =>
      models.filter(
        (model) =>
          !model.includes("imagine-image") &&
          !model.includes("imagine-video") &&
          !model.includes("imagine-image-edit")
      ),
    [models]
  );

  const imageModelOptions = useMemo(
    () =>
      models.filter(
        (model) =>
          model.includes("imagine-image") && !model.includes("imagine-image-edit")
      ),
    [models]
  );

  const imageEditModelOptions = useMemo(
    () => models.filter((model) => model.includes("imagine-image-edit")),
    [models]
  );

  const videoModelOptions = useMemo(
    () => models.filter((model) => model.includes("imagine-video")),
    [models]
  );

  useEffect(() => {
    async function loadModels(): Promise<void> {
      setModelsLoading(true);
      setModelsError(null);
      try {
        const data = await apiRequest<ModelsResponse>("/api/models", {
          method: "GET"
        });
        setModels(data.models);
      } catch (error) {
        setModelsError(
          error instanceof Error ? error.message : "Failed to load models."
        );
      } finally {
        setModelsLoading(false);
      }
    }

    void loadModels();
  }, []);

  useEffect(() => {
    if (chatModelOptions.length > 0 && !chatModelOptions.includes(chatModel)) {
      setChatModel(chatModelOptions[0]);
    }
  }, [chatModelOptions, chatModel]);

  useEffect(() => {
    if (imageModelOptions.length > 0 && !imageModelOptions.includes(imageModel)) {
      setImageModel(imageModelOptions[0]);
    }
  }, [imageModelOptions, imageModel]);

  useEffect(() => {
    if (
      imageEditModelOptions.length > 0 &&
      !imageEditModelOptions.includes(imageEditModel)
    ) {
      setImageEditModel(imageEditModelOptions[0]);
    }
  }, [imageEditModelOptions, imageEditModel]);

  useEffect(() => {
    if (videoModelOptions.length > 0 && !videoModelOptions.includes(videoModel)) {
      setVideoModel(videoModelOptions[0]);
    }
  }, [videoModelOptions, videoModel]);

  useEffect(() => {
    if (!chatLogRef.current) {
      return;
    }
    chatLogRef.current.scrollTop = chatLogRef.current.scrollHeight;
  }, [chatMessages]);

  useEffect(() => {
    if (tab !== "image" || imagePreviews.length === 0) {
      return;
    }

    if (!imageZoomRef.current) {
      imageZoomRef.current = mediumZoom(".zoomable-image", {
        margin: 28,
        background: "rgba(15, 17, 21, 0.88)"
      });
    } else {
      imageZoomRef.current.detach();
      imageZoomRef.current.attach(".zoomable-image");
    }

    return () => {
      imageZoomRef.current?.close();
    };
  }, [tab, imagePreviews]);

  useEffect(
    () => () => {
      imageZoomRef.current?.detach();
      imageZoomRef.current = null;
    },
    []
  );

  useEffect(() => {
    if (!videoTaskId || videoDone || videoFailed) {
      return;
    }

    let cancelled = false;
    const timer = setInterval(() => {
      void (async () => {
        try {
          const status = await apiRequest<VideoStatusResponse>(
            `/api/videos/${videoTaskId}`,
            { method: "GET" }
          );
          if (cancelled) {
            return;
          }

          setVideoStatus(status.status);
          setVideoDone(status.done);
          setVideoFailed(status.failed);
          setVideoRaw(status.raw);

          const mapped = mapVideoStatus(status.status);
          setVideoStatusText(mapped.text);
          setVideoProgress(mapped.progress);
        } catch (error) {
          if (cancelled) {
            return;
          }
          setVideoError(
            error instanceof Error ? error.message : "Failed to poll video status."
          );
          setVideoFailed(true);
          setVideoStatusText("视频轮询异常");
          setVideoProgress(100);
        }
      })();
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [videoTaskId, videoDone, videoFailed]);

  async function handleLogout(): Promise<void> {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  async function handleChatSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const content = chatInput.trim();
    if (!content) {
      return;
    }

    setChatSending(true);
    setChatRaw(null);
    const userMessage: ChatMessage = { id: createId(), role: "user", content };
    const assistantMessageId = createId();
    const assistantPlaceholder: ChatMessage = {
      id: assistantMessageId,
      role: "assistant",
      content: ""
    };
    const requestMessages = [...chatMessages, userMessage];

    setChatMessages((current) => [...current, userMessage, assistantPlaceholder]);
    setChatInput("");

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: chatModel,
          messages: requestMessages.map((message) => ({
            role: message.role,
            content: message.content
          }))
        })
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? `Request failed: ${response.status}`);
      }

      if (!response.body) {
        throw new Error("Stream body is empty.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let doneReceived = false;

      while (!doneReceived) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        let splitIndex = buffer.indexOf("\n\n");

        while (splitIndex !== -1) {
          const block = buffer.slice(0, splitIndex).trim();
          buffer = buffer.slice(splitIndex + 2);
          splitIndex = buffer.indexOf("\n\n");

          if (!block) {
            continue;
          }

          const dataLine = readStreamDataLine(block);
          if (!dataLine) {
            continue;
          }

          const streamEvent = JSON.parse(dataLine) as StreamEvent;
          if (streamEvent.type === "delta") {
            setChatMessages((current) =>
              current.map((message) =>
                message.id === assistantMessageId
                  ? { ...message, content: message.content + streamEvent.delta }
                  : message
              )
            );
            continue;
          }

          if (streamEvent.type === "done") {
            setChatRaw(streamEvent.raw);
            doneReceived = true;
            break;
          }

          if (streamEvent.type === "error") {
            throw new Error(streamEvent.error);
          }
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to send chat request.";
      setChatMessages((current) =>
        current.map((item) =>
          item.id === assistantMessageId
            ? { ...item, content: `请求失败: ${message}` }
            : item
        )
      );
    } finally {
      setChatSending(false);
    }
  }

  async function handleImageSubmit(
    event: FormEvent<HTMLFormElement>
  ): Promise<void> {
    event.preventDefault();
    setImageError(null);
    setImageLoading(true);
    setImagePreviews([]);
    setImageRaw(null);
    setImageStatusText("图像任务已提交，正在生成");
    setImageProgress(35);

    try {
      if (imageMode === "generate") {
        const data = await apiRequest<ImageResponse>("/api/images/generations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: imageModel,
            prompt: imagePrompt,
            n: imageCount,
            size: imageSize,
            response_format: "b64_json"
          })
        });
        setImageRaw(data.raw);
        setImagePreviews(toImagePreviews(data.items));
      } else {
        let sourceImage = imageFile;

        if (!sourceImage && imageEditSource) {
          sourceImage = await toEditImageFile(imageEditSource.src);
        }

        if (!sourceImage) {
          throw new Error("请先上传参考图，或在下方结果中选择“继续编辑这张图”。");
        }

        const formData = new FormData();
        formData.set("model", imageEditModel);
        formData.set("prompt", imagePrompt);
        formData.set("n", String(Math.min(imageCount, 2)));
        formData.set("size", "1024x1024");
        formData.set("response_format", "b64_json");
        formData.append("image[]", sourceImage);

        const data = await apiRequest<ImageResponse>("/api/images/edits", {
          method: "POST",
          body: formData
        });
        setImageRaw(data.raw);
        setImagePreviews(toImagePreviews(data.items));
      }

      setImageStatusText(imageMode === "generate" ? "🖼️ 图像生成完成" : "图像编辑完成");
      setImageProgress(100);
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "图像请求失败，请稍后重试。");
      setImageStatusText("图像任务失败");
      setImageProgress(100);
    } finally {
      setImageLoading(false);
    }
  }

  async function handleVideoSubmit(
    event: FormEvent<HTMLFormElement>
  ): Promise<void> {
    event.preventDefault();
    setVideoError(null);
    setVideoLoading(true);
    setVideoDone(false);
    setVideoFailed(false);
    setVideoTaskId("");
    setVideoRaw(null);
    setVideoProgress(10);
    setVideoStatusText("正在创建视频任务");

    try {
      const formData = new FormData();
      formData.set("model", videoModel);
      formData.set("prompt", videoPrompt);
      formData.set("seconds", videoSeconds);
      formData.set("size", videoSize);
      formData.set("resolution_name", videoResolution);
      formData.set("preset", videoPreset);
      if (videoRefImage) {
        formData.append("input_reference[]", videoRefImage);
      }

      const created = await apiRequest<VideoCreateResponse>("/api/videos", {
        method: "POST",
        body: formData
      });

      if (!created.videoId) {
        throw new Error("服务端未返回视频任务 ID，请重试。");
      }

      setVideoTaskId(created.videoId);
      setVideoStatus(created.status || "pending");
      setVideoRaw(created.raw);

      const mapped = mapVideoStatus(created.status || "pending");
      setVideoStatusText(mapped.text);
      setVideoProgress(mapped.progress);
    } catch (error) {
      setVideoError(error instanceof Error ? error.message : "视频请求失败，请稍后重试。");
      setVideoFailed(true);
      setVideoStatusText("视频任务创建失败");
      setVideoProgress(100);
    } finally {
      setVideoLoading(false);
    }
  }

  return (
    <main className="workspace-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Grok2API 控制台</p>
          <h1>多模态调试工作台</h1>
        </div>
        <button className="ghost-btn" onClick={handleLogout} type="button">
          安全退出
        </button>
      </header>

      {modelsLoading ? <p className="status-text">正在加载可用模型...</p> : null}
      {modelsError ? <p className="error-text">{modelsError}</p> : null}

      <nav className="tabs" aria-label="功能页签">
        <button
          className={tab === "chat" ? "tab active" : "tab"}
          onClick={() => setTab("chat")}
          type="button"
        >
          	          	          💬 对话测试
        </button>
        <button
          className={tab === "image" ? "tab active" : "tab"}
          onClick={() => setTab("image")}
          type="button"
        >
          🖼️ 图像生成
        </button>
        <button
          className={tab === "video" ? "tab active" : "tab"}
          onClick={() => setTab("video")}
          type="button"
        >
          🎬 视频生成
        </button>
      </nav>

      {tab === "chat" ? (
        <section className="panel">
          <div className="panel-head">
            <h2>对话生成（流式）</h2>
            <label className="field">
              模型
              <ModelPicker
                value={chatModel}
                options={toPickerOptions(chatModelOptions)}
                onChange={setChatModel}
              />
            </label>
          </div>

          <div ref={chatLogRef} className="chat-log">
            {chatMessages.length === 0 ? (
              <p className="status-text">
                暂无消息，发送后将按流式分段返回。
              </p>
            ) : null}
            {chatMessages.map((message) => (
              <article key={message.id} className={`bubble ${message.role}`}>
                <p className="bubble-role">
                  {message.role === "user" ? "你" : "助手"}
                </p>
                {message.role === "assistant" ? (
                  <div className="md-content">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {message.content || "…"}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <p className="plain-text">{message.content}</p>
                )}
              </article>
            ))}
          </div>

          <form className="inline-form" onSubmit={handleChatSubmit}>
            <textarea
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              placeholder="输入问题或指令，支持多轮上下文 (Ctrl/Cmd+Enter 发送)"
              rows={4}
              required
            />
            <button disabled={chatSending} type="submit">
              {chatSending ? "生成中..." : "发送消息"}
            </button>
          </form>

          <details className="raw-panel">
            <summary>查看调试原始响应</summary>
            <pre className="raw-scroll">{JSON.stringify(chatRaw, null, 2)}</pre>
          </details>
        </section>
      ) : null}

      {tab === "image" ? (
        <section className="panel">
          <div className="panel-head">
            <h2>🖼️ 图像生成与编辑</h2>
            <div className="segmented">
              <button
                className={imageMode === "generate" ? "mini active" : "mini"}
                onClick={() => setImageMode("generate")}
                type="button"
              >
                生成
              </button>
              <button
                className={imageMode === "edit" ? "mini active" : "mini"}
                onClick={() => setImageMode("edit")}
                type="button"
              >
                编辑
              </button>
            </div>
          </div>

          <div className="progress-box" aria-live="polite">
            <div className="progress-head">
              <span>图像状态</span>
              <strong>{imageStatusText} <span className="progress-percent">({Math.round(imageProgress)}%)</span></strong>
            </div>
            <div className="progress-track">
              <div style={{ width: `${imageProgress}%` }} className="progress-bar" />
            </div>
          </div>

          <form className="grid-form" onSubmit={handleImageSubmit}>
            <label className="field">
              输入提示词
              <textarea
                value={imagePrompt}
                onChange={(event) => setImagePrompt(event.target.value)}
                rows={3}
                required
              />
            </label>
            <label className="field">
              模型
              <ModelPicker
                value={imageMode === "generate" ? imageModel : imageEditModel}
                options={toPickerOptions(
                  imageMode === "generate" ? imageModelOptions : imageEditModelOptions
                )}
                onChange={(value) =>
                  imageMode === "generate"
                    ? setImageModel(value)
                    : setImageEditModel(value)
                }
              />
            </label>
            <label className="field">
              数量
              <input
                type="number"
                min={1}
                max={imageMode === "generate" ? 4 : 2}
                value={imageCount}
                onChange={(event) => setImageCount(Number(event.target.value))}
              />
            </label>
            <label className="field">
              尺寸
              <ModelPicker
                value={imageSize}
                options={imageSizeOptions}
                onChange={setImageSize}
                disabled={imageMode === "edit"}
              />
            </label>
            {imageMode === "edit" ? (
              <label className="field">
                参考图
                <input
                  key={imageFileInputKey}
                  type="file"
                  accept="image/*"
                  onChange={(event) => {
                    setImageFile(event.target.files?.[0] ?? null);
                    setImageEditSource(null);
                  }}
                  required={!imageEditSource}
                />
              </label>
            ) : null}
            {imageMode === "edit" && imageFile ? (
              <p className="status-text">
                当前编辑来源：已上传文件（优先） - {imageFile.name}
              </p>
            ) : null}
            {imageMode === "edit" && !imageFile && imageEditSource ? (
              <p className="status-text">
                当前编辑来源：返回结果图（{imageEditSource.kind === "b64" ? "b64" : "URL"}）
              </p>
            ) : null}
            <button disabled={imageLoading} type="submit">
              {imageLoading
                ? imageMode === "generate"
                  ? "生成中..."
                  : "编辑中..."
                : imageMode === "generate"
                  ? "生成图像"
                  : "提交编辑"}
            </button>
          </form>

          {imageError ? <p className="error-text">{imageError}</p> : null}
          <div className="media-grid">
            {imagePreviews.map((item) => (
              <figure key={item.id} className="media-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="zoomable-image"
                  src={item.src}
                  alt="Generated result"
                  loading="lazy"
                />
                <p className="status-text">
                  {item.kind === "b64" ? "来源: b64_json" : "来源: URL 代理"}
                </p>
                {imageMode === "edit" ? (
                  <p className="status-text">提示：上传文件优先级高于返回图选择。</p>
                ) : null}
                <button
                  type="button"
                  className={
                    imageEditSource?.id === item.id
                      ? "ghost-btn active-source-btn"
                      : "ghost-btn"
                  }
                  onClick={() => {
                    const selected = imageEditSource?.id === item.id;
                    setImageMode("edit");
                    setImageError(null);

                    if (selected) {
                      setImageEditSource(null);
                      setImageStatusText("已取消返回图继续编辑");
                      return;
                    }

                    setImageEditSource(item);
                    setImageFile(null);
                    setImageFileInputKey((current) => current + 1);
                    setImageStatusText("已选中返回图，可继续编辑");
                  }}
                >
                  {imageEditSource?.id === item.id ? "取消继续编辑" : "选中继续编辑"}
                </button>
                <a href={item.src} target="_blank" rel="noreferrer">
                  新窗口打开
                </a>
              </figure>
            ))}
          </div>

          <details className="raw-panel">
            <summary>查看调试原始响应</summary>
            <pre className="raw-scroll">{JSON.stringify(imageRaw, null, 2)}</pre>
          </details>
        </section>
      ) : null}

      {tab === "video" ? (
        <section className="panel">
          <div className="panel-head">
            <h2>🎬 视频生成任务</h2>
            <p className="status-text">提交后会自动轮询状态，并在完成后直接播放。</p>
          </div>

          <div className="progress-box" aria-live="polite">
            <div className="progress-head">
              <span>视频状态</span>
              <strong>{videoStatusText} <span className="progress-percent">({Math.round(videoProgress)}%)</span></strong>
            </div>
            <div className="progress-track">
              <div style={{ width: `${videoProgress}%` }} className="progress-bar" />
            </div>
          </div>

          <form className="grid-form" onSubmit={handleVideoSubmit}>
            <label className="field">
              输入提示词
              <textarea
                value={videoPrompt}
                onChange={(event) => setVideoPrompt(event.target.value)}
                rows={3}
                required
              />
            </label>
            <label className="field">
              模型
              <ModelPicker
                value={videoModel}
                options={toPickerOptions(videoModelOptions)}
                onChange={setVideoModel}
              />
            </label>
            <label className="field">
              时长
              <ModelPicker
                value={videoSeconds}
                options={videoSecondsOptions}
                onChange={setVideoSeconds}
              />
            </label>
            <label className="field">
              尺寸
              <ModelPicker
                value={videoSize}
                options={videoSizeOptions}
                onChange={setVideoSize}
              />
            </label>
            <label className="field">
              分辨率
              <ModelPicker
                value={videoResolution}
                options={videoResolutionOptions}
                onChange={setVideoResolution}
              />
            </label>
            <label className="field">
              预设
              <ModelPicker
                value={videoPreset}
                options={videoPresetOptions}
                onChange={setVideoPreset}
              />
            </label>
            <label className="field">
              参考图（可选）
              <input
                type="file"
                accept="image/*"
                onChange={(event) => setVideoRefImage(event.target.files?.[0] ?? null)}
              />
            </label>
            <button disabled={videoLoading} type="submit">
              {videoLoading ? "创建中..." : "提交视频任务"}
            </button>
          </form>

          {videoError ? <p className="error-text">{videoError}</p> : null}
          {videoTaskId ? (
            <p className="status-text">
              任务 ID: <code>{videoTaskId}</code> | 状态: <strong>{videoStatus}</strong>
            </p>
          ) : null}

          {videoDone && !videoFailed && videoTaskId ? (
            <video
              className="video-player"
              controls
              src={`/api/videos/${videoTaskId}/content`}
            />
          ) : null}

          <details className="raw-panel">
            <summary>查看调试原始响应</summary>
            <pre className="raw-scroll">{JSON.stringify(videoRaw, null, 2)}</pre>
          </details>
        </section>
      ) : null}
    </main>
  );
}
