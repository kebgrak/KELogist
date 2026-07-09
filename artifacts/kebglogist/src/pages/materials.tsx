import { useState } from "react";
import { useListMaterials, useCreateMaterial, useUpdateMaterial, useDeleteMaterial, useImportMaterials, Material } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Plus, Search, FileUp, FileDown, Pencil, Trash2, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

const materialSchema = z.object({
  partNumber: z.string().min(1, "Part number is required"),
  description: z.string().min(1, "Description is required"),
  unit: z.string().optional(),
  notes: z.string().optional(),
});

type MaterialFormValues = z.infer<typeof materialSchema>;

export default function Materials() {
  const [search, setSearch] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { token } = useAuth();
  const { data: materials, isLoading } = useListMaterials({ search });
  const createMutation = useCreateMaterial();
  const updateMutation = useUpdateMaterial();
  const deleteMutation = useDeleteMaterial();
  const importMutation = useImportMaterials();

  const form = useForm<MaterialFormValues>({
    resolver: zodResolver(materialSchema),
    defaultValues: {
      partNumber: "",
      description: "",
      unit: "",
      notes: "",
    },
  });

  const onOpenCreate = () => {
    form.reset({ partNumber: "", description: "", unit: "", notes: "" });
    setEditingMaterial(null);
    setIsCreateOpen(true);
  };

  const onOpenEdit = (material: Material) => {
    form.reset({
      partNumber: material.partNumber,
      description: material.description,
      unit: material.unit || "",
      notes: material.notes || "",
    });
    setEditingMaterial(material);
    setIsCreateOpen(true);
  };

  const onSubmit = (data: MaterialFormValues) => {
    if (editingMaterial) {
      updateMutation.mutate(
        { id: editingMaterial.id, data },
        {
          onSuccess: () => {
            toast({ title: "Material updated" });
            setIsCreateOpen(false);
            queryClient.invalidateQueries({ queryKey: ["/api/materials"] });
          },
        }
      );
    } else {
      createMutation.mutate(
        { data },
        {
          onSuccess: () => {
            toast({ title: "Material created" });
            setIsCreateOpen(false);
            queryClient.invalidateQueries({ queryKey: ["/api/materials"] });
          },
        }
      );
    }
  };

  const onDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this material?")) {
      deleteMutation.mutate(
        { id },
        {
          onSuccess: () => {
            toast({ title: "Material deleted" });
            queryClient.invalidateQueries({ queryKey: ["/api/materials"] });
          },
        }
      );
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // We can't use the generated hook perfectly with FormData in typical json way, but the generated hook handles FormData.
    importMutation.mutate(
      { data: { file } },
      {
        onSuccess: (res) => {
          toast({
            title: "Import complete",
            description: `Imported ${res.imported}, skipped ${res.skipped}, errors: ${res.errors.length}`,
          });
          queryClient.invalidateQueries({ queryKey: ["/api/materials"] });
        },
        onError: () => {
          toast({ title: "Import failed", variant: "destructive" });
        }
      }
    );
    e.target.value = ''; // Reset input
  };

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Materials</h2>
          <p className="text-muted-foreground">Manage raw materials and components</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <input
              type="file"
              id="file-upload"
              className="hidden"
              accept=".xlsx,.xls"
              onChange={handleFileUpload}
            />
            <label htmlFor="file-upload">
              <Button variant="outline" asChild disabled={importMutation.isPending}>
                <span>
                  {importMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileUp className="w-4 h-4 mr-2" />}
                  Import Excel
                </span>
              </Button>
            </label>
          </div>
          <Button variant="outline" onClick={async () => {
            const res = await fetch("/api/materials/export", { headers: { Authorization: `Bearer ${token}` } });
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a"); a.href = url; a.download = "materials.xlsx"; a.click();
            URL.revokeObjectURL(url);
          }}>
            <FileDown className="w-4 h-4 mr-2" />
            Export Excel
          </Button>
          <Button onClick={onOpenCreate}>
            <Plus className="w-4 h-4 mr-2" />
            New Material
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center space-x-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search part number or description..."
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
                  <TableHead className="w-[150px]">Part Number</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="w-[100px]">Unit</TableHead>
                  <TableHead className="w-[100px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="h-24 text-center">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : materials?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                      No materials found.
                    </TableCell>
                  </TableRow>
                ) : (
                  materials?.map((mat) => (
                    <TableRow key={mat.id} className="group transition-colors">
                      <TableCell className="font-medium font-mono text-sm">{mat.partNumber}</TableCell>
                      <TableCell>{mat.description}</TableCell>
                      <TableCell>{mat.unit || "-"}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onOpenEdit(mat)}>
                            <Pencil className="h-4 w-4 text-muted-foreground" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onDelete(mat.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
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
            <DialogTitle>{editingMaterial ? "Edit Material" : "Create Material"}</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="partNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Part Number</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 100-245-A" {...field} />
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
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Input placeholder="Material description" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="unit"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Unit (Optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. pcs, kg, m" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notes (Optional)</FormLabel>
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
    </div>
  );
}
