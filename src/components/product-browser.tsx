"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ProductCard from "@/components/product-card";

type Item = {
    id: string;
    slug: string;
    name: string;
    category: string;
    accent: string;
    tagline: string;
    summary: string;
    shots: { imageUrl: string; title: string }[];
};

/** 分类筛选在浏览器内完成，点击后不再整页重新请求服务器。 */
export default function ProductBrowser({ products }: { products: Item[] }) {
    const [current, setCurrent] = useState("");

    // 带上 ?c= 进入时沿用原分类，但不参与服务端渲染，页面因此仍可缓存
    useEffect(() => {
        const value = new URLSearchParams(window.location.search).get("c") || "";
        if (value) setCurrent(value);
    }, []);

    const categories = [...new Set(products.map((p) => p.category))];
    const list = current ? products.filter((p) => p.category === current) : products;

    function pick(category: string) {
        setCurrent(category);
        const url = new URL(window.location.href);
        if (category) url.searchParams.set("c", category);
        else url.searchParams.delete("c");
        window.history.replaceState(null, "", url);
    }

    return (
        <>
            <nav aria-label="产品分类" className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => pick("")}
                    aria-pressed={!current}
                    className={`chip ${!current ? "chip-active" : ""}`}
                >
                    全部
                </button>
                {categories.map((c) => (
                    <button
                        type="button"
                        key={c}
                        onClick={() => pick(c)}
                        aria-pressed={current === c}
                        className={`chip ${current === c ? "chip-active" : ""}`}
                    >
                        {c}
                        <span className="mono text-[11px] opacity-60">
                            {products.filter((p) => p.category === c).length}
                        </span>
                    </button>
                ))}
            </nav>

            {list.length ? (
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {list.map((p) => (
                        <ProductCard key={p.id} product={p} />
                    ))}
                </div>
            ) : (
                <div className="card px-6 py-14 text-center">
                    <p className="text-[15px] font-medium text-fg">这个分类下还没有产品</p>
                    <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-7 text-dim">
                        可以切换到其他分类，或查看全部产品。
                    </p>
                    <button type="button" onClick={() => pick("")} className="btn mt-6">
                        查看全部产品
                    </button>
                </div>
            )}
        </>
    );
}
