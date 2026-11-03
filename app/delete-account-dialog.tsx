"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
export default function DeleteAccountDialog({
  email,
  userId,
  onClose,
  onDeleted,
}: {
  email: string;
  userId: string;
  onClose: () => void;
  onDeleted: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [confirmation, setConfirmation] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    input.current?.focus();
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || confirmation !== "탈퇴") return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", "X-Boot-Da-Good-Job": "1" },
        body: JSON.stringify({ expectedUserId: userId, confirmation }),
      });
      const result = await response.json();
      if (!response.ok || result.deleted !== true)
        throw Error(result.error || "탈퇴를 완료하지 못했습니다.");
      await onDeleted();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "연결 오류가 발생했습니다. 로그인 상태를 확인해주세요.",
      );
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="delete-dialog"
      aria-labelledby="delete-title"
      aria-describedby="delete-description"
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id="delete-title">회원 탈퇴</h2>
      <p>
        <strong>{email}</strong> 계정을 탈퇴합니다.
      </p>
      <p id="delete-description">
        계정과 DB의 전체 지원 기록·변경 이력이 영구 삭제됩니다. 삭제 후 복구할
        수 없습니다.
      </p>
      <p>
        카카오·Google 계정 자체는 삭제되지 않습니다. Chrome 확장의 로컬 기록과
        내려받은 파일은 별도로 남습니다.
      </p>
      <form onSubmit={submit}>
        <label htmlFor="delete-confirmation">
          계속하려면 아래에 <strong>탈퇴</strong>를 입력하세요.
        </label>
        <input
          ref={input}
          id="delete-confirmation"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          disabled={busy}
          autoComplete="off"
        />
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="delete-actions">
          <button type="button" disabled={busy} onClick={onClose}>
            취소
          </button>
          <button
            className="danger"
            type="submit"
            disabled={busy || confirmation !== "탈퇴"}
          >
            {busy ? "탈퇴 처리 중…" : "계정 및 지원 기록 영구 삭제"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
