"use client";

import { Plus } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";

import type { KanbanBlockProps, KanbanCard, KanbanColumn } from "./types";

import { KanbanColumnItem } from "./kanban-column";
import { KanbanActionsProvider } from "./kanban-provider";
import { useKanbanData } from "./use-kanban-data";
import { useKanbanDragAndDrop } from "./use-kanban-dnd";

export type { KanbanBlockProps, KanbanCard, KanbanColumn };

const EMPTY_COLUMN_CARDS: KanbanCard[] = [];

export function KanbanBlock({ block }: KanbanBlockProps) {
  const { t } = useTranslation("editor");
  const {
    columns,
    cards,
    addColumn,
    deleteColumn,
    updateColumnTitle,
    addCard,
    deleteCard,
    updateCardTitle,
    moveCard,
    reorderCardColumn,
  } = useKanbanData(block);

  const { handleDragStart, handleDragOver, handleDrop } =
    useKanbanDragAndDrop(reorderCardColumn);

  const cardsByColumn = useMemo(() => {
    const map = new Map<string, KanbanCard[]>();

    for (const card of cards) {
      const list = map.get(card.columnId);

      if (list) {
        list.push(card);
      } else {
        map.set(card.columnId, [card]);
      }
    }

    return map;
  }, [cards]);

  const actionsValue = useMemo(
    () => ({
      addColumn,
      deleteColumn,
      updateColumnTitle,
      addCard,
      deleteCard,
      updateCardTitle,
      moveCard,
      handleDragStart,
      handleDragOver,
      handleDrop,
    }),
    [
      addColumn,
      deleteColumn,
      updateColumnTitle,
      addCard,
      deleteCard,
      updateCardTitle,
      moveCard,
      handleDragStart,
      handleDragOver,
      handleDrop,
    ],
  );

  return (
    <KanbanActionsProvider value={actionsValue}>
      <div className="max-w-[100%] mx-auto min-h-68">
        <div className="group/kanban overflow-x-auto my-4 select-none rounded-4xl border border-border bg-card/40 p-2 shadow-sm gap-2 space-y-2 mx-auto ">
          <Button
            variant="outline"
            size="sm"
            onClick={addColumn}
            className="rounded-2xl"
          >
            <Plus className="size-3.5" />
            {t("kanbanAddColumn")}
          </Button>
          <div className="flex items-start gap-4 pb-2">
            {columns.map((col, colIdx) => (
              <KanbanColumnItem
                key={col.id}
                column={col}
                cards={cardsByColumn.get(col.id) ?? EMPTY_COLUMN_CARDS}
                isFirstCol={colIdx === 0}
                isLastCol={colIdx === columns.length - 1}
                totalColumns={columns.length}
              />
            ))}
          </div>
        </div>
      </div>
    </KanbanActionsProvider>
  );
}
