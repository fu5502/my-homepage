// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("components/services/item", () => ({
  default: function ServiceItemMock({ service, groupName, useEqualHeights, cardStyle }) {
    return (
      <li data-testid="service-item">
        {groupName}:{service.name}:{String(useEqualHeights)}:{cardStyle || "default"}
      </li>
    );
  },
}));

import List from "./list";

describe("components/services/list", () => {
  it("renders items and passes the computed useEqualHeights value", () => {
    render(
      <List
        groupName="G"
        services={[{ name: "A" }, { name: "B" }]}
        layout={{ useEqualHeights: true }}
        useEqualHeights={false}
        header
      />,
    );

    const items = screen.getAllByTestId("service-item");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("G:A:true:default");
    expect(items[1]).toHaveTextContent("G:B:true:default");
  });

  it("applies icon-top grid classes for link-only groups and keeps standard list when widgets exist", () => {
    const { container, rerender } = render(
      <List
        groupName="AI"
        services={[{ name: "Gemini" }, { name: "ChatGPT" }]}
        layout={{ style: "row", columns: 12, cardStyle: "icon-top" }}
        useEqualHeights={false}
        header
      />,
    );

    const ul = container.querySelector("ul");
    expect(ul?.className).toContain("services-list-icon-top");
    expect(ul?.className).toContain("lg:grid-cols-12");
    expect(screen.getAllByTestId("service-item")[0]).toHaveTextContent("AI:Gemini:false:icon-top");

    rerender(
      <List
        groupName="Monitor"
        services={[{ name: "NAS", widgets: [{ index: 0 }] }]}
        layout={{ style: "row", columns: 5, cardStyle: "icon-top" }}
        useEqualHeights={false}
        header
      />,
    );

    expect(container.querySelector("ul")?.className).not.toContain("services-list-icon-top");
    expect(container.querySelector("ul")?.className).toContain("lg:grid-cols-5");
  });

  it("supports arbitrary columns above 14 via CSS variable --service-cols", () => {
    const { container } = render(
      <List
        groupName="AI"
        services={[{ name: "Gemini" }, { name: "ChatGPT" }]}
        layout={{ style: "row", columns: 18, cardStyle: "icon-top" }}
        useEqualHeights={false}
        header
      />,
    );

    const ul = container.querySelector("ul");
    expect(ul?.className).toContain("services-list-icon-top");
    expect(ul?.className).toContain("services-list-custom-cols");
    expect(ul?.style.getPropertyValue("--service-cols")).toBe("18");
  });

  it("uses adaptive width grid for classic plain-link rows and keeps fixed columns for widget groups", () => {
    const { container, rerender } = render(
      <List
        groupName="PT"
        services={[{ name: "馒头" }, { name: "比特校园" }]}
        layout={{ style: "row", columns: 19, cardStyle: "default" }}
        useEqualHeights={false}
        header
      />,
    );

    const classicUl = container.querySelector("ul");
    expect(classicUl?.className).toContain("services-list-classic-adaptive");
    expect(classicUl?.className).not.toContain("services-list-custom-cols");
    expect(classicUl?.style.getPropertyValue("--service-cols")).toBe("19");

    rerender(
      <List
        groupName="Monitor"
        services={[{ name: "NAS", widgets: [{ index: 0 }] }]}
        layout={{ style: "row", columns: 5, cardStyle: "default" }}
        useEqualHeights={false}
        header
      />,
    );

    const widgetUl = container.querySelector("ul");
    expect(widgetUl?.className).not.toContain("services-list-classic-adaptive");
    expect(widgetUl?.className).toContain("lg:grid-cols-5");
  });
});
