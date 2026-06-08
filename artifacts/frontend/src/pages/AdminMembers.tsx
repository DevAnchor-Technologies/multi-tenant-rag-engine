import React, { useState } from "react";
import { Redirect } from "wouter";
import { useAppAuth } from "@/providers/AuthProvider";
import { ROLE_PERMISSIONS } from "@/constants";
import AppLayout from "@/components/layout/AppLayout";
import {
  useListMembers,
  useRemoveMember,
  useAddMember,
  useListJoinRequests,
  useReviewJoinRequest,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format } from "date-fns";
import { Trash2, UserPlus, CheckCircle, XCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListMembersQueryKey, getListJoinRequestsQueryKey } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";

export default function AdminMembers() {
  const { role } = useAppAuth();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "member">("member");
  const [activeTab, setActiveTab] = useState("members");

  const queryClient = useQueryClient();
  const { data: members, isLoading: membersLoading } = useListMembers();
  const { data: joinRequests, isLoading: requestsLoading } = useListJoinRequests();
  const removeMember = useRemoveMember();
  const addMember = useAddMember();
  const reviewRequest = useReviewJoinRequest();

  if (!role || !ROLE_PERMISSIONS.canManageMembers(role)) {
    return <Redirect to="/dashboard" />;
  }

  const handleRemove = (memberId: string) => {
    if (confirm("Are you sure you want to remove this member?")) {
      removeMember.mutate({ memberId }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: getListMembersQueryKey() }),
      });
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || !newName.trim() || !newPassword.trim()) return;

    addMember.mutate({
      data: {
        email: newEmail,
        name: newName,
        password: newPassword,
        role: newRole,
      }
    }, {
      onSuccess: () => {
        setIsAddOpen(false);
        setNewEmail("");
        setNewName("");
        setNewPassword("");
        setNewRole("member");
        queryClient.invalidateQueries({ queryKey: getListMembersQueryKey() });
      },
    });
  };

  const handleReview = (requestId: string, action: "approve" | "decline") => {
    reviewRequest.mutate({ requestId, data: { action } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListJoinRequestsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListMembersQueryKey() });
      },
    });
  };

  return (
    <AppLayout>
      <div className="flex-1 p-6 lg:p-8 max-w-6xl mx-auto w-full">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Members</h1>
            <p className="text-muted-foreground mt-1">Manage team access, roles, and join requests.</p>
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
                  <Label>Email</Label>
                  <Input placeholder="john@company.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label>Name</Label>
                  <Input placeholder="John Doe" value={newName} onChange={(e) => setNewName(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label>Password</Label>
                  <Input type="password" placeholder="Min 8 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <Select value={newRole} onValueChange={(v: "admin" | "member") => setNewRole(v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="member">Member</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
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

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6">
            <TabsTrigger value="members">Members</TabsTrigger>
            <TabsTrigger value="requests">Join Requests {joinRequests && joinRequests.length > 0 && (
              <Badge variant="destructive" className="ml-1">{joinRequests.length}</Badge>
            )}</TabsTrigger>
          </TabsList>

          <TabsContent value="members">
            <div className="border rounded-xl bg-card overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {membersLoading ? (
                    <TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">Loading members...</TableCell></TableRow>
                  ) : members?.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">No members found.</TableCell></TableRow>
                  ) : (
                    members?.map((member) => (
                      <TableRow key={member.id}>
                        <TableCell className="font-medium">{member.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{member.email}</TableCell>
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
                            <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive hover:bg-destructive/10"
                              onClick={() => handleRemove(member.id)} disabled={removeMember.isPending}>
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
          </TabsContent>

          <TabsContent value="requests">
            <div className="border rounded-xl bg-card overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Requested</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requestsLoading ? (
                    <TableRow><TableCell colSpan={4} className="h-24 text-center text-muted-foreground">Loading requests...</TableCell></TableRow>
                  ) : joinRequests?.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="h-24 text-center text-muted-foreground">No pending join requests.</TableCell></TableRow>
                  ) : (
                    joinRequests?.map((request) => (
                      <TableRow key={request.id}>
                        <TableCell className="font-medium">{request.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{request.email}</TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {format(new Date(request.requested_at), "MMM d, yyyy")}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button variant="ghost" size="sm" className="text-green-600 hover:text-green-600 hover:bg-green-50"
                              onClick={() => handleReview(request.id, "approve")} disabled={reviewRequest.isPending}>
                              <CheckCircle className="h-4 w-4 mr-1" /> Approve
                            </Button>
                            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10"
                              onClick={() => handleReview(request.id, "decline")} disabled={reviewRequest.isPending}>
                              <XCircle className="h-4 w-4 mr-1" /> Decline
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </AppLayout>
  );
}
