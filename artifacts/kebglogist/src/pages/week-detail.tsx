import { useState, useMemo } from "react";
import { formatDateInAppTimezone } from "@/lib/timezone";
import { useParams, Link } from "wouter";
import {
  useGetWeek,
  useListOrders,
  useCreateOrder,
  useDeleteOrder,
  useListProducts,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, FileUp, Loader2, ListOrdered, CheckCircle2, AlertCircle, Trash2, Search, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";

type OrderType = "urgent" | "future";

interface PendingOrder {
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  type: OrderType;
}

interface FilePreview {
  headers: string[];
  rows: Record<string, unknown>[];
  totalRows: number;
}

const PN_PATTERNS = ["part number", "partnumber", "part_number", "материал", "артикул", "part no", "mat."];
const QTY_PATTERNS = ["нал", "свободн", "quantity", "qty", "stock"];

function autoDetectCol(headers: string[], patterns: string[]): string {
  for (const pat of patterns) {
    const found = headers.find(h => h.toLowerCase().includes(pat));
    if (found) return found;
  }
  return headers[0] ?? "";
}

export default function WeekDetail() {
  const params = useParams();
  const weekId = params.weekId;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { token, user } = useAuth();
  const role = user?.role || "logistic";
  const canManage = role === "admin" || role === "logistic";
  const { data: week, isLoading: isWeekLoading } = useGetWeek(weekId || "", { query: { enabled: !!weekId } as any });
  const { data: orders, isLoading: isOrdersLoading } = useListOrders({ weekId: weekId || "" }, { query: { enabled: !!weekId } as any });
  const isActiveWeek = week?.status === "active";
  const canEditWeek = canManage && isActiveWeek;

  const [productSearch, setProductSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<{ id: string; code: string; name: string } | null>(null);
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [manualQty, setManualQty] = useState("1");
  const [manualType, setManualType] = useState<OrderType>("urgent");
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);

  const [importDialogType, setImportDialogType] = useState<"file5" | "file1b" | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<FilePreview | null>(null);
  const [partNumCol, setPartNumCol] = useState("");
  const [qtyCol, setQtyCol] = useState("");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const { data: products } = useListProducts({});

  const filteredProducts = useMemo(() => {
    if (!products) return [];
    if (!productSearch) return products.slice(0, 20);
    const q = productSearch.toLowerCase();
    return products.filter(p => p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)).slice(0, 20);
  }, [products, productSearch]);

  const createOrderMutation = useCreateOrder();
  const deleteOrderMutation = useDeleteOrder();

  const openImportDialog = (type: "file5" | "file1b") => {
    setImportDialogType(type);
    setImportFile(null);
    setImportPreview(null);
    setPartNumCol("");
    setQtyCol("");
  };

  const closeImportDialog = () => {
    if (isImporting || isPreviewing) return;
    setImportDialogType(null);
    setImportFile(null);
    setImportPreview(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportFile(file);
    setImportPreview(null);
    setIsPreviewing(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const resp = await fetch("/api/inventory/file-preview", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      if (!resp.ok) throw new Error("Preview failed");
      const data: FilePreview = await resp.json();
      setImportPreview(data);
      setPartNumCol(autoDetectCol(data.headers, PN_PATTERNS));
      setQtyCol(autoDetectCol(data.headers, QTY_PATTERNS));
    } catch {
      toast({ title: "Неуспешна предварителна проверка на файла", variant: "destructive" });
      setImportFile(null);
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleImport = async () => {
    if (!importFile || !weekId || !partNumCol || !qtyCol) return;
    setIsImporting(true);
    const endpoint = importDialogType === "file5"
      ? "/api/inventory/import"
      : "/api/inventory/import-additions";
    try {
      const fd = new FormData();
      fd.append("file", importFile);
      fd.append("weekId", weekId);
      fd.append("partNumberCol", partNumCol);
      fd.append("quantityCol", qtyCol);
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const res = await resp.json();
      if (!resp.ok) {
        toast({ title: "Грешка при импорт", description: res.error, variant: "destructive" });
        return;
      }
      const descParts = [`Импортирани ${res.imported} реда`];
      if (res.materialsMissing > 0) descParts.push(`${res.materialsMissing} липсващи материала — ${res.materialsCreated} добавени`);
      if (res.skipped) descParts.push(`пропуснати ${res.skipped}`);
      toast({
        title: importDialogType === "file5" ? "File 5 импортиран" : "File 1B импортиран",
        description: descParts.join(", "),
      });
      queryClient.invalidateQueries({ queryKey: [`/api/weeks/${weekId}`] });
      closeImportDialog();
    } catch {
      toast({ title: "Грешка при импорт", variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  };

  const handleSelectProduct = (id: string, code: string, name: string) => {
    setSelectedProduct({ id, code, name });
    setProductSearch(`${code} — ${name}`);
    setShowProductDropdown(false);
  };

  const handleAddToPending = () => {
    if (!selectedProduct || !manualQty || Number(manualQty) <= 0) return;
    setPendingOrders(prev => [...prev, {
      productId: selectedProduct.id,
      productCode: selectedProduct.code,
      productName: selectedProduct.name,
      quantity: Number(manualQty),
      type: manualType,
    }]);
    setSelectedProduct(null);
    setProductSearch("");
    setManualQty("1");
    setManualType("urgent");
  };

  const handleRemovePending = (idx: number) => setPendingOrders(prev => prev.filter((_, i) => i !== idx));

  const handleConfirm = async () => {
    if (!weekId || pendingOrders.length === 0) return;
    setIsConfirming(true);
    try {
      for (const order of pendingOrders) {
        await new Promise<void>((resolve, reject) => {
          createOrderMutation.mutate(
            { data: { weekId, productId: order.productId, quantity: order.quantity, type: order.type } },
            { onSuccess: () => resolve(), onError: (e) => reject(e) }
          );
        });
      }
      toast({ title: "Поръчките са запазени", description: `${pendingOrders.length} поръчки` });
      setPendingOrders([]);
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
    } catch {
      toast({ title: "Грешка при запазване", variant: "destructive" });
    } finally {
      setIsConfirming(false);
    }
  };

  const handleDeleteOrder = (orderId: string) => {
    if (confirm("Изтрий тази поръчка?")) {
      deleteOrderMutation.mutate({ id: orderId }, {
        onSuccess: () => {
          toast({ title: "Поръчката е изтрита" });
          queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
        }
      });
    }
  };

  if (isWeekLoading) {
    return <div className="p-8 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>;
  }

  if (!week) return <div className="p-8">Week not found.</div>;

  const savedOrders = orders?.filter(o => o.type === "urgent" || o.type === "future") || [];

  const dialogTitle = importDialogType === "file5" ? "Импорт File 5 — Складова наличност" : "Импорт File 1B — Постъпления";

  const previewSampleValue = (col: string) => {
    if (!importPreview || !importPreview.rows[0]) return "—";
    return String(importPreview.rows[0][col] ?? "—");
  };

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-4">
          <Link href="/weekly">
            <Button variant="outline" size="icon"><ArrowLeft className="w-4 h-4" /></Button>
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl font-bold tracking-tight">{week.label}</h2>
              <Badge variant={week.status === "active" ? "default" : "secondary"}>{week.status}</Badge>
            </div>
            <p className="text-muted-foreground">Starts: {formatDateInAppTimezone(week.startDate)}</p>
          </div>
        </div>
        <Link href={`/summary/${week.id}`}>
          <Button size="lg" className="font-semibold shadow-md">
            <ListOrdered className="mr-2 w-5 h-5" />
            View Summary
          </Button>
        </Link>
      </div>

      {canManage && !isActiveWeek && (
        <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          Тази седмица е архивирана. Данните за наличности и поръчки са заключени и не могат да бъдат променяни, за да остане резултатът за тази седмица непроменен.
        </div>
      )}

      {canEditWeek && (
      <div className="grid gap-6 md:grid-cols-2">
        <Card className={week.inventoryImported ? "border-green-200 bg-green-50/10" : ""}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              1. Import Inventory — File 5
              {week.inventoryImported ? <CheckCircle2 className="w-5 h-5 text-green-500" /> : <AlertCircle className="w-5 h-5 text-orange-500" />}
            </CardTitle>
            <CardDescription>Качи File 5 — текуща складова наличност (заменя съществуващата)</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant={week.inventoryImported ? "outline" : "default"} className="w-full" onClick={() => openImportDialog("file5")}>
              <FileUp className="w-4 h-4 mr-2" />
              {week.inventoryImported ? "Re-import File 5" : "Import File 5"}
            </Button>
          </CardContent>
        </Card>

        <Card className={week.ordersImported ? "border-green-200 bg-green-50/10" : ""}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              2. Import Materials — File 1B
              {week.ordersImported ? <CheckCircle2 className="w-5 h-5 text-green-500" /> : <AlertCircle className="w-5 h-5 text-orange-500" />}
            </CardTitle>
            <CardDescription>Качи File 1B — постъпления тази седмица (добавя към наличността)</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant={week.ordersImported ? "outline" : "default"} className="w-full" onClick={() => openImportDialog("file1b")}>
              <FileUp className="w-4 h-4 mr-2" />
              {week.ordersImported ? "Re-import File 1B" : "Import File 1B"}
            </Button>
          </CardContent>
        </Card>
      </div>
      )}

      <Dialog open={importDialogType !== null} onOpenChange={(open) => { if (!open) closeImportDialog(); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Excel файл</Label>
              <div className="flex items-center gap-2">
                <input type="file" id="inv-file-input" className="hidden" accept=".xlsx,.xls" onChange={handleFileChange} />
                <label htmlFor="inv-file-input" className="flex-1">
                  <Button variant="outline" asChild className="w-full justify-start" disabled={isPreviewing}>
                    <span>
                      {isPreviewing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileUp className="w-4 h-4 mr-2" />}
                      {importFile ? importFile.name : "Избери файл..."}
                    </span>
                  </Button>
                </label>
                {importFile && !isPreviewing && (
                  <Button variant="ghost" size="icon" onClick={() => { setImportFile(null); setImportPreview(null); }}>
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>

            {importPreview && (
              <>
                <p className="text-xs text-muted-foreground">
                  Открити <span className="font-semibold text-foreground">{importPreview.headers.length}</span> колони, <span className="font-semibold text-foreground">{importPreview.totalRows}</span> реда. Избери коя колона съответства на Партиден номер и Количество:
                </p>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Партиден номер (Part Number)</Label>
                    <Select value={partNumCol} onValueChange={setPartNumCol}>
                      <SelectTrigger>
                        <SelectValue placeholder="Избери колона..." />
                      </SelectTrigger>
                      <SelectContent>
                        {importPreview.headers.map(h => (
                          <SelectItem key={h} value={h}>{h}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {partNumCol && (
                      <p className="text-xs text-muted-foreground">
                        Пример: <span className="font-mono font-semibold text-foreground">{previewSampleValue(partNumCol)}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>Количество</Label>
                    <Select value={qtyCol} onValueChange={setQtyCol}>
                      <SelectTrigger>
                        <SelectValue placeholder="Избери колона..." />
                      </SelectTrigger>
                      <SelectContent>
                        {importPreview.headers.map(h => (
                          <SelectItem key={h} value={h}>{h}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {qtyCol && (
                      <p className="text-xs text-muted-foreground">
                        Пример: <span className="font-mono font-semibold text-foreground">{previewSampleValue(qtyCol)}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-md border overflow-auto max-h-40">
                  <table className="w-full text-xs">
                    <thead className="bg-muted sticky top-0">
                      <tr>
                        {importPreview.headers.map(h => (
                          <th key={h} className={`px-2 py-1.5 text-left font-medium whitespace-nowrap ${h === partNumCol || h === qtyCol ? "bg-blue-50 text-blue-700" : ""}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {importPreview.rows.map((row, i) => (
                        <tr key={i} className="border-t">
                          {importPreview.headers.map(h => (
                            <td key={h} className={`px-2 py-1 whitespace-nowrap ${h === partNumCol || h === qtyCol ? "bg-blue-50/50 font-semibold" : ""}`}>
                              {String(row[h] ?? "")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeImportDialog} disabled={isImporting || isPreviewing}>Отказ</Button>
            <Button
              onClick={handleImport}
              disabled={!importFile || !importPreview || !partNumCol || !qtyCol || isImporting}
            >
              {isImporting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Импортиране...</> : "Импортирай"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {canEditWeek && (
      <Card>
        <CardHeader>
          <CardTitle>3. Enter Production Orders</CardTitle>
          <CardDescription>Select products and enter urgent or future order quantities</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 space-y-1 relative">
              <label className="text-sm font-medium">Product</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8 pr-8"
                  placeholder="Search product by code or name..."
                  value={productSearch}
                  onChange={(e) => { setProductSearch(e.target.value); setSelectedProduct(null); setShowProductDropdown(true); }}
                  onFocus={() => setShowProductDropdown(true)}
                  onBlur={() => setTimeout(() => setShowProductDropdown(false), 150)}
                />
                {productSearch && (
                  <button className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground" onClick={() => { setProductSearch(""); setSelectedProduct(null); }}>
                    <X className="h-4 w-4" />
                  </button>
                )}
                {showProductDropdown && filteredProducts.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg max-h-48 overflow-y-auto">
                    {filteredProducts.map((p) => (
                      <button key={p.id} className="w-full px-3 py-2 text-left hover:bg-muted transition-colors flex items-center gap-3" onClick={() => handleSelectProduct(p.id, p.code, p.name)}>
                        <span className="font-mono text-sm text-muted-foreground w-24 shrink-0">{p.code}</span>
                        <span className="text-sm truncate">{p.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {selectedProduct && <p className="text-xs text-green-600 font-medium">✓ {selectedProduct.code} — {selectedProduct.name}</p>}
            </div>

            <div className="w-28 space-y-1">
              <label className="text-sm font-medium">Quantity</label>
              <Input type="number" min="1" step="1" value={manualQty} onChange={(e) => setManualQty(e.target.value)} />
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Type</label>
              <div className="flex gap-1 border rounded-md overflow-hidden">
                <button className={`px-3 py-2 text-sm font-medium transition-colors ${manualType === "urgent" ? "bg-destructive text-destructive-foreground" : "hover:bg-muted"}`} onClick={() => setManualType("urgent")}>Urgent</button>
                <button className={`px-3 py-2 text-sm font-medium transition-colors ${manualType === "future" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`} onClick={() => setManualType("future")}>Future</button>
              </div>
            </div>

            <Button onClick={handleAddToPending} disabled={!selectedProduct || !manualQty || Number(manualQty) <= 0} variant="secondary">
              Add to List
            </Button>
          </div>

          {pendingOrders.length > 0 && (
            <div className="rounded-md border bg-muted/30">
              <div className="px-4 py-2 border-b text-sm font-semibold text-muted-foreground">Pending orders ({pendingOrders.length}) — not yet saved</div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Product Code</TableHead>
                    <TableHead>Product Name</TableHead>
                    <TableHead className="text-right">Quantity</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingOrders.map((o, idx) => (
                    <TableRow key={idx}>
                      <TableCell><Badge variant={o.type === "urgent" ? "destructive" : "default"}>{o.type}</Badge></TableCell>
                      <TableCell className="font-mono text-sm">{o.productCode}</TableCell>
                      <TableCell>{o.productName}</TableCell>
                      <TableCell className="text-right font-medium">{o.quantity}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => handleRemovePending(idx)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="px-4 py-3 border-t flex justify-end">
                <Button onClick={handleConfirm} disabled={isConfirming} className="font-semibold">
                  {isConfirming && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Confirm — Save All Orders
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Saved Orders</CardTitle>
          <CardDescription>Confirmed urgent and future orders for this week</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-[100px]">Type</TableHead>
                  <TableHead className="w-[140px]">Product Code</TableHead>
                  <TableHead>Product Name</TableHead>
                  <TableHead className="w-[100px] text-right">Quantity</TableHead>
                  {canEditWeek && <TableHead className="w-[60px] text-right">Del</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isOrdersLoading ? (
                  <TableRow><TableCell colSpan={5} className="h-24 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" /></TableCell></TableRow>
                ) : savedOrders.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="h-20 text-center text-muted-foreground text-sm">No orders saved yet. Add products above and click Confirm.</TableCell></TableRow>
                ) : (
                  savedOrders.map((order) => (
                    <TableRow key={order.id} className="group">
                      <TableCell><Badge variant={order.type === "urgent" ? "destructive" : "default"}>{order.type}</Badge></TableCell>
                      <TableCell className="font-mono text-sm">{order.productCode}</TableCell>
                      <TableCell>{order.productName}</TableCell>
                      <TableCell className="text-right font-medium">{order.quantity}</TableCell>
                      {canEditWeek && (
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity text-destructive" onClick={() => handleDeleteOrder(order.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
