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
            <CardTitle>Admin акаунт</CardTitle>
          </div>
          <CardDescription>
            Паролата на admin акаунта е защитена и се управлява само чрез Replit Secrets
            (ADMIN_PASSWORD). Тя не може да бъде сменяна от приложението — това е нарочно,
            за да остане admin резервен акаунт с пълен достъп, независим от ежедневната работа
            на потребителите Logistic и Purchasing.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
