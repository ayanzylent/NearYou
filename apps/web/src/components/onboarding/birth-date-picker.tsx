"use client";

import { profileConstants } from "@nearyou/constants";
import { format, parseISO, subYears } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const birthDateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long" });
const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "long" });
const weekdayFormat = new Intl.DateTimeFormat("en-IN", { weekday: "narrow" });
const firstBirthMonth = parseISO("0001-01-01");

type BirthDatePickerProps = Pick<
  ComponentProps<typeof Button>,
  "id" | "aria-invalid" | "aria-describedby"
> & {
  value: string;
  onChange: (value: string) => void;
};

export function BirthDatePicker({ value, onChange, ...props }: BirthDatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = value ? parseISO(value) : undefined;
  const today = new Date();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          {...props}
          type="button"
          variant="outline"
          data-empty={!selected}
          className="h-auto min-h-12 w-full justify-start px-5 py-2 text-left font-normal whitespace-normal data-[empty=true]:text-muted-foreground"
        >
          <CalendarIcon aria-hidden="true" />
          {selected ? birthDateFormat.format(selected) : "Select date"}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="center"
        aria-label="Choose date of birth"
        collisionPadding={12}
        className="@container max-h-(--radix-popover-content-available-height) w-[280px] max-w-[calc(100vw-8px)] overflow-y-auto p-0"
      >
        <Calendar
          mode="single"
          required
          selected={selected}
          defaultMonth={selected ?? subYears(today, profileConstants.minAge)}
          startMonth={firstBirthMonth}
          endMonth={today}
          disabled={{ after: today }}
          captionLayout="dropdown"
          hideNavigation
          reverseYears
          showOutsideDays={false}
          formatters={{
            formatMonthDropdown: (date) => monthFormat.format(date),
            formatWeekdayName: (date) => weekdayFormat.format(date),
          }}
          classNames={{
            month_caption: "w-full",
            dropdowns:
              "grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2 [@container(max-width:15rem)]:grid-cols-1",
            dropdown_root:
              "relative min-w-0 rounded-4xl border border-input bg-input/30 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
            dropdown: "absolute inset-0 z-10 size-full cursor-pointer opacity-0",
            caption_label:
              "pointer-events-none flex min-h-10 items-center justify-between gap-1.5 px-3 py-2 text-sm font-medium wrap-anywhere [&>svg]:shrink-0 [&>svg]:text-muted-foreground",
          }}
          className="mx-auto px-[8px] py-[12px] [--cell-size:32px]"
          onSelect={(date) => {
            onChange(format(date, "yyyy-MM-dd"));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
