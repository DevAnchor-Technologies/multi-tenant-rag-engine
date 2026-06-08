import { useState } from "react";
import { useLocation } from "wouter";
import { useChangePassword } from "@workspace/api-client-react";
import { useAppAuth } from "@/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import AppLayout from "@/components/layout/AppLayout";

export default function ChangePassword() {
  const [, setLocation] = useLocation();
  const { isClerk } = useAppAuth();
  const [form, setForm] = useState({
    current: "",
    new: "",
    confirm: "",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const changePassword = useChangePassword();

  if (isClerk) {
    return (
      <AppLayout>
        <div className="flex-1 flex items-center justify-center">
          <Card className="max-w-md w-full mx-4">
            <CardHeader>
              <CardTitle>Password Change</CardTitle>
              <CardDescription>Clerk-managed accounts use Clerk to manage passwords.</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </AppLayout>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (form.new !== form.confirm) {
      setError("New passwords do not match.");
      return;
    }
    if (form.new.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    changePassword.mutate({
      data: {
        current_password: form.current,
        new_password: form.new,
      }
    }, {
      onSuccess: () => {
        setSuccess(true);
        setTimeout(() => setLocation("/dashboard"), 2000);
      },
      onError: (err: any) => {
        setError(err?.response?.data?.detail || "Failed to change password.");
      }
    });
  };

  return (
    <AppLayout>
      <div className="flex-1 flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
            <CardDescription>Update your account password.</CardDescription>
          </CardHeader>
          <CardContent>
            {success ? (
              <div className="text-green-600 text-sm">Password updated successfully! Redirecting...</div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label>Current Password</Label>
                  <Input type="password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} required />
                </div>
                <div className="space-y-2">
                  <Label>New Password</Label>
                  <Input type="password" value={form.new} onChange={(e) => setForm({ ...form, new: e.target.value })} required />
                </div>
                <div className="space-y-2">
                  <Label>Confirm New Password</Label>
                  <Input type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required />
                </div>
                {error && <div className="text-sm text-destructive">{error}</div>}
                <Button type="submit" className="w-full" disabled={changePassword.isPending}>
                  {changePassword.isPending ? "Updating..." : "Change Password"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
