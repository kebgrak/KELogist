import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck } from "lucide-react";

export default function Settings() {
  return (
    <div className="p-8 space-y-6 max-w-2xl">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Settings</h2>
        <p className="text-muted-foreground">Manage system preferences</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <CardTitle>Admin account</CardTitle>
          </div>
          <CardDescription>
            The admin account password is protected and managed exclusively via Replit Secrets
            (ADMIN_PASSWORD). It cannot be changed from within the app — this is intentional,
            so that the admin account remains a fallback account with full access, independent
            of the day-to-day work of the Logistic and Purchasing users.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
