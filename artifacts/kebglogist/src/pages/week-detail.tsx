import { useState, useMemo } from "react";
import { useParams, Link } from "wouter";
import { 
  useGetWeek, 
  useListOrders, 
  useImportInventory, 
  useImportInventoryAdditions,
  useCreateOrder,
  useDeleteOrder,
  useListProducts,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ArrowLeft, FileUp, Loader2, ListOrdered, CheckCircle2, AlertCircle, Trash2, Search, X, ChevronDown } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

type OrderType = "urgent" | "future";

interface PendingOrder {
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  type: OrderType;
}

export default function WeekDetail() {
  const params = useParams();
  const weekId = params.weekId;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [productSearch, setProductSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<{ id: string; code: string; name: string } | null>(null);
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [manualQty, setManualQty] = useState("1");
  const [manualType, setManualType] = useState<OrderType>("urgent");
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);

  const { data: week, isLoading: isWeekLoading } = useGetWeek(
    weekId || "",
    { query: { enabled: !!weekId } }
  );

  const { data: orders, isLoading: isOrdersLoading } = useListOrders(
    { weekId: weekId || "" },
    { query: { enabled: !!weekId } }
  );

  const { data: products } = useListProducts({});

  const filteredProducts = useMemo(() => {
    if (!products) return [];
    if (!productSearch) return products.slice(0, 20);
    const q = productSearch.toLowerCase();
    return products.filter(
      p => p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
    ).slice(0, 20);
  }, [products, productSearch]);

  const importInvMutation = useImportInventory();
  const importFile1BMutation = useImportInventoryAdditions();
  const createOrderMutation = useCreateOrder();
  const deleteOrderMutation = useDeleteOrder();

  const handleInventoryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !weekId) return;

    importInvMutation.mutate(
      { data: { file, weekId } },
      {
        onSuccess: (res) => {
          if (res.imported === 0 && res.fileHeaders && res.fileHeaders.length > 0) {
            toast({
              title: "Нищо не е импортирано",
              description: `Открити колони: ${res.fileHeaders.join(", ")}`,
              variant: "destructive",
            });
          } else {
            toast({ title: "File 5 импортиран", description: `Импортирани ${res.imported} материала${res.skipped ? `, пропуснати ${res.skipped}` : ""}` });
          }
          queryClient.invalidateQueries({ queryKey: [`/api/weeks/${weekId}`] });
        },
        onError: () => {
          toast({ title: "Грешка при импорт", variant: "destructive" });
        }
      }
    );
    e.target.value = '';
  };

  const handleFile1BUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !weekId) return;

    importFile1BMutation.mutate(
      { data: { file, weekId } },
      {
        onSuccess: (res) => {
          if (res.imported === 0 && res.fileHeaders && res.fileHeaders.length > 0) {
            toast({
              title: "Нищо не е импортирано",
              description: `Открити колони: ${res.fileHeaders.join(", ")}`,
              variant: "destructive",
            });
          } else {
            toast({ title: "File 1B импортиран", description: `Добавени ${res.imported} количества${res.skipped ? `, пропуснати ${res.skipped}` : ""}` });
          }
          queryClient.invalidateQueries({ queryKey: [`/api/weeks/${weekId}`] });
        },
        onError: () => {
          toast({ title: "Грешка при импорт", variant: "destructive" });
        }
      }
    );
    e.target.value = '';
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

  const handleRemovePending = (idx: number) => {
    setPendingOrders(prev => prev.filter((_, i) => i !== idx));
  };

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
      toast({ title: "Orders confirmed", description: `${pendingOrders.length} order(s) saved` });
      setPendingOrders([]);
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
    } catch {
      toast({ title: "Some orders failed to save", variant: "destructive" });
    } finally {
      setIsConfirming(false);
    }
  };

  const handleDeleteOrder = (orderId: string) => {
    if (confirm("Delete this order?")) {
      deleteOrderMutation.mutate(
        { id: orderId },
        {
          onSuccess: () => {
            toast({ title: "Order deleted" });
            queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
          }
        }
      );
    }
  };

  if (isWeekLoading) {
    return (
      <div className="p-8 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!week) return <div className="p-8">Week not found.</div>;

  const savedOrders = orders?.filter(o => o.type === "urgent" || o.type === "future") || [];

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-4">
          <Link href="/weekly">
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl font-bold tracking-tight">{week.label}</h2>
              <Badge variant={week.status === "active" ? "default" : "secondary"}>
                {week.status}
              </Badge>
            </div>
            <p className="text-muted-foreground">Starts: {new Date(week.startDate).toLocaleDateString()}</p>
          </div>
        </div>
        <Link href={`/summary/${week.id}`}>
          <Button size="lg" className="font-semibold shadow-md">
            <ListOrdered className="mr-2 w-5 h-5" />
            View Summary
          </Button>
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className={week.inventoryImported ? "border-green-200 bg-green-50/10" : ""}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              1. Import Inventory — File 5
              {week.inventoryImported ? (
                <CheckCircle2 className="w-5 h-5 text-green-500" />
              ) : (
                <AlertCircle className="w-5 h-5 text-orange-500" />
              )}
            </CardTitle>
            <CardDescription>Upload File 5 containing current warehouse stock levels</CardDescription>
          </CardHeader>
          <CardContent>
            <input type="file" id="file-upload-inv" className="hidden" accept=".xlsx,.xls" onChange={handleInventoryUpload} />
            <label htmlFor="file-upload-inv">
              <Button variant={week.inventoryImported ? "outline" : "default"} className="w-full" asChild disabled={importInvMutation.isPending}>
                <span>
                  {importInvMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileUp className="w-4 h-4 mr-2" />}
                  {week.inventoryImported ? "Re-import File 5" : "Import File 5"}
                </span>
              </Button>
            </label>
          </CardContent>
        </Card>

        <Card className={week.ordersImported ? "border-green-200 bg-green-50/10" : ""}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              2. Import Materials — File 1B
              {week.ordersImported ? (
                <CheckCircle2 className="w-5 h-5 text-green-500" />
              ) : (
                <AlertCircle className="w-5 h-5 text-orange-500" />
              )}
            </CardTitle>
            <CardDescription>Upload File 1B — materials to receive this week (added to existing stock)</CardDescription>
          </CardHeader>
          <CardContent>
            <input type="file" id="file-upload-1b" className="hidden" accept=".xlsx,.xls" onChange={handleFile1BUpload} />
            <label htmlFor="file-upload-1b">
              <Button variant={week.ordersImported ? "outline" : "default"} className="w-full" asChild disabled={importFile1BMutation.isPending}>
                <span>
                  {importFile1BMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileUp className="w-4 h-4 mr-2" />}
                  {week.ordersImported ? "Re-import File 1B" : "Import File 1B"}
                </span>
              </Button>
            </label>
          </CardContent>
        </Card>
      </div>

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
                  onChange={(e) => {
                    setProductSearch(e.target.value);
                    setSelectedProduct(null);
                    setShowProductDropdown(true);
                  }}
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
                      <button
                        key={p.id}
                        className="w-full px-3 py-2 text-left hover:bg-muted transition-colors flex items-center gap-3"
                        onClick={() => handleSelectProduct(p.id, p.code, p.name)}
                      >
                        <span className="font-mono text-sm text-muted-foreground w-24 shrink-0">{p.code}</span>
                        <span className="text-sm truncate">{p.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {selectedProduct && (
                <p className="text-xs text-green-600 font-medium">✓ {selectedProduct.code} — {selectedProduct.name}</p>
              )}
            </div>

            <div className="w-28 space-y-1">
              <label className="text-sm font-medium">Quantity</label>
              <Input type="number" min="1" step="1" value={manualQty} onChange={(e) => setManualQty(e.target.value)} />
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Type</label>
              <div className="flex gap-1 border rounded-md overflow-hidden">
                <button
                  className={`px-3 py-2 text-sm font-medium transition-colors ${manualType === "urgent" ? "bg-destructive text-destructive-foreground" : "hover:bg-muted"}`}
                  onClick={() => setManualType("urgent")}
                >
                  Urgent
                </button>
                <button
                  className={`px-3 py-2 text-sm font-medium transition-colors ${manualType === "future" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                  onClick={() => setManualType("future")}
                >
                  Future
                </button>
              </div>
            </div>

            <Button
              onClick={handleAddToPending}
              disabled={!selectedProduct || !manualQty || Number(manualQty) <= 0}
              variant="secondary"
            >
              Add to List
            </Button>
          </div>

          {pendingOrders.length > 0 && (
            <div className="rounded-md border bg-muted/30">
              <div className="px-4 py-2 border-b text-sm font-semibold text-muted-foreground">
                Pending orders ({pendingOrders.length}) — not yet saved
              </div>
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
                      <TableCell>
                        <Badge variant={o.type === "urgent" ? "destructive" : "default"}>{o.type}</Badge>
                      </TableCell>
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
                  <TableHead className="w-[60px] text-right">Del</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isOrdersLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : savedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-20 text-center text-muted-foreground text-sm">
                      No orders saved yet. Add products above and click Confirm.
                    </TableCell>
                  </TableRow>
                ) : (
                  savedOrders.map((order) => (
                    <TableRow key={order.id} className="group">
                      <TableCell>
                        <Badge variant={order.type === "urgent" ? "destructive" : "default"}>{order.type}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm">{order.productCode}</TableCell>
                      <TableCell>{order.productName}</TableCell>
                      <TableCell className="text-right font-medium">{order.quantity}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity text-destructive" onClick={() => handleDeleteOrder(order.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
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
