import React, { useState } from "react";
import { Redirect } from "wouter";
import { useAppAuth } from "@/providers/AuthProvider";
import { ROLE_PERMISSIONS } from "@/constants";
import AppLayout from "@/components/layout/AppLayout";
import { useListMembers, useRemoveMember, useAddMember } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format } from "date-fns";
import { Trash2, UserPlus, ShieldAlert } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListMembersQueryKey } from "@workspace/api-client-react";

export default function AdminMembers() {
  const { role, companyId } = useAppAuth();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newUserId, setNewUserId] = useState("");
  const [newUserRole, setNewUserRole] = useState<"admin" | "member">("member");
  
  const queryClient = useQueryClient();
  const { data: members, isLoading } = useListMembers();
  const removeMember = useRemoveMember();
  const addMember = useAddMember();

  if (!role || !ROLE_PERMISSIONS.canManageMembers(role)) {
    return <Redirect to="/dashboard" />;
  }

  const handleRemove = (memberId: string) => {
    if (confirm("Are you sure you want to remove this member?")) {
      removeMember.mutate({ memberId }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListMembersQueryKey() });
        }
      });
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserId.trim()) return;

    addMember.mutate({
      data: {
        clerk_user_id: newUserId,
        role: newUserRole
      }
    }, {
      onSuccess: () => {
        setIsAddOpen(false);
        setNewUserId("");
        setNewUserRole("member");
        queryClient.invalidateQueries({ queryKey: getListMembersQueryKey() });
      }
    });
  };

  return (
    <AppLayout>
      <div className="flex-1 p-6 lg:p-8 max-w-6xl mx-auto w-full">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Members</h1>
            <p className="text-muted-foreground mt-1">Manage team access and roles.</p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button>
                <UserPlus className="mr-2 h-4 w-4" />
                Add Member
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Team Member</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAdd} className="space-y-4 mt-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Clerk User ID</label>
                  <Input 
                    placeholder="user_2..." 
                    value={newUserId} 
                    onChange={(e) => setNewUserId(e.target.value)} 
                  />
                  <p className="text-xs text-muted-foreground">In a real app, this would be an email invite system.</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Role</label>
                  <Select value={newUserRole} onValueChange={(v: "admin" | "member") => setNewUserRole(v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="member">Member (Can query & view)</SelectItem>
                      <SelectItem value="admin">Admin (Can manage docs & members)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" className="w-full" disabled={addMember.isPending}>
                  {addMember.isPending ? "Adding..." : "Add Member"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="border rounded-xl bg-card overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>User ID</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                    Loading members...
                  </TableCell>
                </TableRow>
              ) : members?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                    No members found.
                  </TableCell>
                </TableRow>
              ) : (
                members?.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="font-mono text-sm">{member.clerk_user_id}</TableCell>
                    <TableCell>
                      <Badge variant={member.role === "owner" ? "default" : member.role === "admin" ? "secondary" : "outline"}>
                        {member.role}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {format(new Date(member.joined_at), "MMM d, yyyy")}
                    </TableCell>
                    <TableCell className="text-right">
                      {member.role !== "owner" && (
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleRemove(member.id)}
                          disabled={removeMember.isPending}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </AppLayout>
  );
}
