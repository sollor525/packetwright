import type { Prisma } from "@prisma/client";

/** 六份经项目说明核实的起始文案，依次保存网址、名称、类别、访客的问题、用途和使用场景。 */
const introductions = [
    [
        "vpp-ips",
        "VPP-IPS",
        "网络安全",
        "网络里出现了哪些可疑连接？",
        "从网络通信的副本中发现可疑活动，保留调查线索。管理员还可以按设定的规则尝试中断相关连接。",
        "安全人员收到异常连接提醒后，可以查看涉及哪些设备以及触发提醒的依据，再决定是否需要处置。它通过网络通信的副本开展检测，实际中断效果取决于现场网络条件。",
    ],
    [
        "nta-probe",
        "NTA Probe",
        "业务接口",
        "业务系统正在通过哪些接口交换数据？",
        "根据实际观察到的通信整理接口清单，让团队了解系统之间怎样交换数据，并核对需要关注的接口。",
        "业务系统多了以后，原有的接口文档容易过时。维护人员可以从实际被调用的接口入手，了解请求里有哪些参数，把观察结果与已有清单对照。",
    ],
    [
        "ndr-ng",
        "NDR-NG",
        "入侵检测",
        "收到入侵提醒后，到哪里看发生了什么？",
        "从网络通信的副本中发现入侵迹象，通知负责人员，并提供触发告警的通信记录供调查。",
        "值班人员可以从一条入侵告警查回相关通信，核对发生时间和证据，再决定由谁跟进。业务连接仍沿原有网络传输。",
    ],
    [
        "vpn-detect",
        "VPN 检测与阻断设备",
        "网络连接",
        "哪些设备正在使用 VPN？",
        "查看设备连接的远端服务和历史活动，区分获准使用的连接与需要复核的活动。",
        "远程办公和合作方接入都可能使用 VPN。管理员可以对照已批准的使用范围，看看哪台设备连到了哪里，再复核其他连接。",
    ],
    [
        "vpp-segw",
        "VPP 企业出口安全网关",
        "网络访问",
        "企业连接互联网时，哪些访问可以通过？",
        "管理员可以在企业互联网出口设置访问规则，查看生效情况，并追溯规则的变更记录。",
        "团队要调整上网规则时，可以先在后台查看修改内容，发布后核对结果。出现访问问题时，历史记录有助于查清当时采用了哪一版规则。",
    ],
    [
        "nsm",
        "网络会话监控器（NSM）",
        "主机防护",
        "服务器还来不及更新时，怎样临时保护网站？",
        "在 Linux 服务器安装软件补丁前，为指定服务临时拦截特定风险请求。首个支持场景是 Nginx 网站服务。",
        "正式补丁需要安排维护窗口时，运维人员可先在获准的网站服务上启用有时限的临时防护，查看实际处理结果和仍需关注的情况。",
    ],
];

/** 仅补充缺失网址，重复执行或已有同名产品时保留作者的内容；调用方控制事务。 */
export async function addIntroductions(tx: Prisma.TransactionClient) {
    let added = 0;
    for (const [sort, [slug, name, category, tagline, summary, scenario]] of introductions.entries()) {
        if (await tx.product.findUnique({ where: { slug }, select: { id: true } })) continue;
        await tx.product.create({
            data: {
                slug,
                name,
                category,
                tagline,
                summary,
                sort,
                published: false,
                featured: true,
                version: "",
                status: "",
                description: "## 使用场景\n\n" + scenario,
            },
        });
        added++;
    }
    return added;
}
