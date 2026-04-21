import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/request-auth";
import { LoginForm } from "@/components/login-form";

export default function LoginPage(): JSX.Element {
  if (isAuthenticated()) {
    redirect("/");
  }

  return (
    <main className="auth-shell">
      <section className="auth-panel">
        <p className="eyebrow">Grok2API 访问入口</p>
        <h1>登录后开始多模态调试</h1>
        <p className="auth-copy">
          这里可以统一测试对话、图像生成/编辑和视频任务。请输入已配置的访问密码继续。
        </p>
        <LoginForm />
      </section>
    </main>
  );
}
