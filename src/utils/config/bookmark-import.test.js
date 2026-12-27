import { describe, expect, it } from "vitest";

import { annotateDuplicates, parseNetscapeBookmarksHtml } from "./bookmark-import";

describe("utils/config/bookmark-import", () => {
  it("parses nested Netscape bookmarks HTML, strips root containers, and filters non-http links", () => {
    const sample = `
<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><H3 PERSONAL_TOOLBAR_FOLDER="true">书签栏</H3>
  <DL><p>
    <DT><A HREF="https://github.com/">GitHub</A>
    <DT><H3>开发工具</H3>
    <DL><p>
      <DT><A HREF="https://nextjs.org/docs">Next.js &amp; Docs</A>
      <DT><A HREF="javascript:alert(1)">Bad Link</A>
      <DT><H3>容器</H3>
      <DL><p>
        <DT><A HREF="https://docs.docker.com/">Docker Docs</A>
        <DT><A HREF="https://github.com">GitHub Duplicate</A>
      </DL><p>
    </DL><p>
  </DL><p>
</DL><p>`;

    const parsed = parseNetscapeBookmarksHtml(sample);
    expect(parsed.items).toHaveLength(4);
    expect(parsed.items[0]).toMatchObject({ group: "导入的书签", name: "GitHub", duplicateInFile: false });
    expect(parsed.items[1]).toMatchObject({ group: "开发工具", name: "Next.js & Docs" });
    expect(parsed.items[2]).toMatchObject({ group: "开发工具 / 容器", name: "Docker Docs" });
    expect(parsed.items[3]).toMatchObject({ group: "开发工具 / 容器", duplicateInFile: true });
    expect(parsed.folders).toEqual([
      { name: "导入的书签", count: 1 },
      { name: "开发工具", count: 1 },
      { name: "开发工具 / 容器", count: 2 },
    ]);
  });

  it("annotates duplicates against existing bookmarks.yaml model", () => {
    const parsed = parseNetscapeBookmarksHtml(
      `<DL><p><DT><A HREF="https://nextjs.org/docs/">Next</A><DT><A HREF="https://vite.dev/">Vite</A></DL>`,
    );
    const annotated = annotateDuplicates(parsed.items, [
      { name: "Docs", bookmarks: [{ name: "Next.js", href: "https://nextjs.org/docs" }] },
    ]);
    expect(annotated[0]).toMatchObject({ duplicate: true, existingGroup: "Docs", existingName: "Next.js" });
    expect(annotated[1]).toMatchObject({ duplicate: false });
  });
});
