import { MapPin, Plus } from "lucide-react";
import React, { useMemo } from "react";

import type { CalendarCategory, CalendarEvent } from "../types";
import type { AgendaDayGroup } from "./types";
import type {
  DateTransitionPhase,
  SlideDirection,
} from "./use-date-transition";

import { getHorizontalTransitionClass } from "./use-date-transition";

export interface CalendarMobileSpotlightProps {
  agendaDays: AgendaDayGroup[];
  categoryMap: Map<string, CalendarCategory>;
  currentDateStr: string;
  todayStr: string;
  transitionPhase?: DateTransitionPhase;
  slideDirection?: SlideDirection;
  isCompact?: boolean;
  onSelectEvent: (event: CalendarEvent, e?: React.MouseEvent) => void;
  onOpenNewEvent: (dateStr?: string) => void;
}

function parseMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function formatCompactPart(
  hours24: number,
  minutes: number,
  includePeriod: boolean,
): string {
  const period = hours24 >= 12 ? "PM" : "AM";
  const h12 = hours24 % 12 || 12;
  const timePart =
    minutes === 0 ? `${h12}` : `${h12}:${String(minutes).padStart(2, "0")}`;
  return includePeriod ? `${timePart}${period}` : timePart;
}

function formatCompactTimeRange(startTime: string, endTime: string): string {
  const startMins = parseMinutes(startTime);
  const endMins = parseMinutes(endTime);

  if (startMins === null || endMins === null) {
    return `${startTime}–${endTime}`;
  }

  const startH = Math.floor(startMins / 60);
  const startM = startMins % 60;
  const endH = Math.floor(endMins / 60);
  const endM = endMins % 60;

  const samePeriod = startH >= 12 === endH >= 12;
  const startLabel = formatCompactPart(startH, startM, !samePeriod);
  const endLabel = formatCompactPart(endH, endM, true);

  return `${startLabel}-${endLabel}`;
}

export const CalendarMobileSpotlight: React.FC<
  CalendarMobileSpotlightProps
> = ({
  agendaDays,
  categoryMap,
  currentDateStr,
  todayStr,
  transitionPhase = "idle",
  slideDirection = 1,
  isCompact = false,
  onSelectEvent,
  onOpenNewEvent,
}) => {
  const nextUp = useMemo(() => {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    for (const group of agendaDays) {
      if (group.events.length === 0) continue;

      if (group.dateStr === todayStr) {
        const upcomingToday = group.events.find((evt) => {
          const endMins = parseMinutes(evt.endTime);
          return endMins === null || endMins >= nowMins;
        });

        if (upcomingToday) {
          return { event: upcomingToday, dateStr: group.dateStr };
        }
      }

      return { event: group.events[0], dateStr: group.dateStr };
    }

    return null;
  }, [agendaDays, todayStr]);

  const fadeClass = getHorizontalTransitionClass(
    transitionPhase,
    slideDirection,
  );

  const sectionPaddingClass = isCompact ? "px-5 py-2.5" : "px-5 pt-5 pb-6";

  const headingCollapseClass = `grid transition-all duration-200 ease-out ${
    isCompact
      ? "grid-rows-[0fr] opacity-0 mb-0"
      : "grid-rows-[1fr] opacity-100 mb-3"
  }`;

  if (!nextUp) {
    return (
      <section
        data-compact={isCompact ? "true" : "false"}
        className={`shrink-0 overflow-x-hidden text-white select-none transition-[padding] duration-200 ease-out ${sectionPaddingClass}`}
      >
        <div className={fadeClass}>
          <div className={headingCollapseClass}>
            <div className="overflow-hidden">
              <h2 className="text-[18px] font-semibold tracking-tight text-white">
                No upcoming events
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {isCompact && (
              <span className="shrink-0 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                Up next
              </span>
            )}
            <button
              type="button"
              onClick={() => onOpenNewEvent(currentDateStr)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#facc15] font-semibold text-zinc-950 shadow-xs transition-all hover:bg-[#eab308] active:scale-95 ${
                isCompact ? "px-3 py-1 text-[12px]" : "px-4 py-1.5 text-[13px]"
              }`}
            >
              <Plus className="size-3.5" strokeWidth={2.5} />
              <span>Schedule event</span>
            </button>
            <span
              className={`inline-flex shrink-0 items-center rounded-full bg-[#27272a] font-medium text-zinc-300 ${
                isCompact ? "px-3 py-1 text-[12px]" : "px-4 py-1.5 text-[13px]"
              }`}
            >
              Clear schedule
            </span>
          </div>
        </div>
      </section>
    );
  }

  const { event, dateStr } = nextUp;
  const category = categoryMap.get(event.calendarId);
  const timeLabel = formatCompactTimeRange(event.startTime, event.endTime);
  const secondaryTag = event.location ?? category?.name;

  return (
    <section
      aria-label="Next upcoming event"
      data-compact={isCompact ? "true" : "false"}
      className={`shrink-0 overflow-x-hidden text-white select-none transition-[padding] duration-200 ease-out ${sectionPaddingClass}`}
    >
      <div className={fadeClass}>
        <div className={headingCollapseClass}>
          <div className="flex items-baseline justify-between gap-2 overflow-hidden">
            <h2 className="text-[18px] font-semibold tracking-tight text-white">
              Next upcoming event
            </h2>
            {dateStr !== currentDateStr && (
              <span className="text-[11px] font-medium text-zinc-400">
                {dateStr === todayStr ? "Today" : dateStr}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {isCompact && (
            <span className="shrink-0 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
              Up next
            </span>
          )}
          <button
            type="button"
            onClick={(e) => onSelectEvent(event, e)}
            className={`inline-flex max-w-[210px] shrink-0 items-center truncate rounded-full bg-[#facc15] font-semibold tracking-tight text-zinc-950 shadow-xs transition-all hover:bg-[#eab308] active:scale-95 ${
              isCompact ? "px-3 py-1 text-[13px]" : "px-4 py-1.5 text-[14px]"
            }`}
          >
            <span className="truncate">{event.title}</span>
          </button>

          <button
            type="button"
            onClick={(e) => onSelectEvent(event, e)}
            className={`inline-flex shrink-0 items-center rounded-full bg-[#27272a] font-medium text-zinc-100 tabular-nums transition-all hover:bg-[#3f3f46] ${
              isCompact ? "px-3 py-1 text-[13px]" : "px-4 py-1.5 text-[14px]"
            }`}
          >
            {timeLabel}
          </button>

          {secondaryTag && (
            <span
              className={`inline-flex max-w-[160px] shrink-0 items-center gap-1.5 truncate rounded-full bg-[#27272a]/85 font-medium text-zinc-300 ${
                isCompact
                  ? "px-2.5 py-1 text-[12px]"
                  : "px-3.5 py-1.5 text-[13px]"
              }`}
            >
              {event.location ? (
                <MapPin
                  className="size-3.5 shrink-0 text-zinc-400"
                  strokeWidth={1.75}
                />
              ) : (
                category && (
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: category.dotColor }}
                  />
                )
              )}
              <span className="truncate">{secondaryTag}</span>
            </span>
          )}
        </div>
      </div>
    </section>
  );
};
