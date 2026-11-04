"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { validFilterDate } from "@/lib/ledger-filters";

export function DateFilter({
  label,
  value,
  min,
  max,
  maxToday = false,
  onChange,
}: {
  label: string;
  value: string;
  min?: string;
  max?: string;
  maxToday?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = validFilterDate(value) ? parseISO(value) : undefined;
  min = min && validFilterDate(min) ? min : undefined;
  max = max && validFilterDate(max) ? max : undefined;
  const today = format(new Date(), "yyyy-MM-dd");
  const upperBound = maxToday && (!max || max > today) ? today : max;

  return (
    <div className="flex min-w-0 flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-2">
      <span className="whitespace-nowrap">{label}</span>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <Button
            type="button"
            variant="outline"
            aria-label={label}
            className={cn(
              "w-full justify-start bg-white px-3 font-normal sm:w-40",
              !value && "text-muted-foreground",
            )}
          >
            <CalendarDays className="size-4" />
            {selected ? format(selected, "yyyy.MM.dd") : "날짜 선택"}
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            data-slot="popover-content"
            aria-label={`${label} 달력`}
            align="start"
            sideOffset={8}
            collisionPadding={12}
            className="z-50 w-fit rounded-xl border bg-popover text-popover-foreground shadow-lg outline-none"
          >
            <Calendar
              mode="single"
              locale={ko}
              captionLayout="dropdown"
              startMonth={new Date(1970, 0)}
              endMonth={
                upperBound
                  ? parseISO(upperBound)
                  : new Date(new Date().getFullYear() + 10, 11)
              }
              selected={selected}
              defaultMonth={
                selected ??
                (min
                  ? parseISO(min)
                  : upperBound
                    ? parseISO(upperBound)
                    : undefined)
              }
              autoFocus
              disabled={[
                ...(min ? [{ before: parseISO(min) }] : []),
                ...(upperBound ? [{ after: parseISO(upperBound) }] : []),
              ]}
              onSelect={(date) => {
                onChange(date ? format(date, "yyyy-MM-dd") : "");
                setOpen(false);
              }}
              labels={{
                labelNext: () => "다음 달",
                labelPrevious: () => "이전 달",
                labelYearDropdown: () => "연도 선택",
                labelMonthDropdown: () => "월 선택",
              }}
              className="rounded-xl [--cell-size:2.25rem]"
            />
            <div className="border-t p-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-muted-foreground"
                disabled={!value}
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                날짜 지우기
              </Button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
