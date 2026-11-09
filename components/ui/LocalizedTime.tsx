"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;

/** Keep server/hydration text identical before applying the browser's locale. */
export function LocalizedTime({ value, dateOnly = false, options }: {
  value: string;
  dateOnly?: boolean;
  options?: Intl.DateTimeFormatOptions;
}) {
  const localized = useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
  const date = new Date(value);
  const text = !localized || !Number.isFinite(date.getTime()) ? value :
    dateOnly ? date.toLocaleDateString(undefined, options) : date.toLocaleString(undefined, options);
  return <time dateTime={value}>{text}</time>;
}
