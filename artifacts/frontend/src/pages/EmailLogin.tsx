import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useLogin } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, ArrowLeft } from "lucide-react";

export default function EmailLogin() {
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const login = useLogin();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    login.mutate({
      data: { email, password }
    }, {
      onSuccess: (data) => {
        localStorage.setItem("dq_token", data.access_token);
        localStorage.setItem("dq_user", JSON.stringify(data.user));
        window.dispatchEvent(new StorageEvent("storage"));
        if (data.user.must_change_password) {
          setLocation("/change-password");
        } else {
          setLocation("/dashboard");
        }
      },
      onError: (err: any) => {
        setError(err?.response?.data?.detail || "Login failed.");
      }
    });
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-muted/30">
      <header className="h-16 flex items-center justify-between px-6 lg:px-12 border-b bg-background">
        <div className="flex items-center gap-2 text-primary">
          <FileText className="h-6 w-6" />
          <span className="font-semibold text-lg tracking-tight">DocuQuery</span>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6">
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Link>

          <Card>
            <CardHeader>
              <CardTitle>Team Member Sign In</CardTitle>
              <CardDescription>Sign in with your email and password.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                {error && (
                  <div className="text-sm text-destructive">{error}</div>
                )}
                <Button type="submit" className="w-full" disabled={login.isPending}>
                  {login.isPending ? "Signing in..." : "Sign In"}
                </Button>
              </form>
            </CardContent>
            <CardFooter className="flex justify-between text-sm">
              <Link href="/forgot-password" className="text-muted-foreground hover:text-primary">
                Forgot password?
              </Link>
              <Link href="/join-request" className="text-muted-foreground hover:text-primary">
                Request to join
              </Link>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
