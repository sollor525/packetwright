"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { DrillResult } from "@/lib/library/backup";
import { Card, Field, Input, Select } from "./ui";

/** 后台可变的备份策略、实际产物和最近一次调度结果，时间采用服务端 ISO 字符串。 */
type Settings = {
    /** 是否让常驻服务自动备份。 */ enabled: boolean;
    /** 调度间隔，单位为小时。 */ hours: number;
    /** 最多保留的定时文件个数。 */ keep: number;
    /** 最近一次成功的 UTC 时间，尚无记录时为空。 */ lastSuccess: string;
    /** 最近一次备份失败原因，成功后清空。 */ lastError: string;
};

/** 把服务端文件名转换为可读时间和用途，下载时仍使用唯一文件名。 */
function backupLabel(name: string) {
    const type = name.startsWith("manual-")
        ? "手动备份"
        : name.startsWith("scheduled-")
          ? "定时备份"
          : "恢复前副本";
    const stamp = /(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})/.exec(name);
    return stamp ? type + " · " + stamp[1] + " " + stamp[2] + ":" + stamp[3] + ":" + stamp[4] + " UTC" : name;
}

/** 将手动备份、计划和整站恢复分别提交；恢复前展示待导入数量并等待明确确认。 */
export default function BackupPanel({
    settings,
    files,
    drill,
    mirrored,
}: {
    settings: Settings;
    files: string[];
    drill: DrillResult | null;
    mirrored: boolean;
}) {
    const router = useRouter();
    const [convert, setConvert] = useState(false);
    const [location, setLocation] = useState(mirrored ? "mirror" : "local");
    const [drillFile, setDrillFile] = useState("");
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [inspection, setInspection] = useState<{
        /** 有效期两小时的本次上传编号。 */
        token: string;
        /** 按数据库表列出的记录数。 */
        counts: Record<string, number>;
        /** 按页面定位的缺图提示。 */
        warnings: string[];
        /** 快照中可另存或迁移的手册及其所属项目。 */
        manuals: { id: string; title: string; project: string }[];
    } | null>(null);

    /** 服务端完成后才显示成功，并重新读取备份文件清单。 */
    async function run(step: string, body?: BodyInit) {
        setBusy(true);
        setMessage("");
        setError("");
        try {
            const response = await fetch("/admin/api/backup?step=" + step, {
                method: "POST",
                body,
                headers: typeof body === "string" ? { "Content-Type": "application/json" } : {},
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "操作失败。");
            if (step === "inspect") {
                setConvert(false);
                setInspection(result);
            } else {
                setMessage(
                    step === "restore"
                        ? "整站已恢复。已保存" + backupLabel(result.safety)
                        : step === "drill"
                          ? "空站恢复演练通过。"
                          : step === "create"
                            ? mirrored
                                ? "已生成本机和异机副本。"
                                : "备份已生成，可以下载。"
                            : "定时备份设置已保存。",
                );
                setInspection(null);
                router.refresh();
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : "请求失败。");
            if (step === "create") router.refresh();
        } finally {
            setBusy(false);
        }
    }
    /** 将表单值换成明确单位再提交，服务端会再次校验范围。 */
    function policy(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const fd = new FormData(event.currentTarget);
        void run(
            "policy",
            JSON.stringify({
                enabled: fd.has("enabled"),
                hours: Number(fd.get("hours")),
                keep: Number(fd.get("keep")),
            }),
        );
    }
    return (
        <div className="space-y-4">
            <Card title="整站备份" desc="包含项目、文章、历史版本和本站保存的图片。">
                <button
                    disabled={busy}
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void run("create")}
                >
                    立即备份
                </button>{" "}
                <button type="button" className="btn" disabled={busy} onClick={() => router.refresh()}>
                    刷新备份记录
                </button>
                <ul className="mt-4 space-y-2">
                    {files.map((name) => (
                        <li key={name}>
                            <a
                                className="break-all text-brand"
                                download
                                href={"/admin/api/backup?file=" + encodeURIComponent(name)}
                            >
                                下载 {backupLabel(name)}
                            </a>
                        </li>
                    ))}
                </ul>
            </Card>
            <Card title="定时备份">
                <form aria-label="定时备份设置" onSubmit={policy} className="space-y-3">
                    <label>
                        <input type="checkbox" name="enabled" defaultChecked={settings.enabled} />{" "}
                        启用定时备份
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="间隔（小时）">
                            <Input
                                type="number"
                                min="1"
                                max="8760"
                                name="hours"
                                required
                                defaultValue={settings.hours}
                            />
                        </Field>
                        <Field label="保留份数">
                            <Input
                                type="number"
                                name="keep"
                                min="1"
                                max="365"
                                required
                                defaultValue={settings.keep}
                            />
                        </Field>
                    </div>
                    <p className="text-sm text-dim">
                        最近一次定时备份成功时间　{settings.lastSuccess || "暂无记录"}
                    </p>
                    {settings.lastError && <p role="alert">{settings.lastError}</p>}
                    <button disabled={busy} className="btn">
                        保存计划
                    </button>
                </form>
            </Card>
            <Card title="恢复演练" desc="将副本恢复到独立空库，检查记录数量、正文和配图。">
                <div className="flex flex-wrap items-end gap-3">
                    <Field label="副本位置">
                        <Select
                            value={location}
                            onChange={(e) => {
                                setLocation(e.target.value);
                                setDrillFile("");
                            }}
                        >
                            <option value="local">本机备份</option>
                            {mirrored && <option value="mirror">异机备份</option>}
                        </Select>
                    </Field>
                    <Field label="演练副本">
                        {location === "mirror" ? (
                            <Input
                                value={drillFile}
                                onChange={(e) => setDrillFile(e.target.value)}
                                placeholder="留空使用最新副本，或填写文件名"
                            />
                        ) : (
                            <Select value={drillFile} onChange={(e) => setDrillFile(e.target.value)}>
                                <option value="">该位置的最新副本</option>
                                {files.map((name) => (
                                    <option key={name} value={name}>
                                        {backupLabel(name)}
                                    </option>
                                ))}
                            </Select>
                        )}
                    </Field>
                    <button
                        className="btn"
                        type="button"
                        disabled={busy}
                        onClick={() => void run("drill", JSON.stringify({ file: drillFile, location }))}
                    >
                        演练恢复
                    </button>
                </div>
                {drill && (
                    <div className="mt-3 break-all text-sm">
                        <p>
                            最近一次演练通过于 {drill.completed}（
                            {drill.location === "mirror" ? "异机" : "本机"}）
                        </p>
                        <p>{backupLabel(drill.file)}</p>
                        <p>
                            项目：{drill.project || "库中无项目"}；文章：{drill.article || "库中无文章"}
                            ；图片：{drill.image || "库中无图片"}。
                        </p>
                    </div>
                )}
            </Card>
            <Card title="恢复整站" desc="先检查备份。确认替换时，系统会先保存当前站点的完整副本。">
                <Field label="整站备份文件">
                    <Input
                        type="file"
                        accept=".db"
                        onChange={(e) => {
                            setFile(e.target.files?.[0] || null);
                            setInspection(null);
                        }}
                    />
                </Field>
                <button
                    type="button"
                    disabled={!file || busy}
                    className="btn mt-3"
                    onClick={() => void run("inspect", file!)}
                >
                    检查备份
                </button>
                {inspection && (
                    <div className="mt-4 space-y-3">
                        <p>
                            将恢复 {inspection.counts.Product} 个项目、{inspection.counts.Post} 篇文章、
                            {inspection.counts.Media} 张本站图片和 {inspection.counts.Revision} 个历史版本。
                        </p>
                        {inspection.manuals.length > 0 && (
                            <div className="space-y-2">
                                <p>旧备份中有 {inspection.manuals.length} 篇手册</p>
                                <ul>
                                    {inspection.manuals.map((m) => (
                                        <li key={m.id}>
                                            {m.project} · {m.title}
                                        </li>
                                    ))}
                                </ul>
                                <a
                                    className="btn"
                                    href={"/admin/api/backup?manuals=" + encodeURIComponent(inspection.token)}
                                    download
                                >
                                    单独下载旧手册原稿
                                </a>
                                <label className="block">
                                    <input
                                        type="checkbox"
                                        checked={convert}
                                        onChange={(e) => setConvert(e.target.checked)}
                                    />{" "}
                                    恢复时将旧手册转为文章草稿，保留配图和历史版本
                                </label>
                            </div>
                        )}
                        {inspection.warnings.length > 0 && (
                            <div role="alert">
                                <p>以下图片没有收入备份，恢复后需要补齐。</p>
                                <ul>
                                    {inspection.warnings.map((w) => (
                                        <li className="break-all" key={w}>
                                            {w}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        <button
                            type="button"
                            className="btn"
                            disabled={busy || (inspection.manuals.length > 0 && !convert)}
                            onClick={() =>
                                void run(
                                    "restore",
                                    JSON.stringify({ token: inspection.token, convertManuals: convert }),
                                )
                            }
                        >
                            确认替换当前站点
                        </button>
                    </div>
                )}
            </Card>
            <p role="status" className="break-all">
                {busy ? "正在处理…" : message}
            </p>
            {error && (
                <p role="alert" className="break-all text-[#ff9da9]">
                    {error}
                </p>
            )}
        </div>
    );
}
