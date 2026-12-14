import { Button } from "@ui/button";
import { getWeekDays } from "@yaad/core/store/use-calendar-store";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import React, { useMemo } from "react";

import { useMobileMonthGrid } from "./use-mobile-month-grid";

export interface CalendarMobileStripProps {
  currentDate: Date;
  currentDateStr: string;
  todayStr: string;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onSelectDate: (date: Date, dateStr: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onGoToToday: () => void;
  eventDatesSet: Set<string>;
}

const MOBILE_WEEKDAY_HEADERS = (
  <div className="grid grid-cols-7 text-center pb-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
    <span>Mon</span>
    <span>Tue</span>
    <span>Wed</span>
    <span>Thu</span>
    <span>Fri</span>
    <span>Sat</span>
    <span>Sun</span>
  </div>
);

export const CalendarMobileStrip: React.FC<CalendarMobileStripProps> = ({
  currentDate,
  currentDateStr,
  todayStr,
  isExpanded,
  onToggleExpand,
  onSelectDate,
  onPrevWeek,
  onNextWeek,
  onGoToToday,
  eventDatesSet,
}) => {
  const isTodaySelected = currentDateStr === todayStr;
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthTitle = useMemo(() => {
    return new Date(year, month, 1).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  }, [year, month]);

  const weekDays = useMemo(() => {
    return getWeekDays(currentDate, todayStr);
  }, [currentDate, todayStr]);

  const miniMonthDays = useMobileMonthGrid({
    currentDate,
    isExpanded,
    eventDatesSet,
  });

  return (
    <section className="shrink-0 px-4 pt-1 pb-4 select-none">
      {/* Month Title & Week Navigation */}
      <div className="flex items-center justify-between pb-3">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          className="flex items-center gap-1.5 font-semibold text-[14px] text-muted-foreground hover:text-foreground transition-colors"
        >
          <span>{monthTitle}</span>
          <span
            className={`inline-flex transition-transform duration-300 ease-(--spring) ${
              isExpanded ? "rotate-180" : ""
            }`}
          >
            <ChevronDown className="size-3.5" strokeWidth={1.75} />
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          {!isTodaySelected && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onGoToToday}
              className="rounded-full bg-[#ff3b30]/10 px-2.5 h-6 text-[11px] font-semibold text-[#ff3b30] hover:bg-[#ff3b30]/15 hover:text-[#ff3b30]"
            >
              Today
            </Button>
          )}

          <div className="flex items-center gap-0.5 rounded-full border border-border/70 bg-muted/40 p-0.5 dark:border-white/10 dark:bg-zinc-800/70">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={onPrevWeek}
              aria-label="Previous week"
              title="Previous week"
              className="rounded-full text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="size-3.5" strokeWidth={1.75} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={onNextWeek}
              aria-label="Next week"
              title="Next week"
              className="rounded-full text-muted-foreground hover:text-foreground"
            >
              <ChevronRight className="size-3.5" strokeWidth={1.75} />
            </Button>
          </div>
        </div>
      </div>

