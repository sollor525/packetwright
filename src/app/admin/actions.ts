"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAuth, signOut } from "@/lib/auth";
import { fileSlug, parseHtmlDoc, parseMarkdownDoc, slugify } from "@/lib/doc-import";

function str(fd: FormData, key: string, fallback = "") {
  const v = fd.get(key);
  return v === null ? fallback : String(v).trim();
}

function num(fd: FormData, key: string, fallback = 0) {
  const n = Number(fd.get(key));
  return Number.isFinite(n) ? n : fallback;
}

function bool(fd: FormData, key: string) {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
}

/** "标题 | 描述" 每行一条 -> JSON */
function parseFeatureLines(raw: string) {
  const rows = raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [title, ...rest] = l.split("|");
      return { title: title.trim(), desc: rest.join("|").trim() };
    })
    .filter((r) => r.title);
  return JSON.stringify(rows);
}

function refreshAll() {
  revalidatePath("/", "layout");
}

/** Prisma 唯一约束冲突（slug 重复） */
function isDup(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}

/* ------------------------------- 产品 ------------------------------- */

export async function saveProduct(formData: FormData) {
  await requireAuth();
  const id = str(formData, "id");

  const data = {
    slug: str(formData, "slug"),
    name: str(formData, "name"),
    enName: str(formData, "enName"),
    tagline: str(formData, "tagline"),
    category: str(formData, "category", "网络安全"),
    status: str(formData, "status", "已发布"),
    version: str(formData, "version", "v1.0.0"),
    summary: str(formData, "summary"),
    description: str(formData, "description"),
    features: parseFeatureLines(str(formData, "features")),
    stack: str(formData, "stack"),
    demoUrl: str(formData, "demoUrl"),
    repoUrl: str(formData, "repoUrl"),
    accent: str(formData, "accent", "cyan"),
    featured: bool(formData, "featured"),
    sort: num(formData, "sort"),
  };

  if (!data.slug || !data.name) {
    redirect(id ? `/admin/products/${id}?err=slug` : "/admin/products/new?err=slug");
  }

  let productId = id;
  try {
    if (id) {
      await prisma.product.update({ where: { id }, data });
    } else {
      const created = await prisma.product.create({ data });
      productId = created.id;
    }
  } catch (e) {
    if (isDup(e)) {
      redirect(id ? `/admin/products/${id}?err=dup` : "/admin/products/new?err=dup");
    }
    throw e;
  }

  refreshAll();
  redirect(`/admin/products/${productId}?saved=1`);
}

export async function deleteProduct(formData: FormData) {
  await requireAuth();
  const id = str(formData, "id");
  if (id) await prisma.product.delete({ where: { id } });
  refreshAll();
  redirect("/admin?saved=1");
}

/* ------------------------------- 文档 ------------------------------- */

export async function saveDoc(formData: FormData) {
  await requireAuth();
  const id = str(formData, "docId");
  const productId = str(formData, "productId");
  const payload = {
    title: str(formData, "title"),
    kind: str(formData, "kind", "使用手册"),
    slug: str(formData, "docSlug"),
    content: str(formData, "content"),
    sort: num(formData, "sort"),
  };
  if (!payload.title || !payload.slug) {
    redirect(`/admin/products/${productId}?err=doc`);
  }

  if (id) {
    try {
      await prisma.doc.update({ where: { id }, data: payload });
    } catch (e) {
      if (isDup(e)) redirect(`/admin/products/${productId}?err=docDup#docs`);
      throw e;
    }
  } else {
    try {
      await prisma.doc.create({ data: { ...payload, productId } });
    } catch (e) {
      if (isDup(e)) redirect(`/admin/products/${productId}?err=docDup#docs`);
      throw e;
    }
  }
  refreshAll();
  redirect(`/admin/products/${productId}?saved=1#docs`);
}

export async function deleteDoc(formData: FormData) {
  await requireAuth();
  const id = str(formData, "docId");
  const productId = str(formData, "productId");
  if (id) await prisma.doc.delete({ where: { id } });
  refreshAll();
  redirect(`/admin/products/${productId}?saved=1#docs`);
}

/* ------------------------------- 截图 ------------------------------- */

export async function addShot(formData: FormData) {
  await requireAuth();
  const productId = str(formData, "productId");
  const imageUrl = str(formData, "imageUrl");
  if (productId && imageUrl) {
    await prisma.screenshot.create({
      data: {
        productId,
        title: str(formData, "title", "界面截图"),
        caption: str(formData, "caption"),
        imageUrl,
        sort: num(formData, "sort", 99),
      },
    });
  }
  refreshAll();
  redirect(`/admin/products/${productId}?saved=1#shots`);
}

