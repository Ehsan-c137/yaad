"use client";

import type {
  DocumentBlock,
  TableBlockProperties,
} from "@yaad/core/types/document";

import { Button } from "@ui/button";
import { Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useEditorPageIdContext } from "@/context/use-editor-context";
import { useDocumentStore } from "@/hooks/editor/use-document-store-ui";

const DEFAULT_TABLE_ROWS: string[][] = [
  ["Header 1", "Header 2"],
  ["Cell 1", "Cell 2"],
];

interface TableBlockProps {
  block: DocumentBlock<TableBlockProperties>;
}

export function TableBlock({ block }: TableBlockProps) {
  const { t } = useTranslation("editor");
  const updateBlockProperties = useDocumentStore(
    (state) => state.updateBlockProperties,
  );
  const pageId = useEditorPageIdContext();

  const rows: string[][] = block.properties?.cells ?? DEFAULT_TABLE_ROWS;

  const colCount = rows[0]?.length || 0;
  const rowCount = rows.length;

  const handleCellChange = (
    rowIndex: number,
    colIndex: number,
    val: string,
  ) => {
    const updatedRows = rows.map((r: string[]) => [...r]);
    updatedRows[rowIndex][colIndex] = val;
    void updateBlockProperties(block.id, pageId, { cells: updatedRows });
  };

  const handleAddRow = () => {
    const count = colCount || 2;
    const newRow = new Array(count).fill("");
    void updateBlockProperties(block.id, pageId, { cells: [...rows, newRow] });
  };

  const handleDeleteRow = (rowIndex: number) => {
    if (rowCount <= 1) return;

    const updatedRows = rows.filter((_, index: number) => index !== rowIndex);
    void updateBlockProperties(block.id, pageId, { cells: updatedRows });
  };

  const handleAddColumn = () => {
    const updatedRows = rows.map((r: string[]) => [...r, ""]);
    void updateBlockProperties(block.id, pageId, { cells: updatedRows });
  };

  const handleDeleteColumn = (colIndex: number) => {
    if (colCount <= 1) return;

    const updatedRows = rows.map((r: string[]) =>
      r.filter((_, index: number) => index !== colIndex),
    );
    void updateBlockProperties(block.id, pageId, { cells: updatedRows });
  };

  return (
    <div className="group/table relative my-3 w-full overflow-x-auto select-none">
      <table className="w-full border-collapse border border-border text-sm">
        <thead>
          <tr className="bg-muted/30">
            {Array.from({ length: colCount }).map((_, colIndex) => (
              <th
                // eslint-disable-next-line @eslint-react/no-array-index-key
                key={`th_${block.id}_${colIndex}`}
                className="border border-border p-1 text-center"
              >
                <div className="flex items-center justify-between px-1 text-[10px] text-muted-foreground">
                  <span>{t("tableColHeader", { num: colIndex + 1 })}</span>
                  {colCount > 1 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteColumn(colIndex)}
                      title={t("tableDeleteColumn")}
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  )}
                </div>
              </th>
            ))}
            <th className="w-8 border-none bg-transparent" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row: string[], rowIndex: number) => (
            <tr
              // eslint-disable-next-line @eslint-react/no-array-index-key
              key={`row_${block.id}_${rowIndex}`}
              className="group/row border-b border-border"
            >
              {row.map((cellText: string, colIndex: number) => (
                <td
                  // eslint-disable-next-line @eslint-react/no-array-index-key
                  key={`cell_${block.id}_${rowIndex}_${colIndex}`}
                  className="min-w-[120px] border-e border-border bg-background p-2 focus-within:ring-1 focus-within:ring-ring"
                >
                  <input
                    type="text"
                    value={cellText}
                    onChange={(e) =>
                      handleCellChange(rowIndex, colIndex, e.target.value)
                    }
                    className="w-full bg-transparent text-foreground outline-none"
                  />
                </td>
              ))}

              <td className="w-8 border-none ps-1">
                {rowCount > 1 && (
                  <Button
                    variant="ghost"
                    onClick={() => handleDeleteRow(rowIndex)}
                    title={t("tableDeleteRow")}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddRow}
          className="flex h-7 items-center gap-1 text-xs"
        >
          <Plus className="size-3" />
          {t("tableAddRow")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddColumn}
          className="flex h-7 items-center gap-1 text-xs"
        >
          <Plus className="size-3" />
          {t("tableAddColumn")}
        </Button>
      </div>
    </div>
  );
}
