import type { Product } from "@prisma/client";
import { saveProduct } from "@/app/admin/actions";
import { Field, Input, Select, Textarea, Card } from "@/components/admin/ui";
import { featuresToLines } from "@/lib/utils";

export default function ProductForm({ product }: { product?: Product }) {
  return (
    <form action={saveProduct} className="space-y-5">
      {product && <input type="hidden" name="id" value={product.id} />}

      <Card title="基础信息" desc="决定产品卡片与详情页头部展示">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="产品名称">
            <Input name="name" defaultValue={product?.name ?? ""} placeholder="XFlow NDR" required />
          </Field>
          <Field label="URL 标识 (slug)" hint="只能用小写字母、数字与连字符，如 xflow-ndr">
            <Input name="slug" defaultValue={product?.slug ?? ""} placeholder="xflow-ndr" required />
          </Field>
          <Field label="英文名">
            <Input name="enName" defaultValue={product?.enName ?? ""} placeholder="Network Detection & Response" />
          </Field>
          <Field label="一句话定位">
            <Input name="tagline" defaultValue={product?.tagline ?? ""} placeholder="线速全流量采集与威胁狩猎平台" />
          </Field>
          <Field label="分类">
            <Input name="category" defaultValue={product?.category ?? "网络安全"} />
          </Field>
          <Field label="状态">
            <Select name="status" defaultValue={product?.status ?? "已发布"}>
              <option>已发布</option>
              <option>内测中</option>
              <option>研发中</option>
              <option>已归档</option>
            </Select>
          </Field>
          <Field label="版本号">
            <Input name="version" defaultValue={product?.version ?? "v1.0.0"} />
          </Field>
          <Field label="技术栈" hint="用 · 分隔，卡片上会拆成标签">
            <Input name="stack" defaultValue={product?.stack ?? ""} placeholder="VPP · DPDK · ClickHouse" />
          </Field>
          <Field label="Demo 链接" hint="没有就留空，详情页不显示 Demo 按钮">
            <Input name="demoUrl" defaultValue={product?.demoUrl ?? ""} placeholder="https://demo.example.com" />
          </Field>
          <Field label="源码 / 仓库链接">
            <Input name="repoUrl" defaultValue={product?.repoUrl ?? ""} placeholder="https://github.com/..." />
          </Field>
          <Field label="强调色">
            <Select name="accent" defaultValue={product?.accent ?? "cyan"}>
              <option value="cyan">cyan · 青</option>
              <option value="violet">violet · 紫</option>
              <option value="amber">amber · 琥珀</option>
              <option value="rose">rose · 玫红</option>
            </Select>
          </Field>
          <Field label="排序" hint="数字越小越靠前">
            <Input type="number" name="sort" defaultValue={product?.sort ?? 10} />
          </Field>
        </div>

        <label className="mt-4 flex items-center gap-2.5 text-[12.5px] text-dim">
          <input
            type="checkbox"
            name="featured"
            defaultChecked={product?.featured ?? true}
            className="h-4 w-4 accent-[#2ee6c8]"
          />
          在首页「产品矩阵」中展示
        </label>
      </Card>

      <Card title="文案" desc="summary 用于卡片与 SEO 描述；description 支持 Markdown">
        <div className="space-y-4">
          <Field label="摘要">
            <Textarea name="summary" rows={3} defaultValue={product?.summary ?? ""} />
          </Field>
          <Field label="核心能力" hint="每行一条，格式：能力标题 | 一句话说明">
            <Textarea
              name="features"
              rows={7}
              defaultValue={product ? featuresToLines(product.features) : ""}
              placeholder={"线速采集 | VPP 向量化转发，单机 25G×2 双向线速。\n协议识别 | 200+ 协议，插件式扩展。"}
            />
          </Field>
          <Field label="产品概览 (Markdown)" hint="支持标题、表格、代码块、引用">
            <Textarea name="description" rows={18} defaultValue={product?.description ?? ""} className="mono !text-[12px]" />
          </Field>
        </div>
      </Card>

      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary">
          保存产品
        </button>
        <span className="text-[11.5px] text-[#64748b]">
          保存后前台页面会自动刷新（revalidatePath）
        </span>
      </div>
    </form>
  );
}