export async function deleteShot(formData: FormData) {
  await requireAuth();
  const id = str(formData, "shotId");
  const productId = str(formData, "productId");
  if (id) await prisma.screenshot.delete({ where: { id } });
  refreshAll();
  redirect(`/admin/products/${productId}?saved=1#shots`);
}

/* ------------------------------- 博客 ------------------------------- */

export async function savePost(formData: FormData) {
  await requireAuth();
  const id = str(formData, "id");
  const dateRaw = str(formData, "publishedAt");
  const data = {
    slug: str(formData, "slug"),
    title: str(formData, "title"),
    excerpt: str(formData, "excerpt"),
    content: str(formData, "content"),
    contentFormat: str(formData, "contentFormat") === "html" ? "html" : "markdown",
    tags: str(formData, "tags"),
    readMinutes: num(formData, "readMinutes", 6),
    published: bool(formData, "published"),
    publishedAt: dateRaw ? new Date(dateRaw) : new Date(),
  };

  if (!data.slug || !data.title) {
    redirect(id ? `/admin/posts/${id}?err=1` : "/admin/posts/new?err=1");
  }

  let postId = id;
  try {
    if (id) {
      await prisma.post.update({ where: { id }, data });
    } else {
      const created = await prisma.post.create({ data });
      postId = created.id;
    }
  } catch (e) {
    if (isDup(e)) {
      redirect(id ? `/admin/posts/${id}?err=dup` : "/admin/posts/new?err=dup");
    }
    throw e;
  }
  refreshAll();
  redirect(`/admin/posts/${postId}?saved=1`);
}

export async function deletePost(formData: FormData) {
  await requireAuth();
  const id = str(formData, "id");
  if (id) await prisma.post.delete({ where: { id } });
  refreshAll();
  redirect("/admin?saved=1");
}

/* --------------------------- 导入 Markdown / HTML --------------------------- */

type ImportItem = {
  name?: string;
  format?: string;
  title?: string;
  slug?: string;
  tags?: string;
  excerpt?: string;
  content?: string;
};

/**
 * 导入 WorkBuddy 导出的 Markdown / HTML 文档，每个文件生成一篇博客。
 * 解析（标题/摘要/标签/阅读时长）都在服务端重算一遍，不信任前端提交的值。
 */
export async function importDocs(formData: FormData) {
  await requireAuth();

  let items: ImportItem[] = [];
  try {
    const parsed = JSON.parse(str(formData, "payload") || "[]");
    if (Array.isArray(parsed)) items = parsed as ImportItem[];
  } catch {
    redirect("/admin/posts/import?err=parse");
  }

  if (!items.length) redirect("/admin/posts/import?err=empty");

  const publish = bool(formData, "publish");
  const dateRaw = str(formData, "publishedAt");
  const publishedAt = dateRaw ? new Date(dateRaw) : new Date();

  let created = 0;

  for (const item of items.slice(0, 12)) {
    const content = String(item.content ?? "");
    if (!content.trim()) continue;

    const format = item.format === "html" || item.format === "markdown" ? item.format : "markdown";
    const meta = format === "html" ? parseHtmlDoc(content) : parseMarkdownDoc(content);
    // Markdown 只存正文，frontmatter / 重复的一级标题不落库
    const storedContent = format === "markdown" ? meta.content : content;

    const title = (item.title?.trim() || meta.title || "未命名文档").slice(0, 160);
    const tags = (item.tags?.trim() || meta.tags.join(", ")).slice(0, 160);
    const excerpt =
      item.excerpt?.trim() ||
      meta.excerpt ||
      content
        .replace(/<[^>]+>/g, " ")
        .replace(/[#>*`|\-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 150);

    const baseSlug =
      slugify(item.slug?.trim() || fileSlug(item.name ?? "") || meta.slug || title) ||
      `post-${Date.now().toString(36)}`;
    let slug = baseSlug;
    for (let n = 2; await prisma.post.findUnique({ where: { slug }, select: { id: true } }); n++) {
      slug = `${baseSlug}-${n}`;
      if (n > 60) {
        slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
        break;
      }
    }

    await prisma.post.create({
      data: {
        slug,
        title,
        excerpt: excerpt.slice(0, 240),
        content: storedContent,
        contentFormat: format,
        sourceFile: String(item.name ?? "").slice(0, 160),
        tags,
        readMinutes: meta.readMinutes,
        published: publish,
        publishedAt,
      },
    });
    created++;
  }

  refreshAll();
  redirect(`/admin/posts/import?saved=${created}`);
}

/* ------------------------------- 会话 ------------------------------- */

export async function logout() {
  await signOut();
  redirect("/admin/login");
}
