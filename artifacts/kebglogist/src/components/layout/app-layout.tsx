import { Sidebar } from "./sidebar";
import { useAuth } from "@/hooks/use-auth";
import { useLocation, Redirect } from "wouter";

const ALLOWED_PATHS: Record<string, string[]> = {
  admin: [],
  logistic: ["/dashboard", "/materials", "/products", "/weekly", "/summary", "/settings"],
  purchasing: ["/dashboard", "/summary"],
};

function hasAccess(role: string, path: string): boolean {
  if (role === "admin") return true;
  const allowed = ALLOWED_PATHS[role] ?? [];
  return allowed.some(prefix => path === prefix || path.startsWith(prefix + "/"));
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const [location] = useLocation();

  if (!isAuthenticated && location !== "/login") return <Redirect to="/login" />;
  if (location === "/login") return <>{children}</>;

  const role = user?.role || "logistic";

  if (!hasAccess(role, location)) {
    return <Redirect to="/dashboard" />;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <main className="flex-1 overflow-y-auto bg-gray-50/50">
        {children}
      </main>
    </div>
  );
}
