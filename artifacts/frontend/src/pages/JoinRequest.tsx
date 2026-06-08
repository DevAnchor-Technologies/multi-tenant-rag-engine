import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useCreateJoinRequest } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, ArrowLeft, CheckCircle } from "lucide-react";

export default function JoinRequest() {
  const [, setLocation] = useLocation();
  const [form, setForm] = useState({
    companySlug: "",
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const createRequest = useCreateJoinRequest();

  const handleChange = (field: string, value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    setError("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    createRequest.mutate({
      data: {
        company_slug: form.companySlug,
        name: form.name,
        email: form.email,
        password: form.password,
      }
    }, {
      onSuccess: () => setSubmitted(true),
      onError: (err: any) => {
        setError(err?.response?.data?.detail || "Request failed.");
      }
    });
  };

  if (submitted) {
    return (
      <div className="min-h-[100dvh] flex flex-col bg-muted/30">
        <header className="h-16 flex items-center justify-between px-6 border-b bg-background">
          <div className="flex items-center gap-2 text-primary">
            <FileText className="h-6 w-6" />
            <span className="font-semibold text-lg">DocuQuery</span>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-4">
          <Card className="max-w-md w-full">
            <CardContent className="pt-6 text-center">
              <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
              <CardTitle className="mb-2">Request Submitted!</CardTitle>
              <CardDescription>
                Your admin has been notified. You will be able to sign in once your request is approved.
              </CardDescription>
              <Button className="mt-6 w-full" onClick={() => setLocation("/email-login")}>
                Go to Sign In
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-muted/30">
      <header className="h-16 flex items-center justify-between px-6 border-b bg-background">
        <div className="flex items-center gap-2 text-primary">
          <FileText className="h-6 w-6" />
          <span className="font-semibold text-lg">DocuQuery</span>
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
              <CardTitle>Request to Join</CardTitle>
              <CardDescription>Enter your company details to request access.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="company">Company Slug</Label>
                  <Input
                    id="company"
                    placeholder="acme-inc"
                    value={form.companySlug}
                    onChange={(e) => handleChange("companySlug", e.target.value)}
                    required
                  />
                  <p className="text-xs text-muted-foreground">Ask your admin for the company slug.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="name">Your Name</Label>
                  <Input id="name" value={form.name} onChange={(e) => handleChange("name", e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" value={form.email} onChange={(e) => handleChange("email", e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" value={form.password} onChange={(e) => handleChange("password", e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm">Confirm Password</Label>
                  <Input id="confirm" type="password" value={form.confirmPassword} onChange={(e) => handleChange("confirmPassword", e.target.value)} required />
                </div>
                {error && <div className="text-sm text-destructive">{error}</div>}
                <Button type="submit" className="w-full" disabled={createRequest.isPending}>
                  {createRequest.isPending ? "Submitting..." : "Submit Request"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
