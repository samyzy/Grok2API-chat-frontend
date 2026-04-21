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
        <p className="eyebrow">Grok Frontend</p>
        <h1>登录后使用全部能力</h1>
        <p className="auth-copy">
          统一入口包含对话、图像生成/编辑、视频生成与任务轮询。请输入环境变量配置的访问密码。
        </p>
        <LoginForm />
      </section>
    </main>
  );
}
