import { useState } from "react";
import { useParams, Link } from "wouter";
import { useGetMaterialSummary, useGetWeek } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Download, AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

export default function Summary() {
  const params = useParams();
  const weekId = params.weekId;
  const { token } = useAuth();
  const [shortagesOnly, setShortagesOnly] = useState(false);

  const { data: week, isLoading: isWeekLoading } = useGetWeek(
    weekId || "",
    { query: { enabled: !!weekId } }
  );

  const { data: summary, isLoading: isSummaryLoading } = useGetMaterialSummary(
    weekId || "",
    { query: { enabled: !!weekId } }
  );

  if (isSummaryLoading || isWeekLoading) {
    return (
      <div className="p-8 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!summary || !week) return <div className="p-8">Summary not found.</div>;

  const totals = summary.totals;
  const shortageRowsCount = summary.rows.filter(r => r.urgentOrder < 0 || r.futureOrder < 0).length;
  const visibleRows = shortagesOnly ? summary.rows.filter(r => r.urgentOrder < 0 || r.futureOrder < 0) : summary.rows;

  return (
    <div className="p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href={`/weekly/${weekId}`}>
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Material Summary</h2>
            <p className="text-muted-foreground">Requirements for {summary.weekLabel}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 bg-background border rounded-md text-sm font-medium flex items-center gap-2">
            {shortageRowsCount > 0 ? (
              <><AlertCircle className="w-4 h-4 text-destructive" /> {shortageRowsCount} материала с недостиг</>
            ) : (
              <><CheckCircle2 className="w-4 h-4 text-green-500" /> Всички материали са достатъчни</>
            )}
          </div>
          <Button asChild>
            <a href={`/api/summary/${weekId}/export?token=${token}`} target="_blank" rel="noopener noreferrer">
              <Download className="w-4 h-4 mr-2" />
              Export to Excel
            </a>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Required — Urgent</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{totals.totalRequiredUrgent.toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Required — Future</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{totals.totalRequiredFuture.toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Stock</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totals.totalInStock.toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Future order (нето)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${totals.totalFutureOrder < 0 ? "text-destructive" : "text-green-600"}`}>
              {totals.totalFutureOrder > 0 ? "+" : ""}{totals.totalFutureOrder.toFixed(2)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="py-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Детайлна разбивка</CardTitle>
            <Button
              variant={shortagesOnly ? "destructive" : "outline"}
              size="sm"
              onClick={() => setShortagesOnly(v => !v)}
            >
              <AlertCircle className="w-4 h-4 mr-1.5" />
              {shortagesOnly ? `Само недостиг (${shortageRowsCount})` : "Покажи само недостиг"}
            </Button>
          </div>
        </CardHeader>
        <div className="rounded-b-md border-t overflow-x-auto">
          <Table className="min-w-max">
            <TableHeader className="bg-muted/80 sticky top-0 backdrop-blur-sm z-10">
              <TableRow>
                <TableHead className="w-[140px]">Part Number</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="w-[60px]">Unit</TableHead>
                <TableHead className="w-[110px] text-right text-orange-600">Req. Urgent</TableHead>
                <TableHead className="w-[110px] text-right text-blue-600">Req. Future</TableHead>
                <TableHead className="w-[100px] text-right">Stock 5</TableHead>
                <TableHead className="w-[100px] text-right">Stock 1B</TableHead>
                <TableHead className="w-[110px] text-right font-semibold">Total Stock</TableHead>
                <TableHead className="w-[120px] text-right">Urgent order</TableHead>
                <TableHead className="w-[120px] text-right">Future order</TableHead>
                <TableHead className="min-w-[160px]">Part of</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-24 text-center text-muted-foreground">
                    {shortagesOnly ? "Няма материали с недостиг." : "No materials required for this week's orders."}
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((row) => {
                  const urgentShortage = row.urgentOrder < 0;
                  const futureShortage = row.futureOrder < 0;
                  const anyShortage = urgentShortage || futureShortage;
                  return (
                    <TableRow key={row.materialId} className={anyShortage ? "bg-red-50/40 dark:bg-red-950/10" : ""}>
                      <TableCell className="font-medium font-mono text-sm">{row.partNumber}</TableCell>
                      <TableCell>{row.description}</TableCell>
                      <TableCell className="text-muted-foreground">{row.unit || "-"}</TableCell>
                      <TableCell className="text-right font-medium text-orange-600">{row.requiredUrgent.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-medium text-blue-600">{row.requiredFuture.toFixed(2)}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{(row.stock5 ?? 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{(row.stock1b ?? 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold">{row.inStock.toFixed(2)}</TableCell>
                      <TableCell className={`text-right font-semibold ${urgentShortage ? "text-destructive" : "text-green-600"}`}>
                        {row.urgentOrder > 0 ? "+" : ""}{row.urgentOrder.toFixed(2)}
                      </TableCell>
                      <TableCell className={`text-right font-bold ${futureShortage ? "text-destructive" : "text-green-600"}`}>
                        {row.futureOrder > 0 ? "+" : ""}{row.futureOrder.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{row.partOf || "—"}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
