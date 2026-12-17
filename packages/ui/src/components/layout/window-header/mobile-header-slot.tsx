/* eslint-disable react-refresh/only-export-components */
import { createContext, use, useMemo, useState } from "react";

interface MobileHeaderSlotContextValue {
  slotElement: HTMLDivElement | null;
  setSlotElement: (el: HTMLDivElement | null) => void;
}

const noopSetSlotElement = (): void => undefined;

const MobileHeaderSlotContext = createContext<MobileHeaderSlotContextValue>({
  slotElement: null,
  setSlotElement: noopSetSlotElement,
});
MobileHeaderSlotContext.displayName = "MobileHeaderSlotContext";

/**
 * Provides a DOM portal target inside the mobile WindowHeader so the active
 * page can render compact top-bar actions without cluttering the document canvas.
 */
export function MobileHeaderSlotProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [slotElement, setSlotElement] = useState<HTMLDivElement | null>(null);

  const value = useMemo(() => ({ slotElement, setSlotElement }), [slotElement]);

  return (
    <MobileHeaderSlotContext value={value}>{children}</MobileHeaderSlotContext>
  );
}

export function useMobileHeaderSlot(): MobileHeaderSlotContextValue {
  return use(MobileHeaderSlotContext);
}
