import { useAppAuth } from "@/providers/AuthProvider";
import { Redirect } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import ChatInterface from "@/components/chat/ChatInterface";
import { Spinner } from "@/components/ui/spinner";

export default function Dashboard() {
  const { companyId, isLoading } = useAppAuth();

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (!companyId) {
    return <Redirect to="/onboarding" />;
  }

  return (
    <AppLayout>
      <ChatInterface />
    </AppLayout>
  );
}
