import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/request-auth";
import { Workspace } from "@/components/workspace";

export default function HomePage(): JSX.Element {
  if (!isAuthenticated()) {
    redirect("/login");
  }

  return <Workspace />;
}
