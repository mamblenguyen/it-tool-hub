import { cn } from "@/core/utils";
import { UNASSIGNED_LABEL, avatarGradient, initials } from "../model";

export function Avatar({ id, name, size = "sm" }: { id?: string | null; name?: string | null; size?: "sm" | "md" | "lg" }) {
  const label = name || UNASSIGNED_LABEL;
  return (
    <span
      title={label}
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full bg-gradient-to-br font-semibold text-white",
        avatarGradient(id),
        size === "sm" && "size-7 text-[10px]",
        size === "md" && "size-9 text-xs",
        size === "lg" && "size-11 text-sm",
        !name && "opacity-60",
      )}
    >
      {name ? initials(name) : "?"}
    </span>
  );
}
