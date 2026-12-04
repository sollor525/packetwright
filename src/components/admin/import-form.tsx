"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Card, Field, Input, Select, Textarea } from "./ui";

/** 每篇文档的可编辑选择，只在本次导入会话内有效。 */
type Choice = {
    /** new 表示新建，也可以显式选择已有页面的网址。 */ target?: string;
    /** 产品介绍、手册或博客。 */ role?: string;
    /** 导入后使用的固定网址段。 */ slug?: string;
    /** 对外显示的标题。 */ title?: string;
    /** 勾选后略过这篇文档。 */ skip?: boolean;
};
/** 服务端解析的预览行，包含目标身份、外链图片、缺失引用和安全正文。 */
type Preview = {
    /** 所属产品的固定网址段。 */ group: string;
    /** 原稿在包内的完整路径。 */ path: string;
    /** 导入后可编辑的标题。 */ title: string;
    /** 目标的固定网址段。 */ slug: string;
    /** 对应站内路径。 */ url: string;
    /** 产品介绍、手册或博客。 */ role: string;
    /** 当前目标站是否已有此页。 */ existing: boolean;
    /** 是否跳过写入。 */ skip: boolean;
    /** 作者可选择保存的远程图片地址。 */ remote: string[];
    /** 缺页、缺图或缺少章节的位置。 */ warnings: string[];
    /** 仅用于隔离预览的静态正文。 */ html: string;
};

