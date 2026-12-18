const FULL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

const MEDIUM_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatDate(
  value: Date | string,
  style: "YYYY" | "full" | "long" | "medium" = "medium",
): string {
  const date = toDate(value);
  if (style === "YYYY") {
    return String(date.getUTCFullYear());
  }
  if (style === "full" || style === "long") {
    return FULL_FORMATTER.format(date);
  }
  return MEDIUM_FORMATTER.format(date);
}
