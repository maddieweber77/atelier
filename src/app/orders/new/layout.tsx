import { AdminOnlyPage } from "@/components/auth/AdminOnlyPage";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminOnlyPage>{children}</AdminOnlyPage>;
}
