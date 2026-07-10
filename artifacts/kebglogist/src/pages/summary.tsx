import { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "wouter";
import { useGetMaterialSummary, useGetWeek } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Loader2, Download, AlertCircle, CheckCircle2, Save } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { nowInAppTimezone } from "@/lib/timezone";

type ResponseType = "quantity" | "in_clarification" | "cw_week";

interface PurchasingResponseState {
  responseType: ResponseType | null;
  quantity: number | null;
  cwWeek: number | null;
  dirty?: boolean;
}

function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function getUpcomingWeeks(count = 10): { week: number; label: string }[] {
  const current = getISOWeekNumber(nowInAppTimezone());
  return Array.from({ length: count }, (_, i) => ({ week: current + i, label: `CW${current + i}` }));
}

const upcomingWeeks = getUpcomingWeeks(10);

function PurchasingReadOnly({ resp }: { resp?: PurchasingResponseState }) {
  if (!resp?.responseType) return <span className="text-muted-foreground text-xs">—</span>;
  if (resp.responseType === "quantity")
    return <span className="text-sm">Qty: <span className="font-mono font-medium">{resp.quantity?.toFixed(2) ?? "—"}</span></span>;
  if (resp.responseType === "in_clarification")
    return <span className="text-sm text-orange-600 font-medium">In clarification</span>;
  if (resp.responseType === "cw_week")
    return <span className="text-sm text-blue-600 font-medium">CW{resp.cwWeek}</span>;
  return null;
}

