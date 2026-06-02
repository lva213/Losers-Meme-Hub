import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, Home } from "lucide-react";
import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4">
      <Card className="w-full max-w-md bg-card border-4 border-destructive shadow-[8px_8px_0px_0px_hsl(var(--destructive))]">
        <CardContent className="pt-6 flex flex-col items-center text-center space-y-6">
          <AlertTriangle className="h-24 w-24 text-destructive animate-pulse" />

          <div className="space-y-2">
            <h1 className="text-4xl font-black uppercase text-destructive tracking-tighter">
              404 RUGGED
            </h1>
            <p className="text-lg font-mono text-muted-foreground uppercase">
              You tried to buy the dip, but the page doesn't exist. Typical.
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground px-8 py-4 text-xl font-bold uppercase tracking-tight border-2 border-primary-foreground shadow-sm hover:translate-y-1 hover:shadow-none transition-all active:bg-secondary active:shadow-monad"
          >
            <Home className="w-6 h-6" />
            <span>Retreat to safety</span>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
