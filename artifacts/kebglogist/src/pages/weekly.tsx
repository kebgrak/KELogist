import { useState } from "react";
import { useListWeeks, useCreateWeek } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Plus, ChevronRight, Calendar, Loader2, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { nowInAppTimezone, formatDateInAppTimezone } from "@/lib/timezone";

function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function getMondayOfNextWeek(): string {
  const today = nowInAppTimezone();
  const day = today.getUTCDay();
  const daysUntilNextMonday = day === 0 ? 1 : 8 - day;
  const nextMonday = new Date(today);
  nextMonday.setUTCDate(today.getUTCDate() + daysUntilNextMonday);
  return nextMonday.toISOString().split("T")[0];
}

function labelFromDate(dateStr: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr + "T12:00:00");
  return `CW${getISOWeekNumber(date)}`;
}

const weekSchema = z.object({
  startDate: z.string().min(1, "Start date is required"),
});

type WeekFormValues = z.infer<typeof weekSchema>;

export default function Weekly() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { token, user } = useAuth();
  const role = user?.role || "logistic";
  const canManage = role === "admin" || role === "logistic";

  const { data: weeks, isLoading } = useListWeeks();
  const createMutation = useCreateWeek();

  const form = useForm<WeekFormValues>({
    resolver: zodResolver(weekSchema),
    defaultValues: {
      startDate: getMondayOfNextWeek(),
    },
  });

  const startDateValue = useWatch({ control: form.control, name: "startDate" });
  const previewLabel = labelFromDate(startDateValue);

  const onSubmit = (data: WeekFormValues) => {
    const label = labelFromDate(data.startDate);
    createMutation.mutate(
      { data: { label, startDate: data.startDate } },
      {
        onSuccess: () => {
          toast({ title: `Week ${label} created` });
          setIsCreateOpen(false);
          form.reset({ startDate: getMondayOfNextWeek() });
          queryClient.invalidateQueries({ queryKey: ["/api/weeks"] });
        },
      }
    );
  };

  const activeWeek = weeks?.find(w => w.status === "active");

  const handleResetConfirmed = async () => {
    if (!activeWeek) return;
    setIsResetting(true);
    try {
      const res = await fetch("/api/inventory/reset-all", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ weekId: activeWeek.id }),
      });
      if (!res.ok) throw new Error("Failed");
      toast({
        title: "Наличностите са нулирани",
        description: `Всички наличности за ${activeWeek.label} са изтрити.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/inventory"] });
      queryClient.invalidateQueries({ queryKey: ["/api/weeks"] });
    } catch {
      toast({ title: "Грешка при нулиране", variant: "destructive" });
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Weekly Processing</h2>
          <p className="text-muted-foreground">Manage production weeks and material requirements</p>
        </div>
        {canManage && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setIsResetConfirmOpen(true)}
              disabled={isResetting || !activeWeek}
              className="text-destructive border-destructive/40 hover:bg-destructive/10"
            >
              {isResetting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
              Нулирай всички наличности
            </Button>
            <Button onClick={() => setIsCreateOpen(true)}>
              <Plus className="w-4 h-4 mr-2" />
              New Week
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Production Weeks</CardTitle>
          <CardDescription>Select a week to manage orders and inventory</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-[150px]">Label</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Import Progress</TableHead>
                  <TableHead className="w-[80px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : weeks?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                      No weeks found. Create a new week to start.
                    </TableCell>
                  </TableRow>
                ) : (
                  weeks?.map((week) => (
                    <TableRow key={week.id} className="group transition-colors">
                      <TableCell className="font-medium font-mono">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-muted-foreground" />
                          {week.label}
                        </div>
                      </TableCell>
                      <TableCell>{formatDateInAppTimezone(week.startDate)}</TableCell>
                      <TableCell>
                        <Badge variant={week.status === "active" ? "default" : "secondary"}>
                          {week.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Badge variant={week.inventoryImported ? "outline" : "secondary"} className={week.inventoryImported ? "text-green-600 border-green-200" : ""}>
                            Inventory
                          </Badge>
                          <Badge variant={week.ordersImported ? "outline" : "secondary"} className={week.ordersImported ? "text-green-600 border-green-200" : ""}>
                            Orders
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Link href={`/weekly/${week.id}`}>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={isResetConfirmOpen} onOpenChange={setIsResetConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Нулиране на всички наличности</AlertDialogTitle>
            <AlertDialogDescription>
              Сигурни ли сте? Това ще изтрие всички наличности за активната седмица
              {activeWeek ? ` (${activeWeek.label})` : ""}. Действието не може да бъде отменено.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отказ</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleResetConfirmed}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Нулирай
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Week</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="startDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start Date (Monday)</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {previewLabel && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Calendar className="w-4 h-4" />
                  Week label will be:
                  <span className="font-mono font-semibold text-foreground">{previewLabel}</span>
                </div>
              )}
              <DialogFooter>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Create {previewLabel}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
