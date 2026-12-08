import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** The helper shadcn/ui adds to every project. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
