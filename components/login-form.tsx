"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function LoginForm(): JSX.Element {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setPending(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        if (response.status === 401) {
          setError("密码不正确，请重试。");
        } else {
          setError(data.error ?? "登录失败，请稍后重试。");
        }
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("网络异常，请稍后重试。");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="password">请输入访问密码</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="输入已配置的 APP_LOGIN_PASSWORD"
      />
      {error ? <p className="error-text">{error}</p> : null}
      <button disabled={pending} type="submit">
        {pending ? "登录验证中..." : "进入工作台"}
      </button>
    </form>
  );
}
