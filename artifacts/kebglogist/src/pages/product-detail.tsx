import { useGetProduct, useListBomEntries, useAddBomEntry, useDeleteBomEntry, useListMaterials } from "@workspace/api-client-react";
import { useParams } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, Plus, Trash2, Search, X } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ProductDetail() {
  const params = useParams();
  const productId = params.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [materialSearch, setMaterialSearch] = useState("");
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [selectedMaterialLabel, setSelectedMaterialLabel] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [showDropdown, setShowDropdown] = useState(false);

  const { data: product, isLoading: isProductLoading } = useGetProduct(
    productId || "",
    { query: { enabled: !!productId } as any }
  );

  const { data: bomEntries, isLoading: isBomLoading } = useListBomEntries(
    productId || "",
    { query: { enabled: !!productId } as any }
  );

  const { data: allMaterials } = useListMaterials({});

  const filteredMaterials = useMemo(() => {
    if (!allMaterials || !materialSearch) return allMaterials?.slice(0, 20) || [];
    const q = materialSearch.toLowerCase();
    return allMaterials.filter(
      m => m.partNumber.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
    ).slice(0, 20);
  }, [allMaterials, materialSearch]);

  const addMutation = useAddBomEntry();
  const deleteMutation = useDeleteBomEntry();

  const handleSelectMaterial = (id: string, label: string) => {
    setSelectedMaterialId(id);
    setSelectedMaterialLabel(label);
    setMaterialSearch(label);
    setShowDropdown(false);
  };

  const handleOpenAdd = () => {
    setSelectedMaterialId(null);
    setSelectedMaterialLabel("");
    setMaterialSearch("");
    setQuantity("1");
    setShowDropdown(false);
    setIsAddOpen(true);
  };

  const handleAdd = () => {
    if (!selectedMaterialId || !quantity) return;
    addMutation.mutate(
      { id: productId || "", data: { materialId: selectedMaterialId, quantity: Number(quantity) } },
      {
        onSuccess: () => {
          toast({ title: "BOM Entry added" });
          setIsAddOpen(false);
          queryClient.invalidateQueries({ queryKey: [`/api/products/${productId}/bom`] });
        },
        onError: () => {
          toast({ title: "Failed to add BOM entry", variant: "destructive" });
        }
      }
    );
  };

  const handleDelete = (entryId: string) => {
    if (confirm("Delete this BOM entry?")) {
      deleteMutation.mutate(
        { id: productId || "", bomId: entryId },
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
          <Button onClick={handleOpenAdd}>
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
              <Label>Material</Label>
              <div className="relative">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-8 pr-8"
                    placeholder="Search by part number or description..."
                    value={materialSearch}
                    onChange={(e) => {
                      setMaterialSearch(e.target.value);
                      setSelectedMaterialId(null);
                      setShowDropdown(true);
                    }}
                    onFocus={() => setShowDropdown(true)}
                    onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
                  />
                  {materialSearch && (
                    <button
                      className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                      onClick={() => { setMaterialSearch(""); setSelectedMaterialId(null); setShowDropdown(true); }}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {showDropdown && filteredMaterials.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg max-h-48 overflow-y-auto">
                    {filteredMaterials.map((mat) => (
                      <button
                        key={mat.id}
                        className="w-full px-3 py-2 text-left hover:bg-muted transition-colors flex items-center gap-2"
                        onClick={() => handleSelectMaterial(mat.id, `${mat.partNumber} — ${mat.description}`)}
                      >
                        <span className="font-mono text-sm text-muted-foreground w-28 shrink-0">{mat.partNumber}</span>
                        <span className="text-sm truncate">{mat.description}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {selectedMaterialId && (
                <p className="text-xs text-green-600 font-medium">✓ Selected: {selectedMaterialLabel}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Quantity per unit</Label>
              <Input type="number" min="0.01" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
            <Button onClick={handleAdd} disabled={!selectedMaterialId || addMutation.isPending}>
              {addMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