/** 管理员可从文件、目录、归档、拖放或粘贴导入资料；修改选择后重新核对清单才能写入。 */
export default function ImportForm({
    products,
    initial,
}: {
    products: { name: string; slug: string }[];
    initial: string;
}) {
    const [product, setProduct] = useState(initial);
    const [token, setToken] = useState("");
    const [rows, setRows] = useState<Preview[]>([]);
    const [choices, setChoices] = useState<Record<string, Choice>>({});
    const [mirrors, setMirrors] = useState<string[]>([]);
    const [digest, setDigest] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [view, setView] = useState("");
    const [pasted, setPasted] = useState(false);
    const [targets, setTargets] = useState<
        { role: string; group: string; url: string; title: string; source: string }[]
    >([]);
    const [paste, setPaste] = useState("");
    const [format, setFormat] = useState("md");

    /** 请求失败时保留本地选择，以便修正后重试。 */
    async function send(body: BodyInit, json = false) {
        const res = await fetch("/admin/api/import", {
            method: "POST",
            body,
            headers: json ? { "Content-Type": "application/json" } : {},
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "导入失败。");
        return data;
    }
    /** 上传后立即给出服务器实际识别的清单，文件夹的相对路径单独传递。 */
    async function upload(files: File[], isPaste = false) {
        if (!files.length || busy) return;
        setBusy(true);
        setMessage("");
        setError("");
        setToken("");
        setRows([]);
        setDigest("");
        setView("");
        try {
            const data = new FormData();
            setPasted(isPaste);
            if (files.some((f) => !!f.webkitRelativePath)) data.set("folder", "1");
            for (const file of files) {
                data.append("files", file);
                data.append("paths", file.webkitRelativePath || file.name);
            }
            const staged = await send(data);
            setToken(staged.token);
            setChoices({});
            setMirrors([]);
            const result = await send(
                JSON.stringify({
                    token: staged.token,
                    action: "review",
                    options: { product, pasted: isPaste },
                }),
                true,
            );
            setRows(result.pages);
            setTargets(result.targets);
            setDigest(result.digest);
        } catch (e) {
            setError(e instanceof Error ? e.message : "上传失败。");
        } finally {
            setBusy(false);
        }
    }
    /** 改动表单会使旧摘要失效，避免误提交未看过的目标。 */
    function edit(path: string, patch: Choice) {
        setChoices((state) => ({ ...state, [path]: { ...state[path], ...patch } }));
        setDigest("");
        setMessage("");
    }
    /** 重新解析或按已确认摘要保存，提交成功后释放客户端导入状态。 */
    async function submit(event: FormEvent, action: "review" | "commit") {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        setError("");
        try {
            const result = await send(
                JSON.stringify({
                    token,
                    action,
                    digest,
                    options: {
                        product,
                        pasted,
                        choices,
                        mirrors: mirrors.filter((url) => external.includes(url)),
                    },
                }),
                true,
            );
            if (action === "review") {
                setRows(result.pages);
                setTargets(result.targets);
                setDigest(result.digest);
            } else {
                setRows([]);
                setToken("");
                setDigest("");
                setMessage("已保存 " + result.count + " 篇草稿。");
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : "操作失败。");
            setDigest("");
        } finally {
            setBusy(false);
        }
    }
    const external = [
        ...new Set(rows.filter((p) => !(choices[p.path]?.skip ?? p.skip)).flatMap((p) => p.remote)),
    ];
    return (
        <div className="space-y-5">
            <Card title="选择资料" desc="单个正文、带配图的文件夹，或 ZIP、TAR、TAR.GZ 压缩包。">
                <div
                    className="space-y-4"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                        e.preventDefault();
                        void upload([...e.dataTransfer.files]);
                    }}
                >
                    <Field label="所属产品">
                        <Select
                            value={product}
                            disabled={busy}
                            onChange={(e) => {
                                setProduct(e.target.value);
                                setChoices({});
                                setDigest("");
                            }}
                        >
                            <option value="">博客或资料包中指定的产品</option>
                            {products.map((p) => (
                                <option key={p.slug} value={p.slug}>
                                    {p.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="选择文件或压缩包">
                            <Input
                                type="file"
                                multiple
                                disabled={busy}
                                onChange={(e) => {
                                    void upload(Array.from(e.target.files || []));
                                    e.target.value = "";
                                }}
                            />
                        </Field>
                        <Field label="选择整个文件夹">
                            <Input
                                type="file"
                                multiple
                                {...{ webkitdirectory: "" }}
                                disabled={busy}
                                onChange={(e) => {
                                    void upload(Array.from(e.target.files || []));
                                    e.target.value = "";
                                }}
                            />
                        </Field>
                    </div>
                    <details>
                        <summary>粘贴 Markdown 或 HTML</summary>
                        <div className="mt-3 space-y-3">
                            <Field label="粘贴格式">
                                <Select value={format} onChange={(e) => setFormat(e.target.value)}>
                                    <option value="md">Markdown</option>
                                    <option value="html">HTML</option>
                                </Select>
                            </Field>
                            <Field label="粘贴正文">
                                <Textarea rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} />
                            </Field>
                            <button
                                type="button"
                                className="btn"
                                disabled={busy || !paste.trim()}
                                onClick={() => void upload([new File([paste], "pasted." + format)], true)}
                            >
                                解析正文
                            </button>
                        </div>
                    </details>
                </div>
            </Card>
            {error && (
                <p role="alert" className="card p-4 text-[#ff9da9]">
                    {error}
                </p>
            )}
            <div role="status">
                {busy ? "正在处理资料…" : message}
                {message && (
                    <Link className="ml-3 text-brand" href="/admin">
                        查看草稿
                    </Link>
                )}
            </div>
            {token && (
                <form
                    aria-label="核对导入清单"
                    onSubmit={(e) => void submit(e, digest ? "commit" : "review")}
                    className="space-y-4"
                >
                    <Card
                        title="核对导入清单"
                        desc="普通资料默认新建。要更新旧稿请选择保存目标，资料包自带的固定目标会在清单中显示。"
                    >
                        {rows.map((p) => (
                            <fieldset
                                disabled={busy}
                                key={p.path}
                                className="mb-5 min-w-0 border-b border-line pb-4"
                            >
                                <legend className="break-all font-medium">{p.path}</legend>
                                <p className="my-2 break-all text-sm text-dim">
                                    {p.existing ? "已有页面" : "新增页面"} · {p.url}
                                </p>
                                <div className="grid gap-3 sm:grid-cols-3">
                                    <Field label="用途">
                                        <Select
                                            value={choices[p.path]?.role ?? p.role}
                                            onChange={(e) =>
                                                edit(p.path, {
                                                    role: e.target.value,
                                                    target: undefined,
                                                    slug: undefined,
                                                })
                                            }
                                        >
                                            <option value="post">博客文章</option>
                                            <option value="product">产品介绍</option>
                                            <option value="doc">产品手册</option>
                                        </Select>
                                    </Field>
                                    {(choices[p.path]?.role ?? p.role) !== "product" && (
                                        <Field label="保存目标">
                                            <Select
                                                value={
                                                    choices[p.path]?.target ?? (p.existing ? p.url : "new")
                                                }
                                                onChange={(e) =>
                                                    edit(p.path, { target: e.target.value, slug: undefined })
                                                }
                                            >
                                                <option value="new">新建独立页面</option>
                                                {targets
                                                    .filter(
                                                        (t) =>
                                                            t.role === (choices[p.path]?.role ?? p.role) &&
                                                            t.group ===
                                                                ((choices[p.path]?.role ?? p.role) === "post"
                                                                    ? ""
                                                                    : product || p.group),
                                                    )
                                                    .map((t) => (
                                                        <option key={t.url} value={t.url}>
                                                            更新 {t.title}（{t.url}）
                                                        </option>
                                                    ))}
                                            </Select>
                                        </Field>
                                    )}
                                    <Field label="标题">
                                        <Input
                                            value={choices[p.path]?.title ?? p.title}
                                            required
                                            onChange={(e) => edit(p.path, { title: e.target.value })}
                                        />
                                    </Field>
                                    <Field label="网址段">
                                        <Input
                                            value={choices[p.path]?.slug ?? p.slug}
                                            readOnly={
                                                (choices[p.path]?.role ?? p.role) === "product" ||
                                                (choices[p.path]?.target ?? (p.existing ? p.url : "new")) !==
                                                    "new"
                                            }
                                            required
                                            onChange={(e) => edit(p.path, { slug: e.target.value })}
                                        />
                                    </Field>
                                </div>
                                <div className="my-3 flex items-center gap-5">
                                    <label>
                                        <input
                                            type="checkbox"
                                            checked={choices[p.path]?.skip ?? p.skip}
                                            onChange={(e) => edit(p.path, { skip: e.target.checked })}
                                        />{" "}
                                        跳过
                                    </label>
                                    <button
                                        type="button"
                                        className="text-brand"
                                        aria-expanded={view === p.path}
                                        onClick={() => setView(view === p.path ? "" : p.path)}
                                    >
                                        图文预览
                                    </button>
                                </div>
                                {p.warnings.map((w) => (
                                    <p className="break-all text-sm text-amber-300" key={w}>
                                        {w}
                                    </p>
                                ))}
                                {view === p.path && (
                                    <iframe
                                        title={p.title + "的导入预览"}
                                        sandbox="allow-same-origin"
                                        className="mt-3 h-80 w-full rounded-lg bg-white"
                                        srcDoc={
                                            '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; img-src &#39;self&#39; data: https: http:; style-src &#39;unsafe-inline&#39;"><style>body{font:16px/1.7 system-ui;overflow-wrap:anywhere}img{max-width:100%}</style>' +
                                            p.html
                                        }
                                    />
                                )}
                            </fieldset>
                        ))}
                        {external.length > 0 && (
                            <fieldset>
                                <legend>保存外链图片副本</legend>
                                {external.map((url) => (
                                    <label key={url} className="my-2 block break-all">
                                        <input
                                            type="checkbox"
                                            disabled={busy}
                                            checked={mirrors.includes(url)}
                                            onChange={(e) => {
                                                setMirrors(
                                                    e.target.checked
                                                        ? [...mirrors, url]
                                                        : mirrors.filter((u) => u !== url),
                                                );
                                                setDigest("");
                                            }}
                                        />{" "}
                                        {url}
                                    </label>
                                ))}
                            </fieldset>
                        )}
                        <button className="btn btn-primary mt-4" disabled={busy}>
                            {digest ? "保存所选草稿" : "重新核对清单"}
                        </button>
                    </Card>
                </form>
            )}
        </div>
    );
}
