import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Plus } from "lucide-react";
import React from "react";

import type { CalendarCategory, CalendarEvent } from "../types";
import type { AgendaDayGroup } from "./types";
import type {
  DateTransitionPhase,
  SlideDirection,
} from "./use-date-transition";

import { CalendarMobileEventCard } from "./calendar-mobile-event-card";
import { getHorizontalTransitionClass } from "./use-date-transition";

export interface CalendarMobileAgendaProps {
  agendaDays: AgendaDayGroup[];
  categoryMap: Map<string, CalendarCategory>;
  transitionPhase?: DateTransitionPhase;
  slideDirection?: SlideDirection;
  scrollRef?: React.RefObject<HTMLElement | null>;
  onScrollChange?: (scrollTop: number) => void;
  onSelectEvent: (event: CalendarEvent, e?: React.MouseEvent) => void;
  onOpenNewEvent: (dateStr: string) => void;
}

export const CalendarMobileAgenda: React.FC<CalendarMobileAgendaProps> = ({
  agendaDays,
  categoryMap,
  transitionPhase = "idle",
  slideDirection = 1,
  scrollRef,
  onScrollChange,
  onSelectEvent,
  onOpenNewEvent,
}) => {
  const slideClass = getHorizontalTransitionClass(
    transitionPhase,
    slideDirection,
  );

  return (
    <main
      ref={scrollRef}
      aria-label="Agenda list"
      data-transitioning={transitionPhase !== "idle" ? "true" : "false"}
      data-slide-direction={String(slideDirection)}
      onScroll={(e) => onScrollChange?.(e.currentTarget.scrollTop)}
      className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto rounded-t-[28px] bg-background px-4 pt-5 pb-28 text-foreground shadow-[0_-8px_24px_rgba(0,0,0,0.2)] scroll-fade dark:bg-[#18181b]"
    >
      <div className={`space-y-5 ${slideClass}`}>
        {agendaDays.map((dayGroup) => (
          <section key={dayGroup.dateStr} className="flex flex-col gap-2.5">
            {/* Date Group Header: e.g. "Feb 5 · Tomorrow · Thursday" */}
            <div className="flex items-baseline justify-between pt-0.5">
              <h3 className="text-[14px] font-bold text-foreground tracking-tight">
                {dayGroup.headerDateLabel}
              </h3>
              {dayGroup.events.length > 0 && (
                <Badge
                  variant="outline"
                  className="text-[10px] font-semibold h-5 rounded-full px-2"
                >
                  {dayGroup.events.length}{" "}
                  {dayGroup.events.length === 1 ? "event" : "events"}
                </Badge>
              )}
            </div>

            {/* Events for this day */}
            {dayGroup.events.length === 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenNewEvent(dayGroup.dateStr)}
                className="w-full justify-start border-dashed text-xs text-muted-foreground h-10 gap-2 rounded-2xl hover:text-foreground"
              >
                <Plus className="size-3.5" strokeWidth={1.75} />
                <span>No events. Tap to schedule.</span>
              </Button>
            ) : (
              <div className="flex flex-col gap-2.5">
                {dayGroup.events.map((evt) => (
                  <CalendarMobileEventCard
                    key={evt.id}
                    event={evt}
                    category={categoryMap.get(evt.calendarId)}
                    onClick={(e) => onSelectEvent(evt, e)}
                  />
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </main>
  );
};
