"use client";

import { Separator } from "@ui/separator";

const SEPARATOR_NODE = (
  <div className="flex size-full h-8 items-center">
    <Separator />
  </div>
);

export function SeparatorBlock() {
  return SEPARATOR_NODE;
}

/** @deprecated Use SeparatorBlock instead */
export const SeperatorBlock = SeparatorBlock;
