# Grok Frontend (Vercel Ready)

一个可部署到 Vercel 的 Next.js 前端，内置：

- 全局密码登录（登录后才可使用）
- 对话（`/v1/chat/completions`）
- 图像生成与图像编辑（`/v1/images/generations`、`/v1/images/edits`）
- 视频生成与轮询/播放（`/v1/videos`、`/v1/videos/{id}`、`/v1/videos/{id}/content`）

## 环境变量

复制 `.env.example` 为 `.env.local` 并填写：

```bash
GROK_BACKEND_URL=http://localhost:8000
GROK_API_KEY=your_api_key_here
APP_LOGIN_PASSWORD=change_me
SESSION_SECRET=replace_with_long_random_secret
```

- `GROK_BACKEND_URL`: 后端地址（如 `http://localhost:8000`）
- `GROK_API_KEY`: 后端 API Key（会在服务端代理中注入，不暴露给浏览器）
- `APP_LOGIN_PASSWORD`: 前端登录密码
- `SESSION_SECRET`: 会话签名密钥（建议随机长字符串）

## 本地运行

```bash
npm install
npm run dev
```

打开 `http://localhost:3000`，先登录再使用。

## 部署到 Vercel

1. 导入该仓库到 Vercel。  
2. 在 Vercel 项目设置里配置上述 4 个环境变量。  
3. 部署完成后访问域名，先登录后使用。  

## 说明

- 所有敏感配置都在服务端环境变量中读取。
- 浏览器只请求本站点的 `/api/*` 路由，不直接暴露后端 API Key。
