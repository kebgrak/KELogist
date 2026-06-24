import { useGetProduct, useListBomEntries, useAddBomEntry, useDeleteBomEntry } from "@workspace/api-client-react";
import { useParams } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, Plus, Trash2 } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ProductDetail() {
  const params = useParams();
  const productId = params.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [materialId, setMaterialId] = useState("");
  const [quantity, setQuantity] = useState("1");

  const { data: product, isLoading: isProductLoading } = useGetProduct(
    productId || "",
    { query: { enabled: !!productId } }
  );

  const { data: bomEntries, isLoading: isBomLoading } = useListBomEntries(
    productId || "",
    { query: { enabled: !!productId } }
  );

  const addMutation = useAddBomEntry();
  const deleteMutation = useDeleteBomEntry();

  const handleAdd = () => {
    if (!materialId || !quantity) return;
    addMutation.mutate(
      { id: productId || "", data: { materialId, quantity: Number(quantity) } },
      {
        onSuccess: () => {
          toast({ title: "BOM Entry added" });
          setIsAddOpen(false);
          setMaterialId("");
          setQuantity("1");
          queryClient.invalidateQueries({ queryKey: [`/api/products/${productId}/bom`] });
        },
        onError: () => {
          toast({ title: "Failed to add. Check material ID", variant: "destructive" });
        }
      }
    );
  };

  const handleDelete = (entryId: string) => {
    if (confirm("Delete this BOM entry?")) {
      deleteMutation.mutate(
        { id: entryId },
        {
          onSuccess: () => {
            toast({ title: "BOM entry deleted" });
            queryClient.invalidateQueries({ queryKey: [`/api/products/${productId}/bom`] });
          }
        }
      );
    }
  };

  if (isProductLoading) {
    return (
      <div className="p-8 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!product) return <div className="p-8">Product not found.</div>;

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center gap-4 mb-4">
        <Link href="/products">
          <Button variant="outline" size="icon">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h2 className="text-3xl font-bold tracking-tight">{product.code}</h2>
          <p className="text-muted-foreground">{product.name}</p>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Bill of Materials (BOM)</CardTitle>
            <CardDescription>Materials required to build this product</CardDescription>
          </div>
          <Button onClick={() => setIsAddOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Add Material
          </Button>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-[150px]">Part Number</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="w-[100px] text-right">Quantity</TableHead>
                  <TableHead className="w-[80px]">Unit</TableHead>
                  <TableHead className="w-[80px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isBomLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : bomEntries?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                      No materials in BOM.
                    </TableCell>
                  </TableRow>
                ) : (
                  bomEntries?.map((entry) => (
                    <TableRow key={entry.id} className="group transition-colors">
                      <TableCell className="font-medium font-mono text-sm">{entry.partNumber}</TableCell>
                      <TableCell>{entry.materialDescription}</TableCell>
                      <TableCell className="text-right font-medium">{entry.quantity}</TableCell>
                      <TableCell className="text-muted-foreground">{entry.unit || "-"}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity text-destructive" onClick={() => handleDelete(entry.id)}>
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

      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add BOM Entry</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Material ID</Label>
              <Input value={materialId} onChange={(e) => setMaterialId(e.target.value)} placeholder="UUID of Material" />
              <p className="text-xs text-muted-foreground">For a real app this should be an autocomplete combobox</p>
            </div>
            <div className="space-y-2">
              <Label>Quantity</Label>
              <Input type="number" min="0.01" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleAdd} disabled={addMutation.isPending}>Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
