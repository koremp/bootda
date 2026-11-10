"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function PersonalRatingSelect({
  company,
  className,
  value,
  disabled,
  onChange,
}: {
  company: string;
  className?: string;
  value?: number;
  disabled?: boolean;
  onChange: (rating: number | undefined) => boolean | Promise<boolean>;
}) {
  const format = (rating: number | undefined) =>
    rating === undefined ? "" : String(rating);
  const [draft, setDraft] = useState(format(value)),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const latest = useRef(value);
  latest.current = value;
  const focused = useRef(false),
    saving = useRef(false),
    badInput = useRef(false),
    cancelBlur = useRef(false);
  const quickSelect = useRef<HTMLSelectElement>(null);
  const errorId = useId();
  useEffect(() => {
    if (!focused.current) setDraft(format(value));
  }, [value]);
  const choices = Array.from({ length: 6 }, (_, index) => index);
  async function commit(raw: string) {
    if (disabled || saving.current) return;
    const rating = raw === "" ? undefined : Number(raw);
    if (
      badInput.current ||
      (rating !== undefined &&
        (!Number.isFinite(rating) || rating < 0 || rating > 5))
    ) {
      setError("0~5 사이로 입력해주세요.");
      return;
    }
    setError("");
    if (rating === latest.current) {
      setDraft(format(latest.current));
      return;
    }
    saving.current = true;
    setPending(true);
    setDraft(raw);
    try {
      if (!(await onChange(rating))) setDraft(format(latest.current));
    } catch {
      setDraft(format(latest.current));
      setError("저장하지 못했습니다. 다시 입력해주세요.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }
  return (
    <div className="w-28 shrink-0">
      <div
        className={cn(
          "flex h-11 sm:h-7 items-center rounded-md border bg-white text-sm text-amber-800 focus-within:ring-2 focus-within:ring-ring/30",
          className,
        )}
      >
        <input
          type="number"
          min="0"
          max="5"
          step="0.1"
          placeholder="미평가"
          aria-label={`${company} 주관적 별점 직접 입력`}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          title="0~5점을 직접 입력하고 Enter 또는 다른 곳을 클릭하면 저장됩니다."
          className="h-full w-0 min-w-0 flex-1 appearance-textfield rounded-l-md bg-transparent px-2 outline-none disabled:opacity-50 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          value={draft}
          disabled={disabled || pending}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(event) => {
            badInput.current = event.target.validity.badInput;
            setDraft(event.target.value);
            setError("");
          }}
          onBlur={(event) => {
            focused.current = false;
            if (cancelBlur.current) {
              cancelBlur.current = false;
              return;
            }
            if (event.relatedTarget === quickSelect.current) return;
            void commit(draft);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
            if (event.key === "Escape") {
              event.preventDefault();
              cancelBlur.current = true;
              badInput.current = false;
              setError("");
              setDraft(format(latest.current));
              event.currentTarget.blur();
            }
          }}
        />
        <span className="shrink-0 pr-1.5 text-muted-foreground">/ 5</span>
        <div className="relative flex h-full w-11 sm:w-7 shrink-0 items-center justify-center border-l">
          <ChevronDown
            className="size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <select
            ref={quickSelect}
            aria-label={`${company} 주관적 별점 빠른 선택`}
            title="0, 1, 2, 3, 4, 5점 중 선택"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            value={value ?? ""}
            disabled={disabled || pending}
            onChange={(event) => {
              badInput.current = false;
              void commit(event.target.value);
            }}
            onBlur={() => {
              if (!saving.current) void commit(draft);
            }}
          >
            <option value="">미평가</option>
            {value !== undefined && !Number.isInteger(value) && (
              <option value={value} hidden disabled>
                {value}
              </option>
            )}
            {choices
              .sort((a, b) => a - b)
              .map((rating) => (
                <option key={rating} value={rating}>
                  {rating}
                </option>
              ))}
          </select>
        </div>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
