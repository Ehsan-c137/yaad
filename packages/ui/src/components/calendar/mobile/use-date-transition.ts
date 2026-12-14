import { formatDateToISO } from "@yaad/core/store/use-calendar-store";
import { useEffect, useMemo, useRef, useState } from "react";

export type DateTransitionPhase = "idle" | "out" | "prep";
export type SlideDirection = -1 | 1;

export function getHorizontalTransitionClass(
  phase: DateTransitionPhase,
  direction: SlideDirection,
): string {
  if (phase === "out") {
    const exitOffset = direction === 1 ? "-translate-x-4" : "translate-x-4";
    return `opacity-0 ${exitOffset} transition-all duration-120 ease-out`;
  }

  if (phase === "prep") {
    const enterOffset = direction === 1 ? "translate-x-4" : "-translate-x-4";
    return `opacity-0 ${enterOffset} transition-none`;
  }

  return "opacity-100 translate-x-0 transition-all duration-200 ease-out";
}

interface UseDateTransitionOptions {
  currentDate: Date;
  onDateCommitted?: () => void;
}

export function useDateTransition({
  currentDate,
  onDateCommitted,
}: UseDateTransitionOptions) {
  const propDateStr = useMemo(
    () => formatDateToISO(currentDate),
    [currentDate],
  );
  const [displayedDate, setDisplayedDate] = useState<Date>(currentDate);
  const [phase, setPhase] = useState<DateTransitionPhase>("idle");
  const [direction, setDirection] = useState<SlideDirection>(1);
  const displayedDateStrRef = useRef(propDateStr);
  const onDateCommittedRef = useRef(onDateCommitted);

  useEffect(() => {
    onDateCommittedRef.current = onDateCommitted;
  }, [onDateCommitted]);

  useEffect(() => {
    if (propDateStr === displayedDateStrRef.current) {
      return;
    }

    const nextDirection: SlideDirection =
      propDateStr > displayedDateStrRef.current ? 1 : -1;
    let rafId: number | null = null;

    setDirection(nextDirection);
    setPhase("out");

    const timer = window.setTimeout(() => {
      displayedDateStrRef.current = propDateStr;
      setDisplayedDate(currentDate);
      onDateCommittedRef.current?.();
      setPhase("prep");

      rafId = window.requestAnimationFrame(() => {
        setPhase("idle");
      });
    }, 120);

    return () => {
      window.clearTimeout(timer);

      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [currentDate, propDateStr]);

  const displayedDateStr = useMemo(
    () => formatDateToISO(displayedDate),
    [displayedDate],
  );

  return {
    displayedDate,
    displayedDateStr,
    phase,
    direction,
    isTransitioning: phase !== "idle",
  };
}
