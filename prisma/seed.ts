import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** 从 content/*.md 里按 <!-- section: key --> 切分长文，避免在 TS 里转义 Markdown */
function parseSections(file: string) {
  const raw = fs.readFileSync(path.join(process.cwd(), "content", file), "utf8");
  const re = /<!--\s*section:\s*([^\s>]+)\s*-->/g;
  const marks: { key: string; idx: number; len: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) marks.push({ key: m[1], idx: m.index, len: m[0].length });

  const out: Record<string, string> = {};
  marks.forEach((mk, i) => {
    const start = mk.idx + mk.len;
    const end = i + 1 < marks.length ? marks[i + 1].idx : raw.length;
    out[mk.key] = raw.slice(start, end).trim();
  });
  return out;
}

const ndr = parseSections("xflow-ndr.md");
const api = parseSections("apiguard.md");
const ips = parseSections("xshield-ips.md");
const posts = parseSections("posts.md");

async function main() {
  console.log("清理旧数据…");
  await prisma.doc.deleteMany();
  await prisma.screenshot.deleteMany();
  await prisma.product.deleteMany();
  await prisma.post.deleteMany();

  console.log("写入产品…");

  await prisma.product.create({
    data: {
      slug: "xflow-ndr",
      name: "XFlow NDR",
      enName: "Network Detection & Response",
      tagline: "线速全流量采集与威胁狩猎平台",
      category: "网络检测与响应",
      status: "已发布",
      version: "v2.4.1",
      summary:
        "基于 VPP 数据面的 NDR 平台：25G 双向线速采集、200+ 协议识别、元数据与 PCAP 双轨留存，任何一条告警都能直接回溯到原始报文。",
      description: ndr.overview,
      features: JSON.stringify([
        {
          title: "线速采集",
          desc: "VPP 向量化转发，8 个 worker 无锁并行，单机 25G×2 双向线速不丢包。",
        },
        {
          title: "200+ 协议识别",
          desc: "覆盖 HTTP/TLS/DNS/工控/物联网协议，新增协议以 graph node 插件方式扩展。",
        },
        {
          title: "加密流量分析",
          desc: "提取 SNI、证书链与 JA4/JA4S 指纹，不解密也能识别客户端与服务端软件栈。",
        },
        {
          title: "双轨留存",
          desc: "ClickHouse 存 90 天流元数据，环形缓冲保留原始包并按流切片取证。",
        },
        {
          title: "资产自动发现",
          desc: "多信号融合匹配 20 万条指纹库，输出资产角色、责任段与暴露面评分。",
        },
        {
          title: "开放可编排",
          desc: "Suricata 兼容规则 + Lua 插件 + REST API，可直接对接 SOAR 与工单系统。",
        },
      ]),
      stack: "VPP · DPDK · AF_XDP · ClickHouse · Kafka",
      demoUrl: "https://demo.xflow.example.com",
      repoUrl: "",
      accent: "cyan",
      featured: true,
      sort: 1,
      docs: {
        create: [
          { slug: "quickstart", title: "快速开始", kind: "快速开始", sort: 1, content: ndr["doc:quickstart"] || "" },
          { slug: "deploy", title: "部署手册", kind: "部署手册", sort: 2, content: ndr["doc:deploy"] || "" },
          { slug: "config", title: "配置与规则参考", kind: "配置参考", sort: 3, content: ndr["doc:config"] || "" },
        ],
      },
      shots: {
        create: [
          {
            title: "流量总览",
            caption: "实时吞吐、协议分布与 Top 会话，全部来自 VPP 数据面的 per-worker 计数器。",
            imageUrl: "/shots/ndr-overview.svg",
            sort: 1,
          },
          {
            title: "告警与威胁狩猎",
            caption: "告警列表按资产重要度排序，点开即可下钻到 PCAP 切片与相关流。",
            imageUrl: "/shots/ndr-threat.svg",
            sort: 2,
          },
          {
            title: "资产画像",
            caption: "融合 DHCP / JA4 / SMB / 时钟指纹，把 IP 还原成「谁在用、用来做什么」。",
            imageUrl: "/shots/ndr-asset.svg",
            sort: 3,
          },
        ],
      },
    },
  });

  await prisma.product.create({
    data: {
      slug: "apiguard",
      name: "APIGuard",
      enName: "API Security Monitoring",
      tagline: "东西向 API 梳理与越权检测",
      category: "API 安全",
      status: "内测中",
      version: "v0.9.3",
      summary:
        "用 eBPF 贴着业务流量做 API 资产治理：自动发现影子接口、识别对象级越权遍历、检测敏感数据外泄，业务侧零改造。",
      description: api.overview,
      features: JSON.stringify([
        {
          title: "零改造接入",
          desc: "eBPF 钩在 socket 层，不依赖 SDK；Java / Go / Node 服务部署 DaemonSet 即生效。",
        },
        {
          title: "影子 API 发现",
          desc: "运行时还原 (method, path, schema)，与 OpenAPI 文档做差集，找出影子与僵尸接口。",
        },
        {
          title: "越权行为检测",
          desc: "基于对象 ID 枚举速率与成功率的统计模型，覆盖 OWASP API Top 10 的 BOLA。",
        },
        {
          title: "敏感数据外溢",
          desc: "响应侧采样匹配身份证/手机号/JWT，只有偏离接口自身基线时才告警。",
        },
        {
          title: "低开销",
          desc: "只采样前 512 字节 + ringbuf 批量消费，p99 延迟 +3%，CPU 开销约 2.5%。",
        },
        {
          title: "策略灰度",
          desc: "新策略先在 10% agent 上生效，观察 5 分钟误报率后全量，避免一刀切误伤。",
        },
      ]),
      stack: "eBPF · Go · Kafka · ClickHouse · PostgreSQL",
      demoUrl: "https://demo.apiguard.example.com",
      repoUrl: "",
      accent: "violet",
      featured: true,
      sort: 2,
      docs: {
        create: [
          { slug: "quickstart", title: "快速开始", kind: "快速开始", sort: 1, content: api["doc:quickstart"] || "" },
          { slug: "config", title: "检测策略配置", kind: "配置参考", sort: 2, content: api["doc:config"] || "" },
          { slug: "api", title: "开放 API", kind: "API 参考", sort: 3, content: api["doc:api"] || "" },
        ],
      },
      shots: {
        create: [
          {
            title: "API 资产清单",
            caption: "运行时观测到的接口与文档声明自动比对，影子接口、僵尸接口一眼可见。",
            imageUrl: "/shots/api-inventory.svg",
            sort: 1,
          },
          {
            title: "越权行为分析",
            caption: "同一 token 的对象 ID 枚举速率与成功率，异常窗口直接标红。",
            imageUrl: "/shots/api-behavior.svg",
            sort: 2,
          },
        ],
      },
    },
  });

  await prisma.product.create({
    data: {
      slug: "xshield-ips",
      name: "XShield IPS",
      enName: "Intrusion Prevention System",
      tagline: "低延迟在线阻断与虚拟补丁",
      category: "入侵防御",
      status: "已发布",
      version: "v3.1.0",
      summary:
        "可 inline 部署的入侵防御系统：Hyperscan 多模式匹配让单包检测只要 1.7μs，在 100μs 延迟预算内完成放行或丢弃决策。",
      description: ips.overview,
      features: JSON.stringify([
        {
          title: "微秒级检测",
          desc: "12,800 条规则编译成 Hyperscan DFA，单包匹配 1.7μs，P99 延迟仅增加 42μs。",
        },
        {
          title: "硬件 bypass",
          desc: "断电或进程崩溃 10ms 内直通，核心链路不会因为安全设备故障而中断。",
        },
        {
          title: "虚拟补丁",
          desc: "3,200+ 条 CVE 规则，每条标注误报风险与推荐动作，高风险默认只告警。",
        },
        {
          title: "规则热加载",
          desc: "规则集更新无需重启，不丢包、不断会话，变更可秒级回滚。",
        },
        {
          title: "三种部署",
          desc: "inline 桥接、旁路 + 联动阻断、单臂策略路由，按链路重要性选择。",
        },
        {
          title: "规范化输出",
          desc: "CEF / Syslog / Kafka / Webhook 四种外发格式，直接对接 SIEM 与 SOAR。",
        },
      ]),
      stack: "DPDK · Suricata 7 · Hyperscan · Lua",
      demoUrl: "https://demo.xshield.example.com",
      repoUrl: "",
      accent: "amber",
      featured: true,
      sort: 3,
      docs: {
        create: [
          { slug: "quickstart", title: "快速开始", kind: "快速开始", sort: 1, content: ips["doc:quickstart"] || "" },
          { slug: "deploy", title: "部署与 bypass", kind: "部署手册", sort: 2, content: ips["doc:deploy"] || "" },
          { slug: "config", title: "策略与规则参考", kind: "配置参考", sort: 3, content: ips["doc:config"] || "" },
        ],
      },
      shots: {
        create: [
          {
            title: "运行看板",
            caption: "吞吐、延迟、丢包与 bypass 状态同屏，异常时第一时间看到的是业务有没有受影响。",
            imageUrl: "/shots/ips-dashboard.svg",
            sort: 1,
          },
          {
            title: "规则与虚拟补丁",
            caption: "每条规则标注 CVE、误报风险等级与推荐动作，可直接批量改处置策略。",
            imageUrl: "/shots/ips-rules.svg",
            sort: 2,
          },
        ],
      },
    },
  });

  console.log("写入博客…");

  const postList = [
    {
      slug: "vpp-afxdp-vs-dpdk",
      title: "VPP 数据面选型：AF_XDP 与 DPDK 插件实测对比",
      excerpt:
        "同一套采集程序在两种接入方式下各跑两周。64B 小包差 19%，1518B 打平——以及为什么边缘节点我仍然选了 AF_XDP。",
      tags: "VPP,AF_XDP,DPDK,性能优化",
      readMinutes: 12,
      publishedAt: new Date("2026-11-18T10:20:00+08:00"),
    },
    {
      slug: "ebpf-api-observability",
      title: "用 eBPF 做 API 观测，我踩过的三个坑",
      excerpt:
        "tcp_sendmsg 拿不到完整请求、HTTP/2 把连接与请求解耦、Go 服务里找不到逻辑连接——以及最后怎么绕过。",
      tags: "eBPF,API 安全,可观测性",
      readMinutes: 10,
      publishedAt: new Date("2026-11-05T21:05:00+08:00"),
    },
    {
      slug: "ja4-fingerprint-in-practice",
      title: "JA4 指纹落地：从 TLS 握手到资产画像",
      excerpt:
        "JA3 在 TLS 1.3 时代为什么失效，JA4 的三个改进，以及 5 万台终端上把指纹数量从 3.8 万压到 1.1 万的过程。",
      tags: "TLS,指纹识别,流量分析",
      readMinutes: 11,
      publishedAt: new Date("2026-10-21T09:40:00+08:00"),
    },
    {
      slug: "clickhouse-ndr-metadata",
      title: "每天 40 亿条流记录：ClickHouse 存 NDR 元数据的表设计",
      excerpt:
        "从 Elasticsearch 迁到 ClickHouse，单日 6.2TB 压到 480GB，24 小时聚合查询从 12 秒降到 0.4 秒。",
      tags: "ClickHouse,存储,NDR",
      readMinutes: 9,
      publishedAt: new Date("2026-10-09T16:12:00+08:00"),
    },
    {
      slug: "vpp-custom-graph-node",
      title: "VPP 自定义 graph node 开发手记",
      excerpt:
        "buffer 生命周期、next frame 的成对调用、feature arc 的插入位置——写第一个 node 时我被这些坑卡了两天。",
      tags: "VPP,数据面,C",
      readMinutes: 13,
      publishedAt: new Date("2026-09-27T22:30:00+08:00"),
    },
    {
      slug: "ndr-asset-fingerprint",
      title: "把 IP 还原成「谁在用」：NDR 资产画像的 20 万条指纹库",
      excerpt:
        "被动信号融合、冲突检测、暴露面评分，以及上线后日均告警从 4,200 降到 1,900 的原因。",
      tags: "NDR,资产识别,安全运营",
      readMinutes: 8,
      publishedAt: new Date("2026-09-12T11:08:00+08:00"),
    },
  ];

  for (const p of postList) {
    await prisma.post.create({
      data: {
        ...p,
        content: posts[`post:${p.slug}`] || "",
        published: true,
        views: 120 + Math.floor(Math.random() * 900),
      },
    });
  }

  const counts = {
    products: await prisma.product.count(),
    docs: await prisma.doc.count(),
    shots: await prisma.screenshot.count(),
    posts: await prisma.post.count(),
  };
  console.log("完成：", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
