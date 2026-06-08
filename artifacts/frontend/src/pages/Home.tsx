import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { APP_NAME, APP_DESCRIPTION } from "@/constants";
import { FileText, Shield, Zap, Search } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="h-16 flex items-center justify-between px-6 lg:px-12 border-b">
        <div className="flex items-center gap-2 text-primary">
          <FileText className="h-6 w-6" />
          <span className="font-semibold text-lg tracking-tight">{APP_NAME}</span>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/email-login" className="text-sm font-medium hover:text-primary transition-colors">
            Team Sign In
          </Link>
          <Link href="/sign-in" className="text-sm font-medium hover:text-primary transition-colors">
            Owner Sign In
          </Link>
          <Link href="/sign-up">
            <Button size="sm">Get Started</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 text-center py-20">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium mb-8">
          <Zap className="h-4 w-4" />
          <span>Enterprise Document Intelligence</span>
        </div>
        
        <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground max-w-3xl mb-6">
          Answers from your private documents, instantly.
        </h1>
        
        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mb-10">
          {APP_DESCRIPTION}. Securely connect your team's knowledge base and get precise answers backed by citations from your actual files.
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-4">
          <Link href="/sign-up">
            <Button size="lg" className="h-12 px-8 text-base">Start for free (Owner)</Button>
          </Link>
          <Link href="/email-login">
            <Button size="lg" variant="outline" className="h-12 px-8 text-base">Team Member Sign In</Button>
          </Link>
          <Link href="/join-request">
            <Button size="lg" variant="ghost" className="h-12 px-8 text-base">Request to Join</Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-24 max-w-5xl w-full text-left">
          <div className="flex flex-col items-start p-6 bg-card rounded-2xl border shadow-sm">
            <div className="h-12 w-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-4">
              <Search className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold mb-2">Instant Answers</h3>
            <p className="text-muted-foreground">Ask questions in natural language and get precise answers extracted directly from your documents.</p>
          </div>
          <div className="flex flex-col items-start p-6 bg-card rounded-2xl border shadow-sm">
            <div className="h-12 w-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-4">
              <Shield className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold mb-2">Enterprise Security</h3>
            <p className="text-muted-foreground">Your data remains yours. Built with privacy in mind, isolated at the company level with strict access controls.</p>
          </div>
          <div className="flex flex-col items-start p-6 bg-card rounded-2xl border shadow-sm">
            <div className="h-12 w-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-4">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold mb-2">Clear Citations</h3>
            <p className="text-muted-foreground">Every answer includes links to the source documents so you can verify the information yourself.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
