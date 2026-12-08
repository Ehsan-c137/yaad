import { useCallback, useEffect, useRef } from "react";

export function useKanbanDragAndDrop(
  onDropCardToColumn: (cardId: string, targetColumnId: string) => void,
) {
  const draggedCardIdRef = useRef<string | null>(null);
  const onDropRef = useRef(onDropCardToColumn);

  useEffect(() => {
    onDropRef.current = onDropCardToColumn;
  }, [onDropCardToColumn]);

  const handleDragStart = useCallback((e: React.DragEvent, cardId: string) => {
    draggedCardIdRef.current = cardId;
    e.dataTransfer.setData("text/plain", cardId);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, targetColumnId: string) => {
      e.preventDefault();
      const cardId =
        draggedCardIdRef.current ?? e.dataTransfer.getData("text/plain");

      if (cardId) {
        onDropRef.current(cardId, targetColumnId);
      }

      draggedCardIdRef.current = null;
    },
    [],
  );

  return {
    handleDragStart,
    handleDragOver,
    handleDrop,
  };
}