      {/* TODO: fix border on not selected state so button does't have too much style shift */}
      {/* EXPANDED FULL MONTH GRID */}
      <div
        aria-label="Expanded month calendar"
        aria-hidden={!isExpanded}
        inert={!isExpanded}
        data-expanded={isExpanded ? "true" : "false"}
        className={`grid transition-[grid-template-rows,opacity,transform] duration-300 ease-(--spring) ${
          isExpanded
            ? "grid-rows-[1fr] opacity-100 translate-y-0"
            : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none"
        }`}
      >
        <div className="min-h-0  overflow-hidden">
          <div className="pb-2 pt-2 border-t border-border/50">
            {MOBILE_WEEKDAY_HEADERS}
            <div className="grid grid-cols-7 text-center gap-y-1.5 text-[13px]">
              {miniMonthDays.map((cell) => {
                const isSelected = cell.dateStr === currentDateStr;
                const isToday = cell.dateStr === todayStr;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => onSelectDate(cell.date, cell.dateStr)}
                    className={`relative flex size-9 mx-auto flex-col items-center justify-center rounded-md transition-none ${
                      isSelected
                        ? "bg-[#ff3b30] font-bold text-white shadow-sm"
                        : isToday
                          ? "border border-[#ff3b30]/70 text-[#ff3b30] font-bold"
                          : cell.isCurrentMonth
                            ? "text-foreground hover:bg-muted font-medium"
                            : "text-muted-foreground/35"
                    }`}
                  >
                    <span className="tabular-nums">{cell.dayNum}</span>
                    {cell.hasEvents && !isSelected && (
                      <span className="absolute bottom-1 size-1 rounded-full bg-[#ff3b30]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 7-DAY TEAR-OFF WEEK STRIP (When collapsed) */}
      <div
        aria-hidden={isExpanded}
        inert={isExpanded}
        data-collapsed={isExpanded ? "true" : "false"}
        className={`grid transition-[grid-template-rows,opacity,transform] duration-300 ease-(--spring) ${
          isExpanded
            ? "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none"
            : "grid-rows-[1fr] opacity-100 translate-y-0"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="grid grid-cols-7 py-2 items-center gap-1 text-center">
            {weekDays.map((d) => {
              const isSelected = d.dateStr === currentDateStr;
              const hasEvents = eventDatesSet.has(d.dateStr);
              const weekdayShort = d.name.toUpperCase();

              if (isSelected) {
                return (
                  <button
                    key={d.dateStr}
                    type="button"
                    onClick={() => onSelectDate(d.date, d.dateStr)}
                    aria-pressed="true"
                    className="mx-auto flex w-full max-w-[46px] flex-col items-center overflow-hidden rounded-xl bg-white ring-1 ring-black/6 transition-none dark:bg-zinc-800 dark:ring-white/12"
                  >
                    <span className="w-full bg-[#ff3b30] py-1 text-center text-[10px] font-bold tracking-wider text-white uppercase leading-none">
                      {weekdayShort}
                    </span>
                    <div className="flex flex-col items-center justify-center py-1.5">
                      <span className="flex size-7 items-center justify-center text-[17px] font-bold leading-none text-zinc-900 tabular-nums dark:text-zinc-50">
                        {d.dayNumber}
                      </span>
                      <span className="mt-0.5 h-1 flex items-center justify-center">
                        {hasEvents && (
                          <span className="size-1 rounded-full bg-[#ff3b30]" />
                        )}
                      </span>
                    </div>
                  </button>
                );
              }

              return (
                <button
                  key={d.dateStr}
                  type="button"
                  onClick={() => onSelectDate(d.date, d.dateStr)}
                  aria-pressed="false"
                  className="mx-auto flex w-full max-w-[46px] flex-col items-center overflow-hidden rounded-2xl transition-none hover:bg-muted/60"
                >
                  <span
                    className={`w-full py-1 text-center text-[10px] font-semibold tracking-wider uppercase leading-none ${
                      d.isToday ? "text-[#ff3b30]" : "text-muted-foreground"
                    }`}
                  >
                    {weekdayShort}
                  </span>
                  <div className="flex flex-col items-center justify-center py-1.5">
                    <span
                      className={`flex size-7 items-center justify-center rounded-full text-[16px] font-semibold leading-none tabular-nums ${
                        d.isToday
                          ? "bg-[#ff3b30]/10 text-[#ff3b30] font-bold"
                          : "text-foreground"
                      }`}
                    >
                      {d.dayNumber}
                    </span>
                    <span className="mt-0.5 h-1 flex items-center justify-center">
                      {hasEvents && (
                        <span
                          className={`size-1 rounded-full ${
                            d.isToday
                              ? "bg-[#ff3b30]"
                              : "bg-muted-foreground/60"
                          }`}
                        />
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
