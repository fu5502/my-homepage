import { describe, expect, it } from "vitest";

import { columnMap, hasServiceWidgetContent, iconTopColumnMap } from "./columns";

describe("utils/layout/columns", () => {
  it("maps column counts to responsive grid classes", () => {
    expect(columnMap).toHaveLength(15);
    expect(columnMap[1]).toContain("grid-cols-1");
    expect(columnMap[2]).toContain("md:grid-cols-2");
    expect(columnMap[8]).toContain("lg:grid-cols-8");
    expect(columnMap[9]).toContain("lg:grid-cols-9");
    expect(columnMap[10]).toContain("lg:grid-cols-10");
    expect(columnMap[14]).toContain("lg:grid-cols-14");
    expect(iconTopColumnMap).toHaveLength(15);
    expect(iconTopColumnMap[14]).toContain("lg:grid-cols-14");
  });

  it("detects whether a service renders monitoring widget content", () => {
    expect(hasServiceWidgetContent(null)).toBe(false);
    expect(hasServiceWidgetContent({ name: "Plain" })).toBe(false);
    expect(hasServiceWidgetContent({ name: "WithWidget", widgets: [{ index: 0 }] })).toBe(true);
    expect(hasServiceWidgetContent({ name: "Docker", container: "web", server: "local" })).toBe(true);
    expect(hasServiceWidgetContent({ name: "K8s", app: "demo" })).toBe(true);
    expect(hasServiceWidgetContent({ name: "PVE", proxmoxNode: "pve", proxmoxVMID: "100" })).toBe(true);
  });
});
