import { FileText, FileSpreadsheet, FileType2, ImageIcon, LucideIcon } from "lucide-react";
import { DocType } from "./ingestion-data";

export const docTypeIcon: Record<DocType, LucideIcon> = {
  PDF: FileText,
  Excel: FileSpreadsheet,
  Word: FileType2,
  Image: ImageIcon,
};

export const docTypeColor: Record<DocType, string> = {
  PDF: "text-signal-red bg-signal-red-soft",
  Excel: "text-signal-green bg-signal-green-soft",
  Word: "text-accent bg-accent-soft",
  Image: "text-signal-amber bg-signal-amber-soft",
};

export const docTypeDotColor: Record<DocType, string> = {
  PDF: "bg-signal-red",
  Excel: "bg-signal-green",
  Word: "bg-accent",
  Image: "bg-signal-amber",
};