export default function Summary() {
  const params = useParams();
  const weekId = params.weekId;
  const { token, user } = useAuth();
  const { toast } = useToast();
  const [shortagesOnly, setShortagesOnly] = useState(false);
  const [responses, setResponses] = useState<Record<string, PurchasingResponseState>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});

  const role = user?.role || "logistic";

  const { data: week, isLoading: isWeekLoading } = useGetWeek(weekId || "", { query: { enabled: !!weekId } as any });
  const { data: summary, isLoading: isSummaryLoading } = useGetMaterialSummary(weekId || "", { query: { enabled: !!weekId } as any });

  const isActiveWeek = week?.status === "active";
  const canEditPurchasing = (role === "purchasing" || role === "admin") && isActiveWeek;

  useEffect(() => {
    if (!weekId || !token) return;
    fetch(`/api/purchasing-responses?weekId=${weekId}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then((data: Array<{ materialId: string; responseType: string; quantity: number | null; cwWeek: number | null }>) => {
        const map: Record<string, PurchasingResponseState> = {};
        for (const r of data) {
          map[r.materialId] = { responseType: r.responseType as ResponseType, quantity: r.quantity, cwWeek: r.cwWeek };
        }
        setResponses(map);
      })
      .catch(() => {});
  }, [weekId, token]);

  const saveResponse = useCallback(async (materialId: string, state: PurchasingResponseState) => {
    if (!weekId || !token) return;
    setSaving(prev => ({ ...prev, [materialId]: true }));
    try {
      await fetch("/api/purchasing-responses", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ weekId, materialId, responseType: state.responseType, quantity: state.quantity, cwWeek: state.cwWeek }),
      });
      setResponses(prev => ({ ...prev, [materialId]: { ...state, dirty: false } }));
    } catch {
      toast({ title: "Failed to save", variant: "destructive" });
    } finally {
      setSaving(prev => ({ ...prev, [materialId]: false }));
    }
  }, [weekId, token, toast]);

  const deleteResponse = useCallback(async (materialId: string) => {
    if (!weekId || !token) return;
    setSaving(prev => ({ ...prev, [materialId]: true }));
    try {
      await fetch(`/api/purchasing-responses/${weekId}/${materialId}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      setResponses(prev => { const next = { ...prev }; delete next[materialId]; return next; });
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    } finally {
      setSaving(prev => ({ ...prev, [materialId]: false }));
    }
  }, [weekId, token, toast]);

  const handleTypeChange = useCallback((materialId: string, value: string) => {
    if (value === "none") { deleteResponse(materialId); return; }
    const next: PurchasingResponseState = {
      responseType: value as ResponseType,
      quantity: null,
      cwWeek: value === "cw_week" ? upcomingWeeks[1]?.week ?? null : null,
    };
    setResponses(prev => ({ ...prev, [materialId]: next }));
    if (value !== "quantity") saveResponse(materialId, next);
  }, [deleteResponse, saveResponse]);

  const handleQuantityChange = useCallback((materialId: string, val: string) => {
    const qty = val === "" ? null : parseFloat(val);
    setResponses(prev => ({ ...prev, [materialId]: { ...prev[materialId], quantity: qty, dirty: true } }));
  }, []);

  const handleQuantityBlur = useCallback((materialId: string) => {
    const current = responses[materialId];
    if (current?.dirty) saveResponse(materialId, { ...current, dirty: false });
  }, [responses, saveResponse]);

  const handleCwWeekChange = useCallback((materialId: string, week: number) => {
    const next: PurchasingResponseState = { ...responses[materialId], cwWeek: week };
    setResponses(prev => ({ ...prev, [materialId]: next }));
    saveResponse(materialId, next);
  }, [responses, saveResponse]);

  if (isSummaryLoading || isWeekLoading) {
    return <div className="p-8 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>;
  }

  if (!summary || !week) return <div className="p-8">Summary not found.</div>;

  const totals = summary.totals;
  const shortageRowsCount = summary.rows.filter(r => r.urgentOrder < 0 || r.futureOrder < 0).length;
  const visibleRows = shortagesOnly ? summary.rows.filter(r => r.urgentOrder < 0 || r.futureOrder < 0) : summary.rows;

  return (
    <div className="p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {role !== "purchasing" && (
            <Link href={`/weekly/${weekId}`}>
              <Button variant="outline" size="icon"><ArrowLeft className="w-4 h-4" /></Button>
            </Link>
          )}
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Material Summary</h2>
            <p className="text-muted-foreground">Requirements for {summary.weekLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 bg-background border rounded-md text-sm font-medium flex items-center gap-2">
            {shortageRowsCount > 0
              ? <><AlertCircle className="w-4 h-4 text-destructive" /> {shortageRowsCount} material(s) with shortage</>
              : <><CheckCircle2 className="w-4 h-4 text-green-500" /> All materials are sufficient</>
            }
          </div>
          <Button onClick={async () => {
            const res = await fetch(`/api/summary/${weekId}/export`, { headers: { Authorization: `Bearer ${token}` } });
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a"); a.href = url; a.download = `summary-${summary?.weekLabel ?? weekId}.xlsx`; a.click();
            URL.revokeObjectURL(url);
          }}>
            <Download className="w-4 h-4 mr-2" />Export to Excel
          </Button>
        </div>
      </div>

      {!isActiveWeek && (
        <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          This week is archived. The result is frozen and supplier responses can no longer be edited.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Required — Urgent</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-orange-600">{totals.totalRequiredUrgent.toFixed(2)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Required — Future</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-blue-600">{totals.totalRequiredFuture.toFixed(2)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Total Stock</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{totals.totalInStock.toFixed(2)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Future order (net)</CardTitle></CardHeader>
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
            <CardTitle className="text-lg">Detailed breakdown</CardTitle>
            <Button variant={shortagesOnly ? "destructive" : "outline"} size="sm" onClick={() => setShortagesOnly(v => !v)}>
              <AlertCircle className="w-4 h-4 mr-1.5" />
              {shortagesOnly ? `Shortages only (${shortageRowsCount})` : "Show shortages only"}
            </Button>
          </div>
        </CardHeader>
        <div className="rounded-b-md border-t overflow-x-auto">
          <Table className="min-w-max">
            <TableHeader className="bg-muted/80 sticky top-0 backdrop-blur-sm z-10">
              <TableRow>
                <TableHead className="w-[140px]">Part Number</TableHead>
                <TableHead className="min-w-[200px]">Description</TableHead>
                <TableHead className="w-[60px]">Unit</TableHead>
                <TableHead className="w-[110px] text-right text-orange-600">Req. Urgent</TableHead>
                <TableHead className="w-[110px] text-right text-blue-600">Req. Future</TableHead>
                <TableHead className="w-[100px] text-right">Stock 5</TableHead>
                <TableHead className="w-[100px] text-right">Stock 1B</TableHead>
                <TableHead className="w-[110px] text-right font-semibold">Total Stock</TableHead>
                <TableHead className="w-[120px] text-right">Urgent order</TableHead>
                <TableHead className="w-[120px] text-right">Future order</TableHead>
                <TableHead className="min-w-[160px]">Used in</TableHead>
                <TableHead className="min-w-[200px]">Purchasing response</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-24 text-center text-muted-foreground">
                    {shortagesOnly ? "No materials with shortage." : "No materials required for this week's orders."}
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((row) => {
                  const urgentShortage = row.urgentOrder < 0;
                  const futureShortage = row.futureOrder < 0;
                  const anyShortage = urgentShortage || futureShortage;
                  const resp = responses[row.materialId];
                  const isSaving = saving[row.materialId];

                  return (
                    <TableRow key={row.materialId} className={anyShortage ? "bg-red-50/40 dark:bg-red-950/10" : ""}>
                      <TableCell className="font-medium font-mono text-sm">{row.partNumber}</TableCell>
                      <TableCell>{row.description}</TableCell>
                      <TableCell className="text-muted-foreground">{row.unit || "-"}</TableCell>
                      <TableCell className="text-right font-medium text-orange-600">{row.requiredUrgent.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-medium text-blue-600">{row.requiredFuture.toFixed(2)}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{row.stock5.toFixed(2)}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{row.stock1b.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold">{row.inStock.toFixed(2)}</TableCell>
                      <TableCell className={`text-right font-semibold ${urgentShortage ? "text-destructive" : "text-green-600"}`}>
                        {row.urgentOrder > 0 ? "+" : ""}{row.urgentOrder.toFixed(2)}
                      </TableCell>
                      <TableCell className={`text-right font-bold ${futureShortage ? "text-destructive" : "text-green-600"}`}>
                        {row.futureOrder > 0 ? "+" : ""}{row.futureOrder.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{row.partOf || "—"}</TableCell>
                      <TableCell>
                        {!canEditPurchasing ? (
                          <div className="py-1 px-1">
                            <PurchasingReadOnly resp={resp} />
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1.5 py-1">
                            <div className="flex items-center gap-1.5">
                              <Select value={resp?.responseType ?? "none"} onValueChange={(v) => handleTypeChange(row.materialId, v)}>
                                <SelectTrigger className="h-7 text-xs flex-1"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">—</SelectItem>
                                  <SelectItem value="quantity">Quantity</SelectItem>
                                  <SelectItem value="in_clarification">In clarification</SelectItem>
                                  <SelectItem value="cw_week">CW week</SelectItem>
                                </SelectContent>
                              </Select>
                              {isSaving && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground shrink-0" />}
                            </div>
                            {resp?.responseType === "quantity" && (
                              <div className="flex items-center gap-1">
                                <Input
                                  type="number" min={0} className="h-7 text-xs"
                                  placeholder="Quantity..."
                                  value={resp.quantity ?? ""}
                                  onChange={(e) => handleQuantityChange(row.materialId, e.target.value)}
                                  onBlur={() => handleQuantityBlur(row.materialId)}
                                />
                                {resp.dirty && (
                                  <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0"
                                    onClick={() => saveResponse(row.materialId, { ...resp, dirty: false })}>
                                    <Save className="w-3 h-3" />
                                  </Button>
                                )}
                              </div>
                            )}
                            {resp?.responseType === "cw_week" && (
                              <Select value={resp.cwWeek != null ? String(resp.cwWeek) : ""} onValueChange={(v) => handleCwWeekChange(row.materialId, Number(v))}>
                                <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Select week" /></SelectTrigger>
                                <SelectContent>
                                  {upcomingWeeks.map(w => <SelectItem key={w.week} value={String(w.week)}>{w.label}</SelectItem>)}
                                </SelectContent>
                              </Select>
                            )}
                          </div>
                        )}
                      </TableCell>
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
