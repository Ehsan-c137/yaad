import { Button } from "@ui/button";
import {
  formatDateToISO,
  getTodayDateString,
  useCalendarStore,
} from "@yaad/core/store/use-calendar-store";
import { Plus } from "lucide-react";
import React, { useCallback, useMemo, useRef, useState } from "react";

import type { CalendarMobileViewProps } from "./mobile/types";
import type { CalendarEvent, CalendarMobileTab } from "./types";

import { CalendarMobileAgenda } from "./mobile/calendar-mobile-agenda";
import { CalendarMobileDock } from "./mobile/calendar-mobile-dock";
import { CalendarMobileHeader } from "./mobile/calendar-mobile-header";
import { CalendarMobileSpotlight } from "./mobile/calendar-mobile-spotlight";
import { CalendarMobileStrip } from "./mobile/calendar-mobile-strip";
import { useDateTransition } from "./mobile/use-date-transition";
import { useMobileAgenda } from "./mobile/use-mobile-agenda";

export type { CalendarMobileViewProps };

export const CalendarMobileView: React.FC<CalendarMobileViewProps> = ({
  currentDate,
  onSelectDate,
  events,
  categories,
  onSelectEvent,
  onOpenNewEvent,
  onOpenSearch,
  onOpenProviders,
  connectedProvidersCount,
  showDock = true,
}) => {
  const setCurrentDateStr = useCalendarStore((s) => s.setCurrentDate);
  const goToToday = useCalendarStore((s) => s.goToToday);
  const toggleCategory = useCalendarStore((s) => s.toggleCategory);
  const storeMobileTab = useCalendarStore((s) => s.mobileTab);
  const setStoreMobileTab = useCalendarStore((s) => s.setMobileTab);
  const selectedDateStr = useMemo(
    () => formatDateToISO(currentDate),
    [currentDate],
  );

  const [localActiveTab, setLocalActiveTab] =
    useState<CalendarMobileTab>("inbox");
  const activeTab = storeMobileTab || localActiveTab;

  const setActiveTab = (tab: CalendarMobileTab) => {
    setLocalActiveTab(tab);
    setStoreMobileTab(tab);
  };

  const [isMonthExpanded, setIsMonthExpanded] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );
  const todayStr = useMemo(() => getTodayDateString(), []);

  // Filter visible events and build eventDatesSet in a single pass
  const { visibleEvents, eventDatesSet } = useMemo(() => {
    const filtered: CalendarEvent[] = [];
    const dateSet = new Set<string>();

    for (const evt of events) {
      const cat = categoryMap.get(evt.calendarId);
      if (cat && !cat.checked) continue;
      filtered.push(evt);
      dateSet.add(evt.date);
    }

    return { visibleEvents: filtered, eventDatesSet: dateSet };
  }, [events, categoryMap]);

  // Week navigation
  const handlePrevWeek = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() - 7);
    onSelectDate(d);
    setCurrentDateStr(formatDateToISO(d));
  };

  const handleNextWeek = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + 7);
    onSelectDate(d);
    setCurrentDateStr(formatDateToISO(d));
  };

  const handleSelectDay = (date: Date, dateStr: string) => {
    onSelectDate(date);
    setCurrentDateStr(dateStr);
  };

  const handleGoToToday = () => {
    goToToday();
    onSelectDate(new Date());
  };

  const handleTabClick = (tab: CalendarMobileTab) => {
    setActiveTab(tab);

    if (tab === "today") {
      handleGoToToday();
    } else if (tab === "browse") {
      onOpenProviders();
    }
  };

  const [isSpotlightCompact, setIsSpotlightCompact] = useState(false);
  const agendaScrollRef = useRef<HTMLElement | null>(null);

  const handleAgendaScroll = useCallback((scrollTop: number) => {
    setIsSpotlightCompact((prev) => {
      if (!prev && scrollTop > 28) return true;
      if (prev && scrollTop < 10) return false;
      return prev;
    });
  }, []);

  const handleDateCommitted = useCallback(() => {
    if (agendaScrollRef.current) {
      agendaScrollRef.current.scrollTop = 0;
    }

    setIsSpotlightCompact(false);
  }, []);

  const {
    displayedDate,
    displayedDateStr,
    phase: transitionPhase,
    direction: slideDirection,
  } = useDateTransition({
    currentDate,
    onDateCommitted: handleDateCommitted,
  });

  // Agenda day groups calculated via pure domain hook
  const agendaDays = useMobileAgenda({
    currentDate: displayedDate,
    activeTab,
    visibleEvents,
    todayStr,
  });

  return (
    <div className="relative flex h-full w-full flex-col bg-[#141416] text-foreground select-none overflow-hidden dark:bg-[#09090b]">
      {/* 1. Curved Elevated Top Surface: App Bar + Tear-off Week Strip */}
      <div className="relative z-20 shrink-0 rounded-b-[28px] bg-background shadow-[0_12px_32px_-8px_rgba(0,0,0,0.34)] dark:bg-[#1c1c1e]">
        <CalendarMobileHeader
          activeTab={activeTab}
          isMonthExpanded={isMonthExpanded}
          onToggleMonthExpand={() => setIsMonthExpanded((prev) => !prev)}
          categories={categories}
          onToggleCategory={toggleCategory}
          onOpenSearch={onOpenSearch}
          onOpenProviders={onOpenProviders}
          onGoToToday={handleGoToToday}
        />

        <CalendarMobileStrip
          currentDate={currentDate}
          currentDateStr={selectedDateStr}
          todayStr={todayStr}
          isExpanded={isMonthExpanded}
          onToggleExpand={() => setIsMonthExpanded((prev) => !prev)}
          onSelectDate={handleSelectDay}
          onPrevWeek={handlePrevWeek}
          onNextWeek={handleNextWeek}
          onGoToToday={handleGoToToday}
          eventDatesSet={eventDatesSet}
        />
      </div>

      {/* 2. Static Dark Spotlight Band (collapses partially on scroll) */}
      <CalendarMobileSpotlight
        agendaDays={agendaDays}
        categoryMap={categoryMap}
        currentDateStr={displayedDateStr}
        todayStr={todayStr}
        transitionPhase={transitionPhase}
        slideDirection={slideDirection}
        isCompact={isSpotlightCompact}
        onSelectEvent={onSelectEvent}
        onOpenNewEvent={onOpenNewEvent}
      />

      {/* 3. Independently Scrollable Rising Agenda Sheet */}
      <CalendarMobileAgenda
        agendaDays={agendaDays}
        categoryMap={categoryMap}
        transitionPhase={transitionPhase}
        slideDirection={slideDirection}
        scrollRef={agendaScrollRef}
        onScrollChange={handleAgendaScroll}
        onSelectEvent={onSelectEvent}
        onOpenNewEvent={onOpenNewEvent}
      />

      {/* 3. Floating Action Button (FAB) above dock */}
      {showDock && (
        <Button
          type="button"
          onClick={() => onOpenNewEvent()}
          aria-label="Add new event"
          title="Add new event"
          className="fixed right-5 z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl shadow-primary/25 transition-all duration-300 ease-(--spring) hover:scale-105 active:scale-95"
          style={{
            bottom:
              "calc(max(1rem, calc(0.75rem + env(safe-area-inset-bottom, 0px))) + 68px + 12px)",
          }}
        >
          <Plus className="size-6" strokeWidth={2.2} />
        </Button>
      )}

      {/* 4. Optional Standalone Navigation Dock */}
      {showDock && (
        <CalendarMobileDock
          activeTab={activeTab}
          onTabClick={handleTabClick}
          connectedProvidersCount={connectedProvidersCount}
        />
      )}
    </div>
  );
};
