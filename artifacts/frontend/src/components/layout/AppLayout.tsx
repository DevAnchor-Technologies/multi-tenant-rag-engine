import React from "react";
import { Link, useLocation } from "wouter";
import { useClerk } from "@clerk/react";
import { useGetMyCompany } from "@workspace/api-client-react";
import { useAppAuth, signOutEmail } from "@/providers/AuthProvider";
import { ROLE_PERMISSIONS } from "@/constants";
import { Button } from "@/components/ui/button";
import { FileText, Users, MessageSquare, LogOut, Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

interface AppLayoutProps {
  children: React.ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
  const { role, isClerk } = useAppAuth();
  const { data: company } = useGetMyCompany();
  const { signOut } = useClerk();
  const [location] = useLocation();

  const canManageAdmin = role ? (ROLE_PERMISSIONS.canManageMembers(role) || ROLE_PERMISSIONS.canUploadDocuments(role)) : false;

  const NavItems = () => (
    <>
      <div className="px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
        Workspace
      </div>
      <Link href="/dashboard">
        <Button variant={location === "/dashboard" ? "secondary" : "ghost"} className="w-full justify-start text-left font-normal" size="sm">
          <MessageSquare className="mr-2 h-4 w-4" />
          Chat
        </Button>
      </Link>
      
      {canManageAdmin && (
        <>
          <div className="px-3 py-2 mt-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Administration
          </div>
          {ROLE_PERMISSIONS.canViewDocuments(role!) && (
            <Link href="/admin/documents">
              <Button variant={location.startsWith("/admin/documents") ? "secondary" : "ghost"} className="w-full justify-start text-left font-normal" size="sm">
                <FileText className="mr-2 h-4 w-4" />
                Documents
              </Button>
            </Link>
          )}
          {ROLE_PERMISSIONS.canManageMembers(role!) && (
            <Link href="/admin/members">
              <Button variant={location.startsWith("/admin/members") ? "secondary" : "ghost"} className="w-full justify-start text-left font-normal" size="sm">
                <Users className="mr-2 h-4 w-4" />
                Members
              </Button>
            </Link>
          )}
        </>
      )}
    </>
  );

  return (
    <div className="flex min-h-[100dvh] flex-col md:flex-row bg-background">
      {/* Mobile Header */}
      <header className="md:hidden flex h-14 items-center justify-between border-b px-4 bg-card shrink-0">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          <span className="font-semibold">{company?.name || "DocuQuery"}</span>
        </div>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="-mr-2">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0">
            <div className="p-4 border-b">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                <span className="font-semibold text-lg">{company?.name}</span>
              </div>
            </div>
            <div className="flex-1 overflow-auto py-2 px-2 flex flex-col gap-1">
              <NavItems />
            </div>
          </SheetContent>
        </Sheet>
      </header>

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 flex-col border-r bg-card shrink-0">
        <div className="h-14 flex items-center px-4 border-b">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            <span className="font-semibold truncate">{company?.name}</span>
          </div>
        </div>
        <div className="flex-1 overflow-auto py-4 px-3 flex flex-col gap-1">
          <NavItems />
        </div>
        <div className="p-4 border-t mt-auto">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="w-full justify-start px-2 py-6">
                <Avatar className="h-8 w-8 mr-2">
                  <AvatarFallback className="bg-primary/10 text-primary text-xs">
                    A
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-col items-start truncate text-sm">
                  <span className="font-medium">Account</span>
                  <span className="text-xs text-muted-foreground truncate">{role}</span>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>My Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {!isClerk && (
                <DropdownMenuItem onClick={() => window.location.href = "/change-password"}>
                  Change Password
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => isClerk ? signOut() : signOutEmail()}>
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {children}
      </main>
    </div>
  );
}
