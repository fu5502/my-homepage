import classNames from "classnames";
import Item from "components/services/item";
import { useContext } from "react";
import { SettingsContext } from "utils/contexts/settings";

import { columnMap, hasServiceWidgetContent, iconTopColumnMap } from "../../utils/layout/columns";

export default function List({ groupName, services, layout, useEqualHeights, header, cardStyle }) {
  const settingsCtx = useContext(SettingsContext);
  const effectiveCardStyle = cardStyle || layout?.cardStyle || settingsCtx?.settings?.serviceCardStyle || "default";
  const isPlainLinkGroup =
    Array.isArray(services) && services.length > 0 && services.every((s) => !hasServiceWidgetContent(s));
  const isIconTopGroup = effectiveCardStyle === "icon-top" && isPlainLinkGroup;
  const isClassicAdaptiveRow = !isIconTopGroup && isPlainLinkGroup && layout?.style === "row";
  const parsedCols = Number.parseInt(layout?.columns, 10);
  const validCols = Number.isFinite(parsedCols) && parsedCols > 0 ? parsedCols : undefined;
  const hasCustomCols = validCols !== undefined && validCols > 14;

  let gridClass = "flex flex-col";
  let gridStyle;
  if (isIconTopGroup) {
    gridClass = hasCustomCols
      ? "grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 services-list-custom-cols gap-x-1.5 gap-y-5"
      : `grid ${iconTopColumnMap[layout?.columns] || iconTopColumnMap[0]} gap-x-1.5 gap-y-5`;
    if (hasCustomCols) {
      gridStyle = { "--service-cols": validCols };
    }
  } else if (isClassicAdaptiveRow) {
    gridClass = "grid services-list-classic-adaptive gap-x-2";
    if (validCols) {
      gridStyle = { "--service-cols": validCols };
    }
  } else if (layout?.style === "row") {
    gridClass = hasCustomCols
      ? "grid grid-cols-1 md:grid-cols-2 services-list-custom-cols gap-x-2"
      : `grid ${columnMap[layout?.columns]} gap-x-2`;
    if (hasCustomCols) {
      gridStyle = { "--service-cols": validCols };
    }
  }

  return (
    <ul
      style={gridStyle}
      className={classNames(
        gridClass,
        header ? (isIconTopGroup ? "mt-4" : "mt-3") : "",
        isIconTopGroup ? "services-list services-list-icon-top" : "services-list",
      )}
    >
      {services.map((service) => (
        <Item
          key={[service.container, service.app, service.name].filter((s) => s).join("-")}
          service={service}
          groupName={groupName}
          useEqualHeights={layout?.useEqualHeights ?? useEqualHeights}
          cardStyle={effectiveCardStyle}
        />
      ))}
    </ul>
  );
}
