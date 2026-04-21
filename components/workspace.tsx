"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type ActiveTab = "chat" | "image" | "video";
type ChatRole = "user" | "assistant";
type ChatMessage = {
  role: ChatRole;
  content: string;
};

type ModelsResponse = {
  models: string[];
  raw: unknown;
  error?: string;
};

type ChatResponse = {
  content: string;
  raw: unknown;
  error?: string;
};

type ImageResponse = {
  urls: string[];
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

function toAssetProxy(url: string): string {
  return `/api/assets?url=${encodeURIComponent(url)}`;
}

async function apiRequest<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const json = (await response.json()) as T & { error?: string };

  if (!response.ok) {
    const message = json.error ?? `Request failed: ${response.status}`;
    throw new Error(message);
  }

  return json;
}

export function Workspace(): JSX.Element {
  const router = useRouter();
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
  const [imageLoading, setImageLoading] = useState(false);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [imageRaw, setImageRaw] = useState<unknown>(null);
  const [imageError, setImageError] = useState<string | null>(null);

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
          error instanceof Error ? error.message : "加载模型列表失败。"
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
        } catch (error) {
          if (cancelled) {
            return;
          }
          setVideoError(
            error instanceof Error ? error.message : "查询视频任务状态失败。"
          );
          setVideoFailed(true);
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
    const nextMessages: ChatMessage[] = [...chatMessages, { role: "user", content }];
    setChatMessages(nextMessages);
    setChatInput("");

    try {
      const payload = {
        model: chatModel,
        messages: nextMessages.map((message) => ({
          role: message.role,
          content: message.content
        }))
      };
      const data = await apiRequest<ChatResponse>("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      setChatMessages((current) => [
        ...current,
        { role: "assistant", content: data.content || "(空响应)" }
      ]);
      setChatRaw(data.raw);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "发送对话请求失败。";
      setChatMessages((current) => [
        ...current,
        { role: "assistant", content: `请求失败：${message}` }
      ]);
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
    setImageUrls([]);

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
            response_format: "url"
          })
        });
        setImageUrls(data.urls.map(toAssetProxy));
        setImageRaw(data.raw);
      } else {
        if (!imageFile) {
          throw new Error("请选择要编辑的图片文件。");
        }

        const formData = new FormData();
        formData.set("model", imageEditModel);
        formData.set("prompt", imagePrompt);
        formData.set("n", String(Math.min(imageCount, 2)));
        formData.set("size", "1024x1024");
        formData.set("response_format", "url");
        formData.append("image[]", imageFile);

        const data = await apiRequest<ImageResponse>("/api/images/edits", {
          method: "POST",
          body: formData
        });
        setImageUrls(data.urls.map(toAssetProxy));
        setImageRaw(data.raw);
      }
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "图像请求失败。");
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
        throw new Error("后端未返回 video_id。");
      }

      setVideoTaskId(created.videoId);
      setVideoStatus(created.status || "pending");
      setVideoRaw(created.raw);
    } catch (error) {
      setVideoError(error instanceof Error ? error.message : "视频任务创建失败。");
      setVideoFailed(true);
    } finally {
      setVideoLoading(false);
    }
  }

  return (
    <main className="workspace-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <header className="topbar">
        <div>
          <p className="eyebrow">Secure Console</p>
          <h1>Grok2API Frontend</h1>
        </div>
        <button className="ghost-btn" onClick={handleLogout} type="button">
          退出登录
        </button>
      </header>

      {modelsLoading ? <p className="status-text">正在加载模型列表...</p> : null}
      {modelsError ? <p className="error-text">{modelsError}</p> : null}

      <nav className="tabs" aria-label="功能页签">
        <button
          className={tab === "chat" ? "tab active" : "tab"}
          onClick={() => setTab("chat")}
          type="button"
        >
          对话
        </button>
        <button
          className={tab === "image" ? "tab active" : "tab"}
          onClick={() => setTab("image")}
          type="button"
        >
          图像
        </button>
        <button
          className={tab === "video" ? "tab active" : "tab"}
          onClick={() => setTab("video")}
          type="button"
        >
          视频
        </button>
      </nav>

      {tab === "chat" ? (
        <section className="panel">
          <div className="panel-head">
            <h2>Chat Completions</h2>
            <label>
              模型
              <select
                value={chatModel}
                onChange={(event) => setChatModel(event.target.value)}
              >
                {chatModelOptions.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="chat-log">
            {chatMessages.length === 0 ? (
              <p className="status-text">
                还没有消息。输入后会调用 `/v1/chat/completions`。
              </p>
            ) : null}
            {chatMessages.map((message, index) => (
              <article
                key={`${message.role}-${index}`}
                className={`bubble ${message.role}`}
              >
                <p className="bubble-role">
                  {message.role === "user" ? "你" : "助手"}
                </p>
                <p>{message.content}</p>
              </article>
            ))}
          </div>

          <form className="inline-form" onSubmit={handleChatSubmit}>
            <textarea
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              placeholder="输入对话内容"
              rows={4}
              required
            />
            <button disabled={chatSending} type="submit">
              {chatSending ? "发送中..." : "发送"}
            </button>
          </form>

          <details className="raw-panel">
            <summary>查看原始响应</summary>
            <pre>{JSON.stringify(chatRaw, null, 2)}</pre>
          </details>
        </section>
      ) : null}

      {tab === "image" ? (
        <section className="panel">
          <div className="panel-head">
            <h2>Images API</h2>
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

          <form className="grid-form" onSubmit={handleImageSubmit}>
            <label>
              提示词
              <textarea
                value={imagePrompt}
                onChange={(event) => setImagePrompt(event.target.value)}
                rows={3}
                required
              />
            </label>
            <label>
              模型
              <select
                value={imageMode === "generate" ? imageModel : imageEditModel}
                onChange={(event) =>
                  imageMode === "generate"
                    ? setImageModel(event.target.value)
                    : setImageEditModel(event.target.value)
                }
              >
                {(imageMode === "generate"
                  ? imageModelOptions
                  : imageEditModelOptions
                ).map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </label>
            <label>
              数量
              <input
                type="number"
                min={1}
                max={imageMode === "generate" ? 4 : 2}
                value={imageCount}
                onChange={(event) => setImageCount(Number(event.target.value))}
              />
            </label>
            <label>
              尺寸
              <select
                value={imageSize}
                onChange={(event) => setImageSize(event.target.value)}
                disabled={imageMode === "edit"}
              >
                <option value="1024x1024">1024x1024</option>
                <option value="1280x720">1280x720</option>
                <option value="720x1280">720x1280</option>
                <option value="1792x1024">1792x1024</option>
                <option value="1024x1792">1024x1792</option>
              </select>
            </label>
            {imageMode === "edit" ? (
              <label>
                参考图
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) =>
                    setImageFile(event.target.files?.[0] ?? null)
                  }
                  required
                />
              </label>
            ) : null}
            <button disabled={imageLoading} type="submit">
              {imageLoading
                ? imageMode === "generate"
                  ? "生成中..."
                  : "编辑中..."
                : imageMode === "generate"
                  ? "生成图像"
                  : "编辑图像"}
            </button>
          </form>

          {imageError ? <p className="error-text">{imageError}</p> : null}
          <div className="media-grid">
            {imageUrls.map((url) => (
              <figure key={url} className="media-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="Generated result" loading="lazy" />
                <a href={url} target="_blank" rel="noreferrer">
                  新窗口打开
                </a>
              </figure>
            ))}
          </div>

          <details className="raw-panel">
            <summary>查看原始响应</summary>
            <pre>{JSON.stringify(imageRaw, null, 2)}</pre>
          </details>
        </section>
      ) : null}

      {tab === "video" ? (
        <section className="panel">
          <div className="panel-head">
            <h2>Videos API</h2>
            <p className="status-text">创建后自动轮询 `/v1/videos/{`{id}`}`。</p>
          </div>

          <form className="grid-form" onSubmit={handleVideoSubmit}>
            <label>
              提示词
              <textarea
                value={videoPrompt}
                onChange={(event) => setVideoPrompt(event.target.value)}
                rows={3}
                required
              />
            </label>
            <label>
              模型
              <select
                value={videoModel}
                onChange={(event) => setVideoModel(event.target.value)}
              >
                {videoModelOptions.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </label>
            <label>
              时长
              <select
                value={videoSeconds}
                onChange={(event) => setVideoSeconds(event.target.value)}
              >
                <option value="6">6 秒</option>
                <option value="10">10 秒</option>
                <option value="12">12 秒</option>
                <option value="16">16 秒</option>
                <option value="20">20 秒</option>
              </select>
            </label>
            <label>
              尺寸
              <select
                value={videoSize}
                onChange={(event) => setVideoSize(event.target.value)}
              >
                <option value="720x1280">720x1280</option>
                <option value="1280x720">1280x720</option>
                <option value="1024x1024">1024x1024</option>
                <option value="1024x1792">1024x1792</option>
                <option value="1792x1024">1792x1024</option>
              </select>
            </label>
            <label>
              分辨率
              <select
                value={videoResolution}
                onChange={(event) => setVideoResolution(event.target.value)}
              >
                <option value="480p">480p</option>
                <option value="720p">720p</option>
              </select>
            </label>
            <label>
              预设
              <select
                value={videoPreset}
                onChange={(event) => setVideoPreset(event.target.value)}
              >
                <option value="fun">fun</option>
                <option value="normal">normal</option>
                <option value="spicy">spicy</option>
                <option value="custom">custom</option>
              </select>
            </label>
            <label>
              参考图（可选）
              <input
                type="file"
                accept="image/*"
                onChange={(event) => setVideoRefImage(event.target.files?.[0] ?? null)}
              />
            </label>
            <button disabled={videoLoading} type="submit">
              {videoLoading ? "创建任务中..." : "生成视频"}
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
            <summary>查看原始响应</summary>
            <pre>{JSON.stringify(videoRaw, null, 2)}</pre>
          </details>
        </section>
      ) : null}
    </main>
  );
}
