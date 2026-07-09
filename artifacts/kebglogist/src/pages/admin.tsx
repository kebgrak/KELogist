import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, User, ShieldCheck, KeyRound, ChevronDown, ChevronUp, CheckCircle2 } from "lucide-react";

interface AdminUser {
  id: string;
  username: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrator",
  logistic: "Logistic",
  purchasing: "Purchasing",
};

export default function Admin() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [passwords, setPasswords] = useState<Record<string, { new: string; confirm: string }>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    fetch("/api/admin/users", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then((data: AdminUser[]) => setUsers(data))
      .catch(() => toast({ title: "Failed to load users", variant: "destructive" }))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSave = async (user: AdminUser) => {
    const p = passwords[user.id];
    if (!p?.new || p.new.length < 8) {
      toast({ title: "Password must be at least 8 characters", variant: "destructive" });
      return;
    }
    if (p.new !== p.confirm) {
      toast({ title: "Passwords do not match", variant: "destructive" });
      return;
    }
    setSaving(prev => ({ ...prev, [user.id]: true }));
    try {
      const res = await fetch(`/api/admin/users/${user.id}/password`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ newPassword: p.new }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error || "Error", variant: "destructive" });
        return;
      }
      toast({ title: `Password for ${user.username} updated`, description: "The change has been saved." });
      setPasswords(prev => ({ ...prev, [user.id]: { new: "", confirm: "" } }));
      setExpandedId(null);
    } catch {
      toast({ title: "Failed to save", variant: "destructive" });
    } finally {
      setSaving(prev => ({ ...prev, [user.id]: false }));
    }
  };

  return (
    <div className="p-8 space-y-6 max-w-2xl">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <ShieldCheck className="w-7 h-7 text-primary" />
          <h2 className="text-3xl font-bold tracking-tight">User Management</h2>
        </div>
        <p className="text-muted-foreground">Change passwords for all accounts in the system</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-3">
          {users.map(user => {
            const isExpanded = expandedId === user.id;
            const p = passwords[user.id] || { new: "", confirm: "" };
            const isSaving = saving[user.id];

            return (
              <Card key={user.id} className={isExpanded ? "ring-1 ring-primary/30" : ""}>
                <CardHeader className="py-4 px-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                        <User className="w-4 h-4 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-semibold">{user.username}</CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                          {ROLE_LABELS[user.username] || user.username}
                        </CardDescription>
                      </div>
                    </div>
                    {user.username === "admin" ? (
                      <span className="text-xs text-muted-foreground italic px-1">
                        Managed via Secrets only
                      </span>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => setExpandedId(isExpanded ? null : user.id)}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Change password
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </Button>
                    )}
                  </div>
                </CardHeader>

                {isExpanded && user.username !== "admin" && (
                  <CardContent className="pt-0 pb-5 px-5">
                    <div className="border-t pt-4 space-y-3">
                      <div className="space-y-1.5">
                        <Label htmlFor={`new-${user.id}`}>New password</Label>
                        <Input
                          id={`new-${user.id}`}
                          type="password"
                          placeholder="Minimum 8 characters"
                          value={p.new}
                          onChange={e => setPasswords(prev => ({ ...prev, [user.id]: { ...p, new: e.target.value } }))}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`confirm-${user.id}`}>Confirm password</Label>
                        <Input
                          id={`confirm-${user.id}`}
                          type="password"
                          placeholder="Repeat password"
                          value={p.confirm}
                          onChange={e => setPasswords(prev => ({ ...prev, [user.id]: { ...p, confirm: e.target.value } }))}
                        />
                      </div>
                      {p.new && p.confirm && p.new !== p.confirm && (
                        <p className="text-sm text-destructive">Passwords do not match</p>
                      )}
                      {p.new && p.confirm && p.new === p.confirm && p.new.length >= 8 && (
                        <p className="text-sm text-green-600 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Passwords match
                        </p>
                      )}
                      <div className="flex gap-2 pt-1">
                        <Button
                          onClick={() => handleSave(user)}
                          disabled={isSaving || !p.new || !p.confirm}
                          size="sm"
                        >
                          {isSaving ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : null}
                          Save
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => { setExpandedId(null); setPasswords(prev => ({ ...prev, [user.id]: { new: "", confirm: "" } })); }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
