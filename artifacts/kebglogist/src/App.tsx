import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/use-auth";
import { AppLayout } from "@/components/layout/app-layout";
import { setAuthTokenGetter, useGetCurrentWeek } from "@workspace/api-client-react";

import Login from "@/pages/login";
import Dashboard from "@/pages/dashboard";
import Materials from "@/pages/materials";
import Products from "@/pages/products";
import ProductDetail from "@/pages/product-detail";
import Weekly from "@/pages/weekly";
import WeekDetail from "@/pages/week-detail";
import Summary from "@/pages/summary";
import Settings from "@/pages/settings";
import Admin from "@/pages/admin";
import NotFound from "@/pages/not-found";

setAuthTokenGetter(() => localStorage.getItem("kebg_token"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function CurrentWeekSummaryRedirect() {
  const { data: currentWeek, isLoading } = useGetCurrentWeek();
  if (isLoading) return <div className="p-8 text-center text-muted-foreground">Loading...</div>;
  if (!currentWeek) return <Redirect to="/dashboard" />;
  return <Redirect to={`/summary/${currentWeek.id}`} />;
}

function Router() {
  return (
    <AppLayout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/login" component={Login} />
        <Route path="/dashboard" component={Dashboard} />
        <Route path="/materials" component={Materials} />
        <Route path="/products" component={Products} />
        <Route path="/products/:id" component={ProductDetail} />
        <Route path="/weekly" component={Weekly} />
        <Route path="/weekly/:weekId" component={WeekDetail} />
        <Route path="/summary" component={CurrentWeekSummaryRedirect} />
        <Route path="/summary/:weekId" component={Summary} />
        <Route path="/settings" component={Settings} />
        <Route path="/admin" component={Admin} />
        <Route component={NotFound} />
      </Switch>
    </AppLayout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <Router />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
