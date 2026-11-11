"use client";
import { contactLinkProps } from "@/lib/contact-form";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, LogOut, Mail, MessageSquare, UserRound } from "lucide-react";
import DeleteAccountDialog from "./delete-account-dialog";
import EditAccountDialog from "./edit-account-dialog";
import { createClient } from "../lib/supabase/client";
export default function AccountControls({
  email,
  userId,
  feedbackFormUrl,
  canChangePassword = false,
}: {
  email: string;
  userId: string;
  feedbackFormUrl?: string;
  canChangePassword?: boolean;
}) {
  const [error, setError] = useState(""),
    [deleting, setDeleting] = useState(false);
  const finishingDeletion = useRef(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange((event, session) => {
      if (finishingDeletion.current || deleting) return;
      if (
        event === "SIGNED_OUT" ||
        (event === "SIGNED_IN" && session?.user.id !== userId)
      )
        window.location.replace("/login");
    });
    return () => subscription.unsubscribe();
  }, [userId, deleting]);
  async function logout() {
    const { error } = await createClient().auth.signOut({ scope: "local" });
    if (error) {
      setError("로그아웃하지 못했습니다. 다시 시도해주세요.");
      return;
    }
    window.location.replace("/login");
  }
  async function deleted() {
    finishingDeletion.current = true;
    try {
      localStorage.removeItem("job-ledger.v1." + userId);
    } catch {}
    try {
      await createClient().auth.signOut({ scope: "local" });
    } catch {}
    window.location.replace("/login?deleted=1");
  }
  return (
    <>
      <div className="workspace-width border-b bg-white">
        <div className="page-shell flex h-[72px] items-center justify-between gap-3">
          <Brand />
          <div className="flex min-w-0 items-center gap-3 lg:gap-5">
            <Button asChild variant="ghost" size="sm" className="max-[360px]:hidden">
              <Link href="/intro">서비스 소개</Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="min-w-0 gap-2" aria-label="계정 메뉴">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#edf1e7] text-primary">
                    <UserRound className="size-3.5" />
                  </span>
                  <span className="hidden min-w-0 max-w-48 truncate text-xs sm:block">
                    {email}
                  </span>
                  <ChevronDown className="size-3 shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="max-w-64 truncate text-xs">
                  {email}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <UserRound />
                  회원정보 수정
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a {...contactLinkProps}>
                    <Mail />
                    문의하기
                  </a>
                </DropdownMenuItem>
                {feedbackFormUrl && (
                  <DropdownMenuItem asChild>
                    <a href={feedbackFormUrl} target="_blank" rel="noopener noreferrer">
                      <MessageSquare aria-hidden="true" />
                      버그·개선 제보 ↗
                    </a>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => void logout()}>
                  <LogOut />
                  로그아웃
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive"
                  onSelect={() => setDeleting(true)}
                >
                  회원 탈퇴
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
      {error && (
        <p role="alert" className="error mx-auto mt-4 max-w-3xl">
          {error}
        </p>
      )}
      {deleting && (
        <DeleteAccountDialog
          email={email}
          userId={userId}
          onClose={() => setDeleting(false)}
          onDeleted={deleted}
        />
      )}
      {editing && (
        <EditAccountDialog
          email={email}
          userId={userId}
          canChangePassword={canChangePassword}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
}
