import { Input } from "@ui/input";
import { ArrowLeft, ArrowRight, Check, Edit2, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";

import type { KanbanCardProps } from "./types";

import { useKanbanActions } from "./kanban-context";

export function KanbanCardItem({
  card,
  isFirstCol,
  isLastCol,
}: KanbanCardProps) {
  const { t } = useTranslation("editor");
  const { updateCardTitle, deleteCard, moveCard, handleDragStart } =
    useKanbanActions();

  const [isEditing, setIsEditing] = useState(false);
  const [editingTitle, setEditingTitle] = useState(card.title);

  const handleSave = () => {
    if (editingTitle.trim()) {
      updateCardTitle(card.id, editingTitle.trim());
      setIsEditing(false);
    } else {
      handleCancel();
    }
  };

  function handleCancel() {
    setEditingTitle(card.title);
    setIsEditing(false);
  }

  function handleStartEditing() {
    setEditingTitle(card.title);
    setIsEditing(true);
  }

  return (
    <div
      draggable
      onDragStart={(e) => handleDragStart(e, card.id)}
      className="group/card relative flex cursor-grab flex-col rounded-lg border border-border bg-background p-1.5 shadow-xs transition-all hover:border-border/80 hover:shadow-sm active:cursor-grabbing"
    >
      {isEditing ? (
        <div className="flex items-center gap-1">
          <Input
            type="text"
            autoFocus
            value={editingTitle}
            onChange={(e) => setEditingTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSave();
              if (e.key === "Escape") handleCancel();
            }}
            className="w-full rounded-[4px] border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring"
          />
          <Button
            variant="ghost"
            size="icon"
            className="size-6 rounded-[4px] text-emerald-500 hover:text-emerald-400"
            onClick={handleSave}
          >
            <Check className="size-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-6 rounded-[4px] text-muted-foreground"
            onClick={handleCancel}
          >
            <X className="size-3" />
          </Button>
        </div>
      ) : (
        <>
          <div
            role="button"
            tabIndex={0}
            onClick={handleStartEditing}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleStartEditing();
              }
            }}
            className="cursor-pointer text-xs text-foreground leading-relaxed hover:text-primary transition-colors"
          >
            {card.title}
          </div>

          <div className="mt-2 flex items-center justify-between opacity-0 transition-opacity group-hover/card:opacity-100">
            <div className="flex items-center gap-1">
              {!isFirstCol && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-5 rounded-[4px] text-muted-foreground hover:text-foreground"
                  onClick={() => moveCard(card.id, "left")}
                  title={t("kanbanMoveLeft")}
                >
                  <ArrowLeft className="size-3 rtl:rotate-180" />
                </Button>
              )}

              {!isLastCol && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-5 rounded-[4px] text-muted-foreground hover:text-foreground"
                  onClick={() => moveCard(card.id, "right")}
                  title={t("kanbanMoveRight")}
                >
                  <ArrowRight className="size-3 rtl:rotate-180" />
                </Button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="size-5 rounded-[4px] text-muted-foreground hover:text-foreground"
                onClick={handleStartEditing}
                title={t("kanbanEditCard")}
              >
                <Edit2 className="size-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-5 rounded-[4px] text-muted-foreground hover:text-destructive"
                onClick={() => deleteCard(card.id)}
                title={t("kanbanDeleteCard")}
              >
                <Trash2 className="size-3" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
