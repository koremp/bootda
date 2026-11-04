"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

export default function EditAccountDialog({
  email,
  userId,
  canChangePassword,
  onClose,
}: {
  email: string;
  userId: string;
  canChangePassword: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || !canChangePassword) return;
    setError("");
    setSuccess(false);
    if (password.length < 8)
      return setError("새 비밀번호는 8자 이상 입력해주세요.");
    if (password !== confirmation)
      return setError("새 비밀번호가 일치하지 않습니다.");
    if (password === currentPassword)
      return setError("현재 비밀번호와 다른 비밀번호를 입력해주세요.");
    submitting.current = true;
    setBusy(true);
    try {
      const auth = createClient().auth;
      const verified = await auth.getUser();
      if (
        verified.error ||
        verified.data.user?.id !== userId ||
        !verified.data.user.identities?.some(
          (identity) => identity.provider === "email",
        )
      ) {
        setError("로그인 상태가 변경되었습니다. 다시 로그인해주세요.");
        return;
      }
      const signedIn = await auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (signedIn.error || signedIn.data.user?.id !== userId) {
        setError("현재 비밀번호를 확인해주세요.");
        return;
      }
      const result = await auth.updateUser({
        password,
        current_password: currentPassword,
      });
      if (result.error) {
        const code = result.error.code;
        setError(
          code === "same_password"
            ? "현재 비밀번호와 다른 비밀번호를 입력해주세요."
            : code === "weak_password"
              ? "비밀번호 보안 정책에 맞는 더 강력한 비밀번호를 입력해주세요."
              : code === "reauthentication_needed" ||
                  code === "reauthentication_not_valid"
                ? "다시 로그인한 뒤 비밀번호를 변경해주세요."
                : "비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해주세요.",
        );
        return;
      }
      setCurrentPassword("");
      setPassword("");
      setConfirmation("");
      setSuccess(true);
    } catch {
      setError("연결 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40"
      aria-labelledby="edit-account-title"
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!submitting.current) onClose();
      }}
    >
      <h2 id="edit-account-title" className="text-lg font-semibold">
        회원정보 수정
      </h2>
      <p className="mt-3 break-all text-sm text-muted-foreground">
        이메일: {email}
      </p>
      {canChangePassword ? (
        <form onSubmit={submit} className="mt-5 grid gap-4">
          <h3 className="font-medium">비밀번호 변경</h3>
          <fieldset disabled={busy} className="grid gap-4">
            <label className="grid gap-2 text-sm" htmlFor="current-password">
              현재 비밀번호
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
              />
            </label>
            <label className="grid gap-2 text-sm" htmlFor="new-password">
              새 비밀번호 (8자 이상)
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className="grid gap-2 text-sm" htmlFor="confirm-password">
              새 비밀번호 확인
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </label>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="text-sm text-primary">
              비밀번호가 변경되었습니다. 다음 로그인부터 새 비밀번호를
              사용해주세요.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              닫기
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "변경 중…" : "비밀번호 변경"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-5 grid gap-4">
          <p className="text-sm text-muted-foreground">
            소셜 로그인 계정은 해당 서비스에서 비밀번호를 변경해주세요.
          </p>
          <Button type="button" variant="outline" onClick={onClose}>
            닫기
          </Button>
        </div>
      )}
    </dialog>
  );
}
