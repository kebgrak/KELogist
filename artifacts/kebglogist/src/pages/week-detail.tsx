import { useState } from "react";
import { useParams, Link } from "wouter";
import { 
  useGetWeek, 
  useListOrders, 
  useImportInventory, 
  useImportOrders,
  useCreateOrder,
  useDeleteOrder
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, FileUp, Loader2, ListOrdered, CheckCircle2, AlertCircle, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function WeekDetail() {
  const params = useParams();
  const weekId = params.weekId;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [isAddOrderOpen, setIsAddOrderOpen] = useState(false);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [orderType, setOrderType] = useState<"urgent" | "future">("urgent");

  const { data: week, isLoading: isWeekLoading } = useGetWeek(
    weekId || "",
    { query: { enabled: !!weekId } }
  );

  const { data: orders, isLoading: isOrdersLoading } = useListOrders(
    { weekId: weekId || "" },
    { query: { enabled: !!weekId } }
  );

  const importInvMutation = useImportInventory();
  const importOrdersMutation = useImportOrders();
  const createOrderMutation = useCreateOrder();
  const deleteOrderMutation = useDeleteOrder();

  const handleInventoryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !weekId) return;

    importInvMutation.mutate(
      { data: { file, weekId } },
      {
        onSuccess: (res) => {
          toast({ title: "Inventory imported", description: `Imported ${res.imported} items` });
          queryClient.invalidateQueries({ queryKey: [`/api/weeks/${weekId}`] });
        },
        onError: () => {
          toast({ title: "Import failed", variant: "destructive" });
        }
      }
    );
    e.target.value = '';
  };

  const handleOrdersUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !weekId) return;

    importOrdersMutation.mutate(
      { data: { file, weekId } },
      {
        onSuccess: (res) => {
          toast({ title: "Orders imported", description: `Imported ${res.imported} orders` });
          queryClient.invalidateQueries({ queryKey: [`/api/weeks/${weekId}`] });
          queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
        },
        onError: () => {
          toast({ title: "Import failed", variant: "destructive" });
        }
      }
    );
    e.target.value = '';
  };

  const handleAddOrder = () => {
    if (!productId || !quantity || !weekId) return;
    createOrderMutation.mutate(
      { data: { weekId, productId, quantity: Number(quantity), type: orderType } },
      {
        onSuccess: () => {
          toast({ title: "Order added" });
          setIsAddOrderOpen(false);
          setProductId("");
          setQuantity("1");
          queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
        },
        onError: () => {
          toast({ title: "Failed to add order. Check Product ID", variant: "destructive" });
        }
      }
    );
  };

  const handleDeleteOrder = (orderId: string) => {
    if(confirm("Delete this order?")) {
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

  const urgentOrders = orders?.filter(o => o.type === "urgent") || [];
  const futureOrders = orders?.filter(o => o.type === "future") || [];
  const importedOrders = orders?.filter(o => o.type === "imported") || [];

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
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                1. Import Inventory
                {week.inventoryImported ? (
                  <CheckCircle2 className="w-5 h-5 text-green-500" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-orange-500" />
                )}
              </CardTitle>
            </div>
            <CardDescription>Upload File 5 containing current stock levels</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <input
                type="file"
                id="file-upload-inv"
                className="hidden"
                accept=".xlsx,.xls"
                onChange={handleInventoryUpload}
              />
              <label htmlFor="file-upload-inv">
                <Button variant={week.inventoryImported ? "outline" : "default"} className="w-full" asChild disabled={importInvMutation.isPending}>
                  <span>
                    {importInvMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileUp className="w-4 h-4 mr-2" />}
                    {week.inventoryImported ? "Re-import Inventory" : "Import Inventory File"}
                  </span>
                </Button>
              </label>
            </div>
          </CardContent>
        </Card>

        <Card className={week.ordersImported ? "border-green-200 bg-green-50/10" : ""}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                2. Import Orders
                {week.ordersImported ? (
                  <CheckCircle2 className="w-5 h-5 text-green-500" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-orange-500" />
                )}
              </CardTitle>
            </div>
            <CardDescription>Upload File 1B containing weekly requirements</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <input
                type="file"
                id="file-upload-ord"
                className="hidden"
                accept=".xlsx,.xls"
                onChange={handleOrdersUpload}
              />
              <label htmlFor="file-upload-ord">
                <Button variant={week.ordersImported ? "outline" : "default"} className="w-full" asChild disabled={importOrdersMutation.isPending}>
                  <span>
                    {importOrdersMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileUp className="w-4 h-4 mr-2" />}
                    {week.ordersImported ? "Re-import Orders" : "Import Orders File"}
                  </span>
                </Button>
              </label>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Manual Orders</CardTitle>
            <CardDescription>Add urgent or future product requirements</CardDescription>
          </div>
          <Button onClick={() => setIsAddOrderOpen(true)} variant="secondary">
            <Plus className="w-4 h-4 mr-2" />
            Add Manual Order
          </Button>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-[120px]">Type</TableHead>
                  <TableHead className="w-[150px]">Product Code</TableHead>
                  <TableHead>Product Name</TableHead>
                  <TableHead className="w-[100px] text-right">Quantity</TableHead>
                  <TableHead className="w-[80px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isOrdersLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : [...urgentOrders, ...futureOrders].length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                      No manual orders added.
                    </TableCell>
                  </TableRow>
                ) : (
                  [...urgentOrders, ...futureOrders].map((order) => (
                    <TableRow key={order.id} className="group transition-colors">
                      <TableCell>
                        <Badge variant={order.type === "urgent" ? "destructive" : "secondary"}>
                          {order.type}
                        </Badge>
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
          <div className="mt-4 text-sm text-muted-foreground flex justify-between">
            <span>Imported orders from file: <strong>{importedOrders.length}</strong></span>
            <span>Total manual orders: <strong>{[...urgentOrders, ...futureOrders].length}</strong></span>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isAddOrderOpen} onOpenChange={setIsAddOrderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Manual Order</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={orderType} onValueChange={(v: "urgent"|"future") => setOrderType(v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="urgent">Urgent</SelectItem>
                  <SelectItem value="future">Future</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Product ID</Label>
              <Input value={productId} onChange={(e) => setProductId(e.target.value)} placeholder="UUID of Product" />
            </div>
            <div className="space-y-2">
              <Label>Quantity</Label>
              <Input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleAddOrder} disabled={createOrderMutation.isPending}>Add Order</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
