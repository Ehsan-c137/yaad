import { act, fireEvent, render, screen } from "@testing-library/react";
import { INITIAL_CATEGORIES } from "@yaad/core/store/use-calendar-store";
import { describe, expect, it, vi } from "vitest";

import { CalendarMobileView } from "../calendar-mobile-view";

describe("CalendarMobileView", () => {
  const sampleEvents = [
    {
      id: "evt-1",
      title: "Plan Next Week",
      calendarId: "work",
      date: "2026-10-17",
      startTime: "09:00",
      endTime: "10:00",
    },
    {
      id: "evt-2",
      title: "Weekly Planning",
      calendarId: "work",
      date: "2026-10-17",
      startTime: "11:00",
      endTime: "12:00",
    },
  ];

  const defaultProps = {
    currentDate: new Date(2026, 9, 17),
    onSelectDate: vi.fn(),
    events: sampleEvents,
    categories: INITIAL_CATEGORIES,
    onSelectEvent: vi.fn(),
    onOpenNewEvent: vi.fn(),
    onOpenSearch: vi.fn(),
    onOpenProviders: vi.fn(),
    connectedProvidersCount: 1,
  };

  it("renders mobile app bar, view selector, and option controls", () => {
    render(<CalendarMobileView {...defaultProps} />);

    expect(screen.getAllByText("Inbox").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Search events")).toBeDefined();
    expect(screen.getByLabelText("Toggle calendar view")).toBeDefined();
    expect(screen.getByLabelText("More options")).toBeDefined();
  });

  it("renders 7-day tear-off week strip with selected day card", () => {
    render(<CalendarMobileView {...defaultProps} />);

    // 3-letter uppercase weekday abbreviations
    expect(screen.getAllByText("MON").length).toBeGreaterThan(0);
    expect(screen.getAllByText("TUE").length).toBeGreaterThan(0);
    expect(screen.getAllByText("WED").length).toBeGreaterThan(0);
    expect(screen.getAllByText("SAT").length).toBeGreaterThan(0);
    expect(screen.getAllByText("SUN").length).toBeGreaterThan(0);

    // Selected day 17 is marked pressed
    const selectedDayButton = screen
      .getAllByRole("button")
      .find((btn) => btn.getAttribute("aria-pressed") === "true");

    expect(selectedDayButton).toBeDefined();
    expect(selectedDayButton?.textContent).toContain("17");
  });

  it("renders dark spotlight band with next upcoming event pills", () => {
    const onSelectEvent = vi.fn();
    render(
      <CalendarMobileView
        {...defaultProps}
        onSelectEvent={(evt, e) => void onSelectEvent(evt, e)}
      />,
    );

    expect(screen.getByText("Next upcoming event")).toBeDefined();
    expect(screen.getByText("9-10AM")).toBeDefined();

    fireEvent.click(screen.getByText("9-10AM"));

    expect(onSelectEvent).toHaveBeenCalledWith(
      sampleEvents[0],
      expect.anything(),
    );
  });

  it("renders spotlight empty state when there are no upcoming events", () => {
    const onOpenNewEvent = vi.fn();
    render(
      <CalendarMobileView
        {...defaultProps}
        events={[]}
        onOpenNewEvent={(dateStr) => void onOpenNewEvent(dateStr)}
      />,
    );

    expect(screen.getByText("No upcoming events")).toBeDefined();

    fireEvent.click(screen.getByText("Schedule event"));

    expect(onOpenNewEvent).toHaveBeenCalledWith("2026-10-17");
  });

  it("keeps spotlight static outside the scrollable agenda list and fades lists on date change", () => {
    vi.useFakeTimers();

    try {
      const eventsAcrossDays = [
        ...sampleEvents,
        {
          id: "evt-3",
          title: "Sunday Reset",
          calendarId: "personal",
          date: "2026-10-18",
          startTime: "14:00",
          endTime: "15:00",
        },
      ];

      const { rerender } = render(
        <CalendarMobileView {...defaultProps} events={eventsAcrossDays} />,
      );

      const spotlight = screen.getByLabelText("Next upcoming event");
      const agendaList = screen.getByLabelText("Agenda list");

      expect(agendaList.contains(spotlight)).toBe(false);
      expect(agendaList.getAttribute("data-transitioning")).toBe("false");

      rerender(
        <CalendarMobileView
          {...defaultProps}
          currentDate={new Date(2026, 9, 18)}
          events={eventsAcrossDays}
        />,
      );

      expect(agendaList.getAttribute("data-transitioning")).toBe("true");
      expect(agendaList.getAttribute("data-slide-direction")).toBe("1");

      act(() => {
        vi.advanceTimersByTime(150);
      });

      expect(agendaList.getAttribute("data-transitioning")).toBe("false");
      expect(screen.getAllByText("Sunday Reset").length).toBeGreaterThan(0);

      rerender(
        <CalendarMobileView
          {...defaultProps}
          currentDate={new Date(2026, 9, 17)}
          events={eventsAcrossDays}
        />,
      );

      expect(agendaList.getAttribute("data-transitioning")).toBe("true");
      expect(agendaList.getAttribute("data-slide-direction")).toBe("-1");

      act(() => {
        vi.advanceTimersByTime(150);
      });

      expect(agendaList.getAttribute("data-transitioning")).toBe("false");
      expect(screen.getAllByText("Plan Next Week").length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("partially collapses spotlight into compact bar on agenda scroll and expands back at top", () => {
    render(<CalendarMobileView {...defaultProps} />);

    const spotlight = screen.getByLabelText("Next upcoming event");
    const agendaList = screen.getByLabelText("Agenda list");

    expect(spotlight.getAttribute("data-compact")).toBe("false");

    fireEvent.scroll(agendaList, { target: { scrollTop: 48 } });

    expect(spotlight.getAttribute("data-compact")).toBe("true");
    expect(screen.getByText("Up next")).toBeDefined();
    expect(screen.getByText("9-10AM")).toBeDefined();

    fireEvent.scroll(agendaList, { target: { scrollTop: 0 } });

    expect(spotlight.getAttribute("data-compact")).toBe("false");
  });

  it("animates expanding and collapsing the month view when toggled", () => {
    render(<CalendarMobileView {...defaultProps} />);

    const toggleButton = screen.getByLabelText("Toggle calendar view");
    const monthDrawer = screen.getByLabelText("Expanded month calendar");

    expect(toggleButton.getAttribute("aria-expanded")).toBe("false");
    expect(monthDrawer.getAttribute("data-expanded")).toBe("false");
    expect(monthDrawer.getAttribute("aria-hidden")).toBe("true");
    expect(monthDrawer.className).toContain("grid-rows-[0fr]");
    expect(monthDrawer.className).toContain(
      "transition-[grid-template-rows,opacity,transform]",
    );

    fireEvent.click(toggleButton);

    expect(toggleButton.getAttribute("aria-expanded")).toBe("true");
    expect(monthDrawer.getAttribute("data-expanded")).toBe("true");
    expect(monthDrawer.getAttribute("aria-hidden")).toBe("false");
    expect(monthDrawer.className).toContain("grid-rows-[1fr]");

    fireEvent.click(toggleButton);

    expect(toggleButton.getAttribute("aria-expanded")).toBe("false");
    expect(monthDrawer.getAttribute("data-expanded")).toBe("false");
    expect(monthDrawer.getAttribute("aria-hidden")).toBe("true");
    expect(monthDrawer.className).toContain("grid-rows-[0fr]");
  });

  it("renders agenda feed with event cards and category rings", () => {
    render(<CalendarMobileView {...defaultProps} />);

    // Check key events in initial dataset
    expect(screen.getAllByText("Plan Next Week").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Weekly Planning").length).toBeGreaterThan(0);
  });

  it("renders Floating Action Button and triggers onOpenNewEvent on tap", () => {
    const onOpenNewEvent = vi.fn();
    render(
      <CalendarMobileView
        {...defaultProps}
        onOpenNewEvent={() => void onOpenNewEvent()}
      />,
    );

    const fab = screen.getByLabelText("Add new event");

    expect(fab).toBeDefined();

    fireEvent.click(fab);

    expect(onOpenNewEvent).toHaveBeenCalledWith();
  });

  it("renders floating bottom dock with Inbox, Today, Upcoming, and Browse tabs", () => {
    const onOpenProviders = vi.fn();
    render(
      <CalendarMobileView
        {...defaultProps}
        onOpenProviders={() => void onOpenProviders()}
      />,
    );

    expect(screen.getByLabelText("Mobile Calendar Navigation")).toBeDefined();
    const dock = screen.getByLabelText("Mobile Calendar Navigation");
    expect(dock.style.background).toBe("");
    expect(dock.style.boxShadow).toBe("");
    expect(dock.className).toContain("dark:bg-[#18181b]/85");
    expect(dock.className).toContain("dark:border-white/12");
    expect(dock.className).toContain(
      "dark:shadow-[0_-4px_20px_rgba(0,0,0,0.3)]",
    );
    expect(screen.getAllByText("Inbox").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Today").length).toBeGreaterThan(0);
    expect(screen.getByText("Upcoming")).toBeDefined();
    expect(screen.getByText("Browse")).toBeDefined();

    // Clicking Browse triggers provider modal
    const browseTab = screen.getByText("Browse");
    fireEvent.click(browseTab);

    expect(onOpenProviders).toHaveBeenCalledWith();
  });
});
