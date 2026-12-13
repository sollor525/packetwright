import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { imageFile } from "./media";
import { writePage, type Transaction } from "./pages";

/** 每份参考稿对应一张项目截图或工具输出，均使用示例数据。 */
const examples = [
    {
        slug: "vpp-ips",
        name: "VPP-IPS",
        category: "告警调查",
        tagline: "收到告警后，怎么找到同一时间发生的网络通信？",
        summary: "安全值班人员可以把告警时间与连接记录对照，看到哪些证据能支持进一步调查。",
        shot: "告警旁的两条域名查询记录",
        caption:
            "看两条记录的标记。第一条有可核对的查询编号和类型，第二条只对上了时间与通信双方，所以仍标为待确认。截图来自项目文档的测试记录。",
        caseTitle: "同一秒出现两条记录，应该先查哪条？",
        story: "打开这次告警的证据列表，先核对时间、通信双方和查询编号。示例中第一条的字段能够相互印证，可以交给值班同事继续核查；第二条保留作背景。仅凭时间相近，还需要更多记录才能下结论。",
    },
    {
        slug: "nta-probe",
        name: "NTA Probe",
        category: "业务接口盘点",
        tagline: "哪些业务接口正在被调用，谁能帮忙核对？",
        summary: "业务维护人员可从观察到的流量整理出服务名称、接口和调用次数，再与应用负责人核对清单。",
        shot: "接口清单中的服务、请求方法与命中数",
        caption:
            "找到 orders.example.test。GET 表示读取订单，共观察到 148 次；POST 表示提交订单，共 56 次。截图取自探针控制台的接口清单，使用隔离示例数据。",
        caseTitle: "核对订单系统的两个接口",
        story: "示例清单同时列出读取订单和提交订单。先按服务名找到这两行，再把路径和方法交给订单系统负责人，核对它们是否仍在维护。清单只反映探针在采集范围内看见的调用。",
    },
    {
        slug: "ndr-ng",
        name: "NDR-NG",
        category: "网络事件追踪",
        tagline: "排查网络事件时，如何确认取证所需的数据来源已经就绪？",
        summary:
            "安全团队可以集中查看流量、告警与证据。对于获准检查的加密业务，可先核对密钥来源和接收服务状态。",
        shot: "接收服务的监听状态",
        caption:
            "先看 UDP key gateway 右侧的 Listening，再核对实际监听地址。这个状态说明接收服务在运行，是否收到本次业务的数据还要查看接收记录。图为项目发布验收界面。",
        caseTitle: "排查加密业务的记录缺口",
        story: "值班人员先确认接收服务已经监听，再核对已授权来源、接收计数和目标业务的时间范围。只有相关记录齐备后，才继续查看业务事件。",
    },
    {
        slug: "vpn-detect",
        name: "VPN Detect",
        category: "远程连接核查",
        tagline: "发现一条疑似 VPN 连接后，怎样核对它的历史记录？",
        summary:
            "网络管理员可以按服务端或客户端查看曾经观察到的连接，结合时间、识别依据和企业授权清单判断是否需要跟进。",
        shot: "VPN 历史中的服务端记录",
        caption:
            "在服务端视角中查看最近观测时间和检测结论，再打开关联客户端。表中的累计值和记录时间帮助划定排查范围。图为项目浏览器验收数据。",
        caseTitle: "核实一次远程连接",
        story: "从提示中的服务端进入历史清单，选择时间范围，查看识别依据和关联客户端，再向设备负责人核对用途及授权情况。",
    },
    {
        slug: "vpp-segw",
        name: "VPP 企业出口安全网关",
        category: "企业出口管理",
        tagline: "出口访问规则调整以后，设备是否已经采用新配置？",
        summary: "网络管理员可以集中配置企业出口策略、查阅发布记录，并把提交版本与设备实际读回的版本核对。",
        shot: "设备概览中的配置版本与发布结果",
        caption:
            "对照顶部的“已提交配置”和“VPP 实际版本”，再看右侧的“配置核对”。图中两个版本均为 v1，最近发布记录显示已生效。截图来自网关控制台的测试场景。",
        caseTitle: "核对一次规则发布",
        story: "发布后在设备概览找到本次记录，再核对配置库版本和设备实际版本。把版本号和发布时间一并记入变更记录，交接时同事就能复查。",
    },
    {
        slug: "nsm",
        name: "NSM",
        category: "主机服务盘点",
        tagline: "临时防护措施应该应用到哪台主机、哪个服务？",
        summary: "主机运维人员可核实 Linux 主机暴露的监听端口及所属服务，再决定哪些服务需要临时防护。",
        shot: "主机库存核验工具的输出节选",
        caption:
            "listener_count 是监听项数量，owner_count 是归属记录数，service_count 是服务记录数。图中为项目核验工具处理自带示例后的实际输出。",
        caseTitle: "在下发主机防护前核对资产",
        story: "先检查本次库存是否完整，再核对监听项与服务的归属。示例中一项监听对应两条服务记录，应继续查看清单里的具体关联，确认授权范围后再做变更。",
    },
];

/** 为缺少的固定网址建立私有介绍稿和配图；在同一事务中跳过已有内容及回收项，可重复执行。 */
export async function addProjectExamples(tx: Transaction) {
    await tx.$executeRawUnsafe('UPDATE "Product" SET sort=sort WHERE 0');
    const created: string[] = [];
    for (const [sort, ex] of examples.entries()) {
        if (await tx.product.findUnique({ where: { slug: ex.slug }, select: { id: true } })) continue;
        const file = ex.slug + ".webp";
        const media = imageFile(file, await readFile(join(process.cwd(), "content", "project-shots", file)));
        if (!media) throw new Error("参考稿配图无效：" + file);
        await tx.media.upsert({ where: { id: media.id }, create: media, update: {} });
        await writePage(
            tx,
            "product",
            null,
            {
                slug: ex.slug,
                name: ex.name,
                category: ex.category,
                tagline: ex.tagline,
                summary: ex.summary,
                description: "## " + ex.caseTitle + "\n\n" + ex.story,
                version: "",
                status: "",
                sort,
                featured: sort < 2,
                gallery: [{ title: ex.shot, caption: ex.caption, imageUrl: "/media/" + media.id, sort: 0 }],
            },
            false,
        );
        created.push(ex.name);
    }
    return created;
}
