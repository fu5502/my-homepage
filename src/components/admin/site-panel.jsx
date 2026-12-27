import { useEffect, useState } from "react";

import { ADMIN_CLS, BentoCard, NoticeBanner } from "./ui";

export default function SitePanel() {
  const [copyright, setCopyright] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/admin/site");
        if (!res.ok) throw new Error("加载失败");
        const data = await res.json();
        setCopyright(data.copyright || "");
        setError("");
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const res = await fetch("/api/admin/site", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ copyright }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "保存失败");
      }
      await res.json();
      setNotice(`已于 ${new Date().toLocaleString()} 保存至 config/site.yaml`);
    } catch (e2) {
      setError(e2.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <BentoCard className="p-8 text-center text-sm opacity-60">加载站点信息中…</BentoCard>;
  }

  return (
    <div className="space-y-4">
      <NoticeBanner error={error} notice={notice} />
      <BentoCard className="overflow-hidden">
        <div className={`px-5 py-3.5 bg-[#FAF9F6] dark:bg-[#24211D] border-b ${ADMIN_CLS.divider}`}>
          <h2 className="text-[14px] font-semibold">站点信息（页脚展示）</h2>
          <p className={`text-[12px] mt-0.5 ${ADMIN_CLS.muted}`}>
            目前开放首页页脚版权文本配置，GitHub 仓库地址保持固定展示。
          </p>
        </div>
        <form onSubmit={save} className="p-5 space-y-4">
          <div>
            <label className={ADMIN_CLS.label}>版权信息</label>
            <textarea
              className={`${ADMIN_CLS.textarea} resize-none`}
              rows={3}
              value={copyright}
              placeholder="© 2026 Your Name. 保留所有权利。"
              onChange={(e) => setCopyright(e.target.value)}
            />
          </div>
          <div className={`pt-3 border-t ${ADMIN_CLS.divider} flex items-center justify-between gap-3 flex-wrap`}>
            <span className={`text-[11.5px] ${ADMIN_CLS.muted}`}>改动实时写回 config/site.yaml</span>
            <button type="submit" disabled={saving} className={ADMIN_CLS.btnPrimary}>
              {saving ? "保存中…" : "保存站点信息"}
            </button>
          </div>
        </form>
      </BentoCard>
    </div>
  );
}
