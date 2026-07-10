import { useState, useEffect } from "react";
import { useGetCurrentWeek, useGetMaterialSummary, useListWeeks } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { Calendar, PlusCircle, Loader2, AlertTriangle, Download } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import type { SummaryRow } from "@workspace/api-client-react";
import { nowInAppTimezone } from "@/lib/timezone";

type ResponseType = "quantity" | "in_clarification" | "cw_week";
interface PurchasingResponse {
  materialId: string;
  responseType: ResponseType;
  quantity: number | null;
  cwWeek: number | null;
}

function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

interface RiskResult {
  urgentOK: boolean;
  futureOK: boolean;
  urgentDeficit: number;
  futureDeficit: number;
}

function computeRisk(row: SummaryRow, resp: PurchasingResponse | null): RiskResult {
  const urgentNeeded = Math.max(0, -row.urgentOrder);
  const futureNeeded = Math.max(0, -row.futureOrder);
  const totalNeeded = urgentNeeded + futureNeeded;

  if (!resp) {
    return {
      urgentOK: urgentNeeded === 0,
      futureOK: totalNeeded === 0,
      urgentDeficit: urgentNeeded,
      futureDeficit: futureNeeded,
    };
  }

  if (resp.responseType === "cw_week") {
    const currentWeek = getISOWeekNumber(nowInAppTimezone());
    const nextWeek = currentWeek + 1;
    const cw = resp.cwWeek ?? 0;
    if (cw === nextWeek) {
      return { urgentOK: false, futureOK: true, urgentDeficit: urgentNeeded, futureDeficit: 0 };
    }
    return { urgentOK: false, futureOK: false, urgentDeficit: urgentNeeded, futureDeficit: futureNeeded };
  }

  const qty = resp.responseType === "in_clarification" ? 0 : (resp.quantity ?? 0);
  const urgentOK = qty >= urgentNeeded;
  const futureOK = qty >= totalNeeded;

  return {
    urgentOK,
    futureOK,
    urgentDeficit: urgentOK ? 0 : urgentNeeded - qty,
    futureDeficit: futureOK ? 0 : futureNeeded,
  };
}

export default function Dashboard() {
  const { token } = useAuth();
  const { data: currentWeek, isLoading: isLoadingWeek } = useGetCurrentWeek();
  const { data: weeks, isLoading: isLoadingWeeks } = useListWeeks();

  const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedWeekId && currentWeek?.id) {
      setSelectedWeekId(currentWeek.id);
    }
  }, [currentWeek?.id, selectedWeekId]);

  const sortedWeeks = [...(weeks || [])].sort(
    (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
  );

  const selectedWeek = sortedWeeks.find(w => w.id === selectedWeekId) || currentWeek;
  const weekId = selectedWeek?.id;

  const { data: summary, isLoading: isLoadingSummary } = useGetMaterialSummary(
    weekId || "",
    { query: { enabled: !!weekId } as any }
  );

  const [purchasingResponses, setPurchasingResponses] = useState<PurchasingResponse[]>([]);
  const [loadingResponses, setLoadingResponses] = useState(false);

  useEffect(() => {
    if (!weekId || !token) return;
    setLoadingResponses(true);
    fetch(`/api/purchasing-responses?weekId=${weekId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then((data: PurchasingResponse[]) => setPurchasingResponses(data))
      .catch(() => {})
      .finally(() => setLoadingResponses(false));
  }, [weekId, token]);

  if (isLoadingWeek || isLoadingWeeks) {
    return (
      <div className="p-8 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!selectedWeek) {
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

  const responseMap = new Map<string, PurchasingResponse>(
    purchasingResponses.map(r => [r.materialId, r])
  );

  const atRiskRows: Array<{
    row: SummaryRow;
    risk: RiskResult;
  }> = [];

  if (summary) {
    for (const row of summary.rows) {
      const resp = responseMap.get(row.materialId);
      const risk = computeRisk(row, resp ?? null);
      if (!risk.urgentOK || !risk.futureOK) {
        atRiskRows.push({ row, risk });
      }
    }
  }

  const isLoading = isLoadingSummary || loadingResponses;

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
          <p className="text-muted-foreground">Materials at risk — {selectedWeek.label}</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={selectedWeek.id} onValueChange={(id) => setSelectedWeekId(id)}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sortedWeeks.map((w) => (
                <SelectItem key={w.id} value={w.id}>
                  <span className={currentWeek?.id !== w.id ? "text-muted-foreground" : ""}>
                    {w.label}
                    {currentWeek?.id === w.id ? " (current)" : " (archived)"}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Link href={`/weekly/${selectedWeek.id}`}>
            <Button variant="outline">Manage Week</Button>
          </Link>
          <Link href={`/summary/${selectedWeek.id}`}>
            <Button>View Summary</Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader className="py-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-destructive" />
            <CardTitle className="text-lg">Materials at risk</CardTitle>
            {!isLoading && (
              <span className="text-sm text-muted-foreground">
                {atRiskRows.length === 0 ? "No materials at risk" : `${atRiskRows.length} material(s)`}
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              disabled={atRiskRows.length === 0}
              onClick={async () => {
                const res = await fetch(`/api/summary/${selectedWeek.id}/at-risk-export`, {
                  headers: { Authorization: `Bearer ${token}` },
                });
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `materials-at-risk-${selectedWeek.label}.xlsx`;
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              <Download className="w-4 h-4 mr-2" />
              Export to Excel
            </Button>
          </div>
          <CardDescription>
            Based on Purchasing responses — materials we will receive less of than requested
          </CardDescription>
        </CardHeader>
        <div className="border-t overflow-x-auto">
          <Table className="min-w-max">
            <TableHeader className="bg-muted/80 sticky top-0 backdrop-blur-sm z-10">
              <TableRow>
                <TableHead className="w-[140px]">Material</TableHead>
                <TableHead className="min-w-[200px]">Description</TableHead>
                <TableHead className="min-w-[200px]">Products at risk</TableHead>
                <TableHead className="w-[130px] text-right text-orange-600">Urgent</TableHead>
                <TableHead className="w-[130px] text-right text-blue-600">Future</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
                  </TableCell>
                </TableRow>
              ) : atRiskRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                    {purchasingResponses.length === 0
                      ? "No Purchasing responses entered yet in the Summary."
                      : "All materials with responses will be received on time."}
                  </TableCell>
                </TableRow>
              ) : (
                atRiskRows.map(({ row, risk }) => (
                  <TableRow key={row.materialId} className="bg-red-50/30 dark:bg-red-950/10">
                    <TableCell className="font-medium font-mono text-sm">{row.partNumber}</TableCell>
                    <TableCell className="text-sm">{row.description}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{row.partOf || "—"}</TableCell>
                    <TableCell className="text-right font-semibold">
                      {risk.urgentOK ? (
                        <span className="text-green-600">OK</span>
                      ) : (
                        <span className="text-destructive">-{risk.urgentDeficit.toFixed(2)}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {risk.futureOK ? (
                        <span className="text-green-600">OK</span>
                      ) : (
                        <span className="text-destructive">-{risk.futureDeficit.toFixed(2)}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
