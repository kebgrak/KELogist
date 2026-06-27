import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Package,
  Boxes,
  CalendarDays,
  Settings,
  LogOut,
} from "lucide-react";

export function Sidebar() {
  const [location] = useLocation();
  const { logout, user } = useAuth();

  const navigation = [
    { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { name: "Materials", href: "/materials", icon: Package },
    { name: "Products", href: "/products", icon: Boxes },
    { name: "Weekly Cycles", href: "/weekly", icon: CalendarDays },
  ];

  const secondaryNavigation = [
    { name: "Settings", href: "/settings", icon: Settings },
  ];

  return (
    <div className="flex h-full min-h-screen w-64 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center px-6">
        <h1 className="text-lg font-bold tracking-tight text-sidebar-primary-foreground flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-primary flex items-center justify-center text-xs text-primary-foreground">
            K
          </div>
          KeBgLogist
        </h1>
      </div>

      <div className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
        <nav className="flex-1 space-y-1">
          {navigation.map((item) => {
            const isActive = location.startsWith(item.href);
            return (
              <Link key={item.name} href={item.href}>
                <a
                  className={cn(
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                    "group flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors"
                  )}
                >
                  <item.icon
                    className={cn(
                      isActive
                        ? "text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground",
                      "mr-3 h-5 w-5 flex-shrink-0"
                    )}
                    aria-hidden="true"
                  />
                  {item.name}
                </a>
              </Link>
            );
          })}
        </nav>

        <div className="mt-8">
          <div className="text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/50 mb-2 px-3">
            System
          </div>
          <nav className="space-y-1">
            {secondaryNavigation.map((item) => {
              const isActive = location.startsWith(item.href);
              return (
                <Link key={item.name} href={item.href}>
                  <a
                    className={cn(
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                      "group flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors"
                    )}
                  >
                    <item.icon
                      className={cn(
                        isActive
                          ? "text-sidebar-accent-foreground"
                          : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground",
                        "mr-3 h-5 w-5 flex-shrink-0"
                      )}
                      aria-hidden="true"
                    />
                    {item.name}
                  </a>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="flex border-t border-sidebar-border p-4">
        <div className="flex w-full items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sidebar-accent">
            <span className="text-sm font-medium">
              {user?.username.charAt(0).toUpperCase() || "U"}
            </span>
          </div>
          <div className="flex flex-1 flex-col">
            <span className="text-sm font-medium leading-none">{user?.username}</span>
            <span className="text-xs text-sidebar-foreground/50">Planner</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={logout}
            className="text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-foreground rounded-full h-8 w-8"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
