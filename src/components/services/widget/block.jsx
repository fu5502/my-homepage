import classNames from "classnames";
import { useTranslation } from "next-i18next/pages";
import { useContext, useMemo } from "react";

import { BlockHighlightContext } from "./highlight-context";

import { evaluateHighlight, getHighlightClass } from "utils/highlights";

export default function Block({ value, highlightValue, label, field, title, compact = false }) {
  const { t } = useTranslation();
  const highlightConfig = useContext(BlockHighlightContext);

  const highlight = useMemo(() => {
    if (!highlightConfig) return null;
    const labels = Array.isArray(label) ? label : [label];
    const candidates = [];
    if (typeof field === "string") candidates.push(field);
    for (const candidateLabel of labels) {
      if (typeof candidateLabel === "string") candidates.push(candidateLabel);
    }

    for (const candidate of candidates) {
      const result = evaluateHighlight(candidate, highlightValue ?? value, highlightConfig);
      if (result) return result;
    }

    return null;
  }, [field, label, value, highlightValue, highlightConfig]);

  const highlightClass = useMemo(() => {
    if (!highlight?.level) return undefined;
    return getHighlightClass(highlight.level, highlightConfig);
  }, [highlight, highlightConfig]);

  const applyToValueOnly = highlight?.valueOnly === true;

  return (
    <div
      className={classNames(
        "dark:bg-theme-900/20 rounded-none dark:rounded-sm m-0 dark:m-1 flex flex-col items-center justify-center text-center px-1 py-1 dark:p-1",
        compact ? "flex-[1.6]" : "flex-1",
        value === undefined ? "animate-pulse" : "",
        highlightClass,
        "service-block",
      )}
      data-highlight-level={highlight?.level}
      data-highlight-source={highlight?.source}
      title={title}
    >
      <div
        className={classNames(
          "font-semibold text-slate-900 dark:text-inherit dark:font-thin tabular-nums",
          compact ? "text-[10px] leading-5 whitespace-nowrap" : "text-sm",
        )}
      >
        {value === undefined || value === null ? "-" : value}
      </div>
      <div
        className={classNames(
          "font-medium dark:font-bold text-[10.5px] leading-tight dark:text-xs dark:leading-normal text-slate-700/85 dark:text-inherit uppercase mt-0.5 dark:mt-0",
          applyToValueOnly && "text-theme-700 dark:text-theme-200",
        )}
      >
        {t(label)}
      </div>
    </div>
  );
}
