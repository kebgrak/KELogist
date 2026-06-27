import { useGetCurrentWeek, useListOrders, useGetMaterialSummary } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { AlertCircle, Calendar, CheckCircle2, Package, Clock, PlusCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { data: currentWeek, isLoading: isLoadingWeek } = useGetCurrentWeek();
  const weekId = currentWeek?.id;

  const { data: orders, isLoading: isLoadingOrders } = useListOrders(
    { weekId: weekId || "" },
    { query: { enabled: !!weekId } }
  );

  const { data: summary, isLoading: isLoadingSummary } = useGetMaterialSummary(
    weekId || "",
    { query: { enabled: !!weekId } }
  );

  if (isLoadingWeek) {
    return (
      <div className="p-8 space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      </div>
    );
  }

  if (!currentWeek) {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
          <Calendar className="w-8 h-8 text-primary" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight">No Active Week</h2>
        <p className="text-muted-foreground max-w-md">
          There is no active production week currently set up. Start a new week to begin managing production orders and materials.
        </p>
        <Link href="/weekly">
          <Button>
            <PlusCircle className="mr-2 w-4 h-4" />
            Go to Weekly Processing
          </Button>
        </Link>
      </div>
    );
  }

  const urgentOrders = orders?.filter((o) => o.type === "urgent")?.length || 0;
  const futureOrders = orders?.filter((o) => o.type === "future")?.length || 0;
  const importedOrders = orders?.filter((o) => o.type === "imported")?.length || 0;
  
  const negativeItems = summary?.rows.filter((r) => r.difference < 0).length || 0;

  return (
    <div className="p-8 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
          <p className="text-muted-foreground">Overview for week: {currentWeek.label}</p>
        </div>
        <div className="flex items-center gap-4">
          <Link href={`/weekly/${currentWeek.id}`}>
            <Button variant="outline">Manage Week</Button>
          </Link>
          <Link href={`/summary/${currentWeek.id}`}>
            <Button>View Summary</Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Urgent Orders</CardTitle>
            <AlertCircle className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{isLoadingOrders ? "-" : urgentOrders}</div>
            <p className="text-xs text-muted-foreground">Added manually</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Future Orders</CardTitle>
            <Clock className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{isLoadingOrders ? "-" : futureOrders}</div>
            <p className="text-xs text-muted-foreground">Planned for later</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Imported Orders</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{isLoadingOrders ? "-" : importedOrders}</div>
            <p className="text-xs text-muted-foreground">From File 1B</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Material Shortages</CardTitle>
            <Package className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              {isLoadingSummary ? "-" : negativeItems}
            </div>
            <p className="text-xs text-muted-foreground">Items needing procurement</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Status Checklist</CardTitle>
            <CardDescription>Current state of the active week</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">Week Created</p>
                <p className="text-sm text-muted-foreground">{currentWeek.label}</p>
              </div>
              <CheckCircle2 className="h-5 w-5 text-green-500" />
            </div>
            <div className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">Inventory Imported</p>
                <p className="text-sm text-muted-foreground">File 5 data</p>
              </div>
              {currentWeek.inventoryImported ? (
                <CheckCircle2 className="h-5 w-5 text-green-500" />
              ) : (
                <AlertCircle className="h-5 w-5 text-orange-500" />
              )}
            </div>
            <div className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">Orders Imported</p>
                <p className="text-sm text-muted-foreground">File 1B data</p>
              </div>
              {currentWeek.ordersImported ? (
                <CheckCircle2 className="h-5 w-5 text-green-500" />
              ) : (
                <AlertCircle className="h-5 w-5 text-orange-500" />
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
