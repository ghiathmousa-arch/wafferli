import { cn } from "cn";

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-5 animate-spin rounded-full border-3 border-current/35 border-t-current motion-reduce:animate-none",
        className,
      )}
    />
  );
}
