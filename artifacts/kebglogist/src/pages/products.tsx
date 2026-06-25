import { useState } from "react";
import { useListProducts, useCreateProduct, useUpdateProduct, useDeleteProduct, useImportProducts, Product } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Plus, Search, FileUp, FileDown, Pencil, Trash2, Loader2, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";

const productSchema = z.object({
  code: z.string().min(1, "Product code is required"),
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
});

type ProductFormValues = z.infer<typeof productSchema>;

export default function Products() {
  const [search, setSearch] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [importDebug, setImportDebug] = useState<{ headers: string[]; sample: Record<string, unknown> } | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { token } = useAuth();
  const { data: products, isLoading } = useListProducts({ search });
  const createMutation = useCreateProduct();
  const updateMutation = useUpdateProduct();
  const deleteMutation = useDeleteProduct();
  const importMutation = useImportProducts();

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      code: "",
      name: "",
      description: "",
    },
  });

  const onOpenCreate = () => {
    form.reset({ code: "", name: "", description: "" });
    setEditingProduct(null);
    setIsCreateOpen(true);
  };

  const onOpenEdit = (product: Product) => {
    form.reset({
      code: product.code,
      name: product.name,
      description: product.description || "",
    });
    setEditingProduct(product);
    setIsCreateOpen(true);
  };

  const onSubmit = (data: ProductFormValues) => {
    if (editingProduct) {
      updateMutation.mutate(
        { id: editingProduct.id, data },
        {
          onSuccess: () => {
            toast({ title: "Product updated" });
            setIsCreateOpen(false);
            queryClient.invalidateQueries({ queryKey: ["/api/products"] });
          },
        }
      );
    } else {
      createMutation.mutate(
        { data },
        {
          onSuccess: () => {
            toast({ title: "Product created" });
            setIsCreateOpen(false);
            queryClient.invalidateQueries({ queryKey: ["/api/products"] });
          },
        }
      );
    }
  };

  const onDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this product?")) {
      deleteMutation.mutate(
        { id },
        {
          onSuccess: () => {
            toast({ title: "Product deleted" });
            queryClient.invalidateQueries({ queryKey: ["/api/products"] });
          },
        }
      );
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    importMutation.mutate(
      { data: { file } },
      {
        onSuccess: (res) => {
          const hasErrors = res.errors.length > 0;
          toast({
            title: hasErrors ? "Импортът завърши с предупреждения" : "Импортът завърши",
            description: res.message,
            variant: hasErrors ? "destructive" : "default",
          });
          if ((res as any).fileHeaders) {
            setImportDebug({ headers: (res as any).fileHeaders, sample: (res as any).sampleRow ?? {} });
          }
          queryClient.invalidateQueries({ queryKey: ["/api/products"] });
          queryClient.invalidateQueries({ queryKey: ["/api/materials"] });
        },
        onError: () => {
          toast({ title: "Грешка при импорт", variant: "destructive" });
        }
      }
    );
    e.target.value = '';
  };

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Products</h2>
          <p className="text-muted-foreground">Manage end products and import BOMs</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <input
              type="file"
              id="file-upload-products"
              className="hidden"
              accept=".xlsx,.xls"
              onChange={handleFileUpload}
            />
            <label htmlFor="file-upload-products">
              <Button variant="outline" asChild disabled={importMutation.isPending}>
                <span>
                  {importMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileUp className="w-4 h-4 mr-2" />}
                  Import BOMs
                </span>
              </Button>
            </label>
          </div>
          <Button variant="outline" asChild>
            <a href={`/api/products/export?token=${token}`} target="_blank" rel="noopener noreferrer">
              <FileDown className="w-4 h-4 mr-2" />
              Export BOMs
            </a>
          </Button>
          <Button onClick={onOpenCreate}>
            <Plus className="w-4 h-4 mr-2" />
            New Product
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center space-x-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search code or name..."
                className="pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-[150px]">Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="w-[120px]">BOM Items</TableHead>
                  <TableHead className="w-[120px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="h-24 text-center">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : products?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                      No products found.
                    </TableCell>
                  </TableRow>
                ) : (
                  products?.map((prod) => (
                    <TableRow key={prod.id} className="group transition-colors">
                      <TableCell className="font-medium font-mono text-sm">{prod.code}</TableCell>
                      <TableCell>{prod.name}</TableCell>
                      <TableCell>
                        <div className="inline-flex items-center justify-center bg-secondary text-secondary-foreground px-2 py-0.5 rounded text-xs font-medium">
                          {prod.bomCount || 0} items
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => onOpenEdit(prod)}>
                            <Pencil className="h-4 w-4 text-muted-foreground" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity text-destructive" onClick={() => onDelete(prod.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          <Link href={`/products/${prod.id}`}>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingProduct ? "Edit Product" : "Create Product"}</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Code</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. PRD-100" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Product name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description (Optional)</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                  Save
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
      <Dialog open={!!importDebug} onOpenChange={() => setImportDebug(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>🔍 Открити колони в Excel файла</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div>
              <p className="font-semibold mb-2">Заглавия на колони ({importDebug?.headers.length ?? 0} бр.):</p>
              <div className="flex flex-wrap gap-1">
                {importDebug?.headers.map((h, i) => (
                  <span key={i} className="bg-muted px-2 py-0.5 rounded font-mono text-xs border">{h || "(празно)"}</span>
                ))}
              </div>
            </div>
            <div>
              <p className="font-semibold mb-2">Първи ред (примерни стойности):</p>
              <div className="rounded border overflow-auto max-h-48">
                <table className="w-full text-xs">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-2 py-1 text-left">Колона</th>
                      <th className="px-2 py-1 text-left">Стойност</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importDebug?.headers.map((h, i) => (
                      <tr key={i} className="border-t">
                        <td className="px-2 py-1 font-mono font-semibold">{h || "(празно)"}</td>
                        <td className="px-2 py-1">{String(importDebug.sample[h] ?? "")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-muted-foreground text-xs">Тази информация помага за диагностика на колонното съпоставяне.</p>
          </div>
          <DialogFooter>
            <Button onClick={() => setImportDebug(null)}>Затвори</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
