"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Trash2, Loader2 } from "lucide-react";
export default function DeleteRecordsDialog({
  count,
  onConfirm,
  onClose,
}: {
  count: number;
  onConfirm: () => Promise<boolean>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    cancel = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    cancel.current?.focus();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="delete-records-title"
      aria-describedby="delete-records-description"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border bg-white p-7 shadow-2xl backdrop:bg-black/30 backdrop:backdrop-blur-sm"
    >
      <span className="mb-5 flex size-11 items-center justify-center rounded-xl bg-red-50 text-destructive">
        <Trash2 className="size-5" />
      </span>
      <h2 id="delete-records-title" className="text-xl font-semibold">
        지원 기록 {count}건을 삭제할까요?
      </h2>
      <p
        id="delete-records-description"
        className="mt-3 text-sm leading-6 text-muted-foreground"
      >
        선택한 지원 기록과 변경 이력이 계정에서 삭제됩니다. 삭제한 기록은 복구할
        수 없습니다.
      </p>
      {error && (
        <p role="alert" className="error mt-4">
          {error}
        </p>
      )}
      <div className="mt-7 flex justify-end gap-2">
        <Button
          ref={cancel}
          variant="outline"
          disabled={busy}
          onClick={onClose}
        >
          취소
        </Button>
        <Button
          variant="destructive"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              if (await onConfirm()) onClose();
              else
                setError(
                  "삭제하지 못했습니다. 기록을 새로고침한 뒤 다시 시도해주세요.",
                );
            } catch {
              setError("삭제 중 오류가 발생했습니다. 다시 시도해주세요.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? (
            <>
              <Loader2 className="animate-spin" />
              삭제 중…
            </>
          ) : (
            "삭제하기"
          )}
        </Button>
      </div>
    </dialog>
  );
}
