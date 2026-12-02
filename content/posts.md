<!-- section: post:vpp-afxdp-vs-dpdk -->
做流量采集的人迟早会遇到这个选择题：VPP 已经跑得很稳了，但新机器上不想再折腾 `vfio-pci` 绑定、不想让内核彻底看不到网卡——这时候 AF_XDP 插件看起来是个优雅的答案。它真的能替代 DPDK 吗？我把同一套 NDR 采集程序在两种模式下各跑了两周，结论比预期复杂。

## 测试环境

```text
CPU      : 2 × Xeon Gold 6338N (32C/64T，测试时关闭超线程)
内存     : 256 GB DDR4-3200，2 MB 大页 16384 个
网卡     : Intel E810-XXVDA2 ×2 (25G)
系统     : Ubuntu 22.04, kernel 5.15.0-119
VPP      : 24.06-release
流量     : TRex 23.03，双向 25G 线速，IMIX 与固定包长分别测
```

VPP 侧配置统一为 8 个 worker、每个 worker 独占一个物理核，`buffers-per-numa 262144`。

## AF_XDP 的三种模式要先选对

这一步如果选错，后面的数据全是废的。

| 模式 | 说明 | 相对 DPDK |
| --- | --- | --- |
| `auto`（默认） | VPP 自己判断能否零拷贝 | 取决于驱动 |
| `copy` | 内核把包拷进 UMEM | 慢 40%+ |
| `zero-copy` | 网卡 DMA 直接写 UMEM | 接近 DPDK |

`auto` 在 E810 上会走 zero-copy，但在某些虚拟化环境（virtio）里会静默退化成 copy，而且 VPP 不一定在日志里提示。**一定要显式指定**：

```text
af-xdp {
  interface enp59s0f0 {
    mode zero-copy
    num-rx-queues 8
    num-tx-queues 8
  }
}
```

## 吞吐结果

固定包长，双向线速打入，统计 VPP `show hardware-interfaces` 的 rx/tx rate 与丢包。

| 包长 | DPDK | AF_XDP zero-copy | AF_XDP copy |
| --- | --- | --- | --- |
| 64 B | 22.6 Mpps | 18.2 Mpps (-19%) | 9.7 Mpps (-57%) |
| 128 B | 21.9 Mpps | 17.6 Mpps (-20%) | 9.2 Mpps (-58%) |
| 512 B | 9.4 Gbps | 9.1 Gbps (-3%) | 7.8 Gbps (-17%) |
| 1024 B | 18.4 Gbps | 18.3 Gbps (-0.5%) | 16.1 Gbps (-12%) |
| 1518 B | 24.1 Gbps | 24.1 Gbps (0%) | 22.4 Gbps (-7%) |

规律很清楚：**包越小，AF_XDP 的劣势越明显**。大包场景两者都是线速，差距可以忽略。

延迟方面反而是 AF_XDP 略优——zero-copy 模式下省掉了 DPDK 的 mempool 跨 NUMA 访问，P99 从 14 μs 降到 12 μs。这个差异在小包高频场景下会被 CPU 争抢掩盖，不必太在意。

## 为什么小包差 20%

抓 perf 看下来，差距主要来自三处：

1. **每包一次 `xsk_ring_prod` 的尾指针更新**。DPDK 是批处理描述符，AF_XDP 的 UMEM fill/completion ring 需要更频繁的同步，开销摊到 64B 包上就非常显著；
2. **缺少硬件时间戳与 RSS 重定向的精细控制**。DPDK 可以直接把特定流哈希到指定队列，AF_XDP 依赖 `XDP_REDIRECT` 的 `xskmap`，路径上多一层 BPF 程序执行（约 60–90 ns/包）；
3. **内存模型不同**。DPDK 的 mbuf 是预分配固定池，AF_XDP 需要维护 UMEM 的 fill ring，回收不及时就会 `rx_dropped` 上升。

用 `ethtool -S` 能看到最直接的证据：

```bash
ethtool -S enp59s0f0 | grep -E "xsk|rx_dropped"
# rx_xsk_buff_alloc_err: 0
# rx_xsk_ring_full: 18422        <-- UMEM 回收跟不上
```

把 `num-rx-queues` 从 8 提到 12，`rx_xsk_ring_full` 降到 0，小包吞吐回到 20.1 Mpps。**AF_XDP 对队列数的敏感度远高于 DPDK**，这是调优时第一个该动的旋钮。

## 什么时候选哪个

我的结论是：

- **分支节点 / 边缘盒子 / PoC**：用 AF_XDP。不用绑驱动、`tcpdump` 还能用、运维交接成本低，损失 20% 小包性能完全可以接受；
- **核心 25G/100G 采集**：用 DPDK。小包性能是硬指标，而且核心节点通常有专人维护；
- **虚拟化 / 云上**：AF_XDP（copy 模式）也比纯 `AF_PACKET` 好得多，但别指望线速；
- **需要同时给本机应用供流**：AF_XDP。DPDK 独占网卡后，本机协议栈就看不到这块卡了。

## 几个容易踩的坑

**队列必须和 CPU 对齐。** AF_XDP 的 queue 与 VPP worker 是 1:1 绑定的，如果 `num-rx-queues` 大于 worker 数，多出来的队列会静默丢包，日志里什么都没有。

**MTU 要设对。** AF_XDP 的 frame size 决定了单帧能放多少字节，MTU 1500 + VLAN 标签时如果 frame 按 2048 分配，会遇到跨帧问题。稳妥做法：

```text
af-xdp { interface enp59s0f0 { frame-size 4096 } }
```

**中断亲和性别交给 irqbalance。** 用 AF_XDP 时网卡中断仍然存在（用于唤醒 poll），`irqbalance` 会把它们挪到 worker 所在的隔离核上，直接把吞吐打下来。手工绑到 0-3 号系统核。

**校验和卸载要对齐。** 两种模式下 VPP 对 checksum offload 的处理不同，AF_XDP 拿到的包在 `ip4-checksum` 节点前状态可能不一致。如果发现下游节点报 `bad checksum`，先关掉网卡的 `tx-checksum-ip-generic` 再对比。

## 最后

AF_XDP 不是 DPDK 的替代品，它是用 20% 的峰值性能换取可运维性。这个交易在大多数场景是划算的——毕竟真正让采集系统不可用的，往往不是少那 4 Mpps，而是某天网卡绑定失败导致整机断网。

<!-- section: post:ebpf-api-observability -->
用 eBPF 做 API 观测，演示 demo 十分钟就能跑通，进生产要过三道坎。这篇记录我们做 APIGuard 时踩的三个坑，以及最后怎么绕过去的。

## 坑一：`tcp_sendmsg` 拿到的不一定是完整请求

最直觉的写法是 kprobe `tcp_sendmsg`，从 `msghdr` 里把 `iovec` 拷出来。问题在于：

```c
// 想当然的写法
struct msghdr *msg = (struct msghdr *)PT_REGS_PARM2(ctx);
struct iovec *iov = msg->msg_iter.iov;
// iov 可能是零散的，而且此时还不知道是不是 HTTP
```

`sendmsg` 是 TCP 层的，它看到的是字节流，不是"一个 HTTP 请求"。一次 HTTP 请求可能被拆成多个 `sendmsg`（比如 header 和 body 分开写），多个请求也可能被一次 `writev` 合并。更要命的是，gRPC 这类会先把消息写进用户态缓冲，再一次性 flush。

**解法**：不要在这一层做协议解析，只做**字节流采集 + socket cookie 关联**，把重组逻辑上移到用户态。eBPF 只负责：

```c
struct event {
  __u64 ts;
  __u64 sock_cookie;
  __u32 pid;
  __u32 len;
  __u8  dir;      // 0=out 1=in
  __u8  data[512]; // 只采样前 512 字节
};
```

用户态按 `sock_cookie` 建流，用状态机判断 header 是否完整（找到 `\r\n\r\n` 或 HTTP/2 的 HEADERS 帧边界）。采样 512 字节的好处是足够覆盖 99% 的请求行与头部，同时把 ringbuf 压力降了一个数量级。

代价是**大 body 的字段级检测做不了**。我们最后接受这个限制，把敏感数据检测改成"响应头 + 前 512 字节"的启发式。

## 坑二：HTTP/2 让"连接"和"请求"解耦了

HTTP/1.1 下一个连接同一时刻只有一个请求，用连接做 key 完全够用。HTTP/2 引入多路复用之后，同一个 TCP 连接上可以并行几十个流，`stream_id` 才是请求的身份。

如果还用连接做 key，会出现：

- 路径和响应错配（A 请求的 200 被记到 B 请求上）；
- 延迟计算完全失真（因为分不清是哪个流的首字节）。

**解法**：解析 HTTP/2 帧头，维护 `(sock_cookie, stream_id)` 到请求的映射。

```c
// HTTP/2 帧头 9 字节
// +-----------------------------------------------+
// | Length (24) | Type (8) | Flags (8) | R+StreamID (32) |
// +-----------------------------------------------+
```

`HEADERS` 帧（type=0x1）带 `END_HEADERS` 才有 `:path`；`DATA` 帧（type=0x0）累加响应体；`RST_STREAM` 要主动清理映射，否则内存会缓慢泄漏——我们第一版就是忘了清 RST，压测 6 小时后 agent 吃了 8 GB 内存。

## 坑三：Go 服务拿不到"逻辑连接"

Go 的 `net.Conn` 是接口，底层可能是 `*net.TCPConn`，也可能被 TLS 包了一层。在 kprobe 里只能看到 `sock` 指针，而 Go runtime 的 fd 和 socket 之间还隔着一层 netpoller。

一开始我们试着 hook `net.(*TCPConn).Write`，但 Go 的函数符号在不同版本间会变，而且内联之后 uprobe 直接挂不上。

**解法**：用 socket cookie 作为唯一标识，从 `sock` 反查：

```c
static __always_inline __u64 get_sock_cookie(struct sock *sk)
{
    __u64 cookie = 0;
    bpf_probe_read_kernel(&cookie, sizeof(cookie),
                          (void *)sk + offsetof(struct sock, sk_cookie));
    return cookie;
}
```

`sock` 结构体的偏移在不同内核版本会变，用 `BPF_CORE_READ` 配合 CO-RE 更稳：

```c
__u64 cookie = BPF_CORE_READ(sk, sk_cookie);
```

这样无论 Go 怎么内联、怎么封装，只要最终走 TCP，cookie 就能对上。副作用是：走 Unix socket 的内部调用看不到，走 TLS 的内容是密文——后者只能靠 uprobe `SSL_write` 拿明文，或者干脆放弃。

## 还剩下什么

绕过这三个坑之后，能拿到的数据其实很朴素：`(sock_cookie, pid, 方向, 字节流)`。真正的价值在用户态——HTTP 解析、OpenAPI 比对、行为基线都在那里做。

我的经验是：**eBPF 负责"可靠地拿到字节"，用户态负责"理解字节"**。反过来做，会陷入无穷无尽的内核态解析和版本兼容地狱。

顺带说一句性能：只采 512 字节 + ringbuf 批量消费，8 核机器上 20k QPS 的额外 CPU 开销约 2.5%，p99 延迟增加 40 μs。这个成本换来的可见性，比任何 SDK 埋点方案都便宜。

<!-- section: post:ja4-fingerprint-in-practice -->
JA3 用了快十年，问题也攒了快十年。TLS 1.3 普及之后，JA3 的区分度肉眼可见地下降，于是 FoxIO 提出了 JA4。这篇文章讲我们怎么在 NDR 里落地 JA4，以及为什么最后是 JA4 和 JA4S 一起用。

## JA3 为什么不够了

JA3 的本质是 `TLSVersion,Ciphers,Extensions,EllipticCurves,ECPointFormats` 五段做 MD5。三个硬伤：

1. **GREASE 值污染**。Chrome 会随机插入 GREASE 值（`0x0a0a`、`0x1a1a`…），同一台机器每次握手的 JA3 都可能不同；
2. **扩展顺序敏感**。客户端换个库版本，扩展顺序变了，JA3 就变了，即使行为特征完全一致；
3. **不分方向**。客户端和服务端指纹混在一个格式里，处理起来要额外判断。

实际效果：在一个 5 万台终端的企业网里，JA3 去重后有 3.8 万个不同值，其中约 40% 是同一个客户端的抖动——指纹库根本没法维护。

## JA4 怎么改的

JA4 格式是 `a_b_c`：

```text
t13d1516h2_8daaf6152771_b186095e22b6
```

| 片段 | 取值 | 含义 |
| --- | --- | --- |
| `t` | `t` | 协议类型，t = TCP |
| `13` | `13` | 最高 TLS 版本（13 = TLS 1.3） |
| `d` | `d` / `i` | 是否携带 SNI（d = domain，i = IP） |
| `15` | `15` | 客户端提供的密码套件数量 |
| `16` | `16` | 扩展数量 |
| `h2` | `h2` | ALPN 首尾字符 |
| `8daaf6152771` | 12 位 hex | 密码套件排序后的截断 hash |
| `b186095e22b6` | 12 位 hex | 扩展与签名算法排序后的截断 hash |

关键改进：

- **GREASE 全部剔除**，同一客户端不再抖动；
- **扩展按固定顺序排列后再 hash**，消除顺序敏感；
- **区分方向**（`d`=domain 有 SNI / `i`=IP 无 SNI）；
- **版本用字母位**表示（`13` = TLS1.3），可读性更好。

实测同一批 5 万台终端，JA4 去重后只剩 1.1 万个值，其中 Top 200 覆盖了 92% 的连接。这个量级才是一个指纹库能维护的规模。

## 落地实现

在 VPP 的解析节点里，TLS ClientHello 只经过一次，顺手把 JA4 算出来几乎零成本：

```c
/* 伪代码：ClientHello 解析后 */
u16 ciphers[128];
u8  exts[64];
int nc = 0, ne = 0;

for (each cipher) if (!is_grease(c)) ciphers[nc++] = c;
for (each ext)    if (!is_grease(e)) exts[ne++]    = e;

/* 扩展排序：GREASE 之后按类型升序 */
qsort(exts, ne, 1, cmp_u8);

char buf[512];
int n = snprintf(buf, sizeof(buf), "%s%c%02d%02d%c%c_",
                 tls_version_letter,       /* t13 */
                 sni_present ? 'd' : 'i',
                 min(nc, 99), min(ne, 99),
                 alpn_first, alpn_last);

/* 密码套件部分：排序后 hex 拼接，取前 12 字节 hash */
...

ja4 = sha256_trunc12(ext_part);
```

性能开销：单连接约 1.4 μs（含两次 hash），相比整个 TLS 解析链路（约 9 μs）可以忽略。

## JA4S：服务端指纹

只有客户端指纹的话，"这是什么软件"能判断，"对面是不是恶意的"判断不了。JA4S 是服务端指纹，配合使用效果更好：

| 场景 | 判据 |
| --- | --- |
| 非标准端口上的 HTTPS 服务 | JA4S 匹配 nginx 默认指纹 → 疑似运维私搭服务 |
| C2 服务器伪装 | JA4S 指纹与声称的 CDN 不符 |
| 中间人代理 | 同一目的 IP 出现两种 JA4S，且证书链异常 |
| 扫描器识别 | JA4 为 `t13i...`（无 SNI）+ JA4S 为 `t13s...` 且会话极短 |

我们维护了两张表：`ja4_client`（约 1.1 万条，标注软件家族）和 `ja4_server`（约 3 千条，标注服务类型）。每天从现网流量里做一次聚类，新增的指纹进人工审核队列。

## 误报治理

上线第一个月，JA4 相关告警的误报率是 34%。三个主要原因：

**一是客户端版本迭代。** 浏览器每六周一个大版本，JA4 会变。我们的做法是**只对"未收录"的指纹告警**，而不是对"匹配到恶意"告警——新指纹先观察，人工标注后再决定。

**二是 TLS 中间盒。** 企业出口的 SSL 解密设备会让所有流量呈现同一个 JA4S。这个必须在接入时就识别出来并打标，否则整个指纹体系失效。

**三是采样偏差。** 长连接（比如 MQTT over TLS）只在建立时有一次握手，如果采集节点重启，这段时间的指纹就丢了。统计时要按"连接数"而不是"包数"加权。

## 一点经验

指纹类检测的共同规律：**价值不在单条指纹，在指纹的变化**。一个终端今天用 Chrome 的 JA4，明天换成 curl 的 JA4，同时 User-Agent 还写着 Chrome——这才是值得告警的事。

所以我们最终的检测逻辑不是"匹配黑名单"，而是"画像一致性校验"：

```text
UA 声明 Chrome/120  →  期望 JA4 ∈ Chrome 家族集合
                    →  期望 ALPN 包含 h2
                    →  期望支持 TLS1.3
任一不符 → 一致性打分下降 → 低于阈值告警
```

这套逻辑把误报率压到了 6%，同时抓到了几个用 `curl` 伪装的自动化爬虫。

<!-- section: post:clickhouse-ndr-metadata -->
NDR 的元数据量和普通业务日志不是一个量级：25G 链路满负荷时，一天大约产生 40 亿条流记录。用 Elasticsearch 存过一版，三天就撑不住了——不是因为写不进去，是因为查询会把集群拖死。换成 ClickHouse 之后，同样硬件能存 90 天，查询还更快。

这篇记录表设计上的几个决定。

## 表结构

```sql
CREATE TABLE xflow.flows
(
    ts            DateTime CODEC(DoubleDelta, ZSTD(1)),
    ts_end        DateTime CODEC(DoubleDelta, ZSTD(1)),
    src_ip        IPv4,
    dst_ip        IPv4,
    src_port      UInt16,
    dst_port      UInt16,
    proto         UInt8,
    app_proto     LowCardinality(String),
    bytes_in      UInt64 CODEC(T64, ZSTD(1)),
    bytes_out     UInt64 CODEC(T64, ZSTD(1)),
    pkts_in       UInt32,
    pkts_out      UInt32,
    duration_ms   UInt32,
    tcp_flags     UInt16,
    ja4           FixedString(36),
    sni           String CODEC(ZSTD(3)),
    asset_id      UInt32,
    sensor_id     UInt16,
    verdict       Enum8('benign' = 0, 'suspect' = 1, 'malicious' = 2)
)
ENGINE = ReplicatedMergeTree('/clickhouse/tables/{shard}/flows', '{replica}')
PARTITION BY toDate(ts)
ORDER BY (toStartOfHour(ts), src_ip, dst_ip, dst_port)
TTL ts + INTERVAL 90 DAY DELETE
SETTINGS index_granularity = 8192;
```

几个关键选择：

**`ORDER BY` 的第一列是 `toStartOfHour(ts)` 而不是 `ts`。** 这看起来反直觉，但流查询几乎总是带时间范围，按小时粒度做前缀能让稀疏索引跳过大量 granule。直接用 `ts` 会导致同一小时的数据分散在太多 granule 里，扫描放大 5–8 倍。

**`LowCardinality(String)` 给 `app_proto`。** 协议种类只有几百个，字典编码后这一列从 18 字节/行降到 2 字节。

**`T64` 给字节数。** 流量字节数是典型的"大值少、小值多"，T64 的差分编码在这里效果极好，实测这一列压缩比从 6.2x 提升到 11.4x。

**`FixedString(36)` 给 JA4。** JA4 是定长 36 字符（`t13d1516h2_..._...`），用 FixedString 省掉长度前缀，且可以直接做前缀匹配。

## 写入：批量是生命线

ClickHouse 最怕小批量写入——每秒几百个 part，后台合并永远追不上，最后 `Too many parts` 直接拒写。

我们的写入路径：

```text
采集节点 → Kafka (topic: flows, 12 partitions)
         → ClickHouse Kafka Engine (每 500ms 或 50 万行 flush)
         → flows_buffer (Buffer 引擎)
         → flows (MergeTree)
```

```sql
CREATE TABLE xflow.flows_queue AS xflow.flows
ENGINE = Kafka
SETTINGS kafka_broker_list = 'kafka-01:9092',
         kafka_topic_list = 'flows',
         kafka_group_name = 'ch-flows',
         kafka_format = 'JSONEachRow',
         kafka_num_consumers = 6,
         kafka_max_block_size = 500000;

CREATE MATERIALIZED VIEW xflow.flows_mv TO xflow.flows AS
SELECT * FROM xflow.flows_queue;
```

注意 `kafka_max_block_size`：默认值是 65536，对 40 亿/天来说太小了。设成 50 万后，每天生成的 part 数量从 6 万降到 1 千以内。

## 聚合用物化视图，不要实时算

控制台的"流量趋势"、"Top 会话"这类图表，如果每次都扫原始表，一个 24 小时查询要 8 秒以上。用 `AggregatingMergeTree` 预聚合：

```sql
CREATE MATERIALIZED VIEW xflow.flows_1m
ENGINE = AggregatingMergeTree()
PARTITION BY toDate(bucket)
ORDER BY (bucket, src_ip)
AS SELECT
    toStartOfMinute(ts)                AS bucket,
    src_ip,
    countState()                       AS flows,
    sumState(bytes_in + bytes_out)     AS bytes,
    uniqState(dst_port)                AS dst_ports
FROM xflow.flows
GROUP BY bucket, src_ip;
```

查询时用 `-Merge` 组合子：

```sql
SELECT bucket, countMerge(flows) AS f, sumMerge(bytes) AS b
FROM xflow.flows_1m
WHERE bucket >= now() - INTERVAL 6 HOUR
  AND src_ip = toIPv4('10.10.3.9')
GROUP BY bucket ORDER BY bucket;
```

这个查询 6 小时窗口约 40 ms，比扫原始表快 200 倍。

## 反模式

**别在高基数字段上做 `GROUP BY`。** `GROUP BY sni` 在一个企业网里能有 20 万个值，ClickHouse 会直接 OOM。要么预聚合，要么加 `LIMIT`，要么用 `uniq()` 近似。

**别用 `SELECT *`。** 列式存储的优势就是只读需要的列，`SELECT *` 会把 18 个列全解压一遍。

**别把 PCAP 存进 ClickHouse。** 我们试过 `String` 列存 payload 切片，单表 3 天涨到 12 TB。PCAP 应该进对象存储，ClickHouse 只存指针（flow_id + offset）。

**分区不要按天切太细。** 90 天 = 90 个分区没问题，但如果按小时分区，就是 2160 个分区，元数据开销会拖慢所有查询。分区粒度控制在 `分区数 < 1000`。

## 实际效果

| 指标 | Elasticsearch | ClickHouse |
| --- | --- | --- |
| 单日写入 | 40 亿条 / 6.2 TB | 40 亿条 / 480 GB |
| 90 天存储 | 需要 120 节点 | 3 节点 × 8 TB |
| 24h 聚合查询 | 12 s | 0.4 s |
| 单 IP 溯源查询 | 3.8 s | 0.09 s |

压缩比是最大的惊喜：18:1。原因很简单，流数据的时间戳、IP 段、端口都有极强的局部性，列存 + 差分编码正好吃这个红利。

<!-- section: post:vpp-custom-graph-node -->
VPP 的 graph 架构很适合做流处理：每个 node 只管"从上一跳拿 buffer，处理，扔给下一跳"，没有锁、没有调度器、没有上下文切换。但第一次写自定义 node 的时候，我被 buffer 的生命周期坑了整整两天。

这篇把流程和坑一次讲清楚。

## 一个最小的 node

目标：统计每个 worker 处理过的 IPv4 包数量，每 10 秒打印一次。

```c
#include <vnet/vnet.h>
#include <vnet/plugin/plugin.h>

typedef struct {
  u32 sw_if_index;
  u16 next_index;        /* 下一跳节点索引，由 feature 框架设置 */
  u16 error_index;       /* 错误码索引 */
} count_main_t;

static count_main_t count_main;

/* 1. 处理函数 */
static uword
count_node_fn (vlib_main_t *vm,
               vlib_node_runtime_t *node,
               vlib_frame_t *frame)
{
  u32 n_left_from = frame->n_vectors;
  u32 *from = vlib_frame_vector_args (frame);

  while (n_left_from > 0)
    {
      u32 next_index = 0;
      u32 n_left_to_next;
      vlib_buffer_t *bufs[VLIB_FRAME_SIZE];
      u32 *to_next;

      /* 2. 申请下一帧，拿可写指针 */
      vlib_get_next_frame (vm, node, next_index,
                           to_next, n_left_to_next);

      while (n_left_from > 0 && n_left_to_next > 0)
        {
          u32 bi0 = from[0];
          vlib_buffer_t *b0 = vlib_get_buffer (vm, bi0);

          /* 这里做实际的事：本 node 只计数 */
          count_packet (vm, b0);

          /* 3. 交给下一跳 */
          to_next[0] = bi0;
          from += 1;
          to_next += 1;
          n_left_from -= 1;
          n_left_to_next -= 1;
        }

      /* 4. 提交这一帧 */
      vlib_put_next_frame (vm, node, next_index, n_left_to_next);
    }

  return frame->n_vectors;
}
```

四个步骤不能颠倒：**取 buffer → 处理 → 放入 next frame → 提交**。`vlib_get_next_frame` 和 `vlib_put_next_frame` 必须成对，否则会出现"帧泄漏"——表现为内存缓慢上涨，`show memory` 里能看到 `frame` 池一直增长。

## 注册节点

```c
/* 5. 声明节点 */
VLIB_REGISTER_NODE (count_node) = {
  .function = count_node_fn,
  .name = "xflow-count",
  .vector_size = sizeof (u32),

  .format_trace = format_count_trace,
  .type = VLIB_NODE_TYPE_INTERNAL,

  .n_errors = ARRAY_LEN(count_error_strings),
  .error_strings = count_error_strings,

  .n_next_nodes = 1,
  .next_nodes = {
    [0] = "ip4-lookup",     /* 默认下一跳 */
  },
};
```

`next_nodes` 里的名字必须已经注册，否则 VPP 启动时会报 `unknown next node` 然后 panic。调试时用 `show node` 确认自己的节点在 graph 里。

## 插入到 graph 的正确位置

注册只是"存在"，要真正被调用必须插到 feature arc 里：

```c
/* 注册为 ip4-unicast 的 feature */
VNET_FEATURE_INIT (xflow_count_feature, static) = {
  .arc_name = "ip4-unicast",
  .node_name = "xflow-count",
  .runs_before = VNET_FEATURES ("ip4-lookup"),
};
```

然后用 CLI 打开：

```bash
vpp# set interface feature GigabitEthernet0/8/0 xflow-count arc ip4-unicast
```

这里有个陷阱：`runs_before` 只是个软约束，如果多个插件抢同一个位置，顺序取决于插件加载顺序。需要精确顺序时，用 `vnet_feature_enable_disable` 配合明确的 `runs_after`。

## 改包：`vlib_buffer_advance` 的坑

如果 node 要剥掉一层头（比如解析隧道），必须：

```c
vlib_buffer_advance (b0, tunnel_header_bytes);
```

这一步只调整 `current_data` 指针，**不会**改变 `b0->current_length` 之外的东西。常见错误是既改了指针又改了 length，导致后续节点 `ip4-lookup` 读到越界内存，表现为随机丢包或直接 crash。

而且 `advance` 之后，之前保存的 `vlib_buffer_t*` 引用在 `vlib_validate_buffer_enqueue_x1` 里可能失效，因为 buffer 可能被复制到另一个 NUMA 节点。安全写法是**每次用 `bi` 重新取**：

```c
vlib_buffer_t *b0 = vlib_get_buffer (vm, bi0);
```

## 不要做这些事

**不要在 node 里阻塞。** 包括 `malloc`、文件 IO、加锁、`sleep`、DNS 查询。VPP 的 worker 是轮询模式，一个 node 阻塞 1 ms，整条链路就丢 1 ms 的包。

**不要在 node 里调用 `printf`。** 用 `vlib_cli_output` 或者写入 ring buffer 由主线程打印。压测时 `printf` 是灾难——stdout 锁会让所有 worker 排队。

**不要跨 worker 共享可变状态。** 每个 worker 有自己的 `vlib_main_t`，`static` 变量是多线程共享的。计数器用 per-worker 的 `vlib_simple_counter_main_t`，读的时候 `vlib_get_simple_counter` 汇总。

**注意 buffer 的 `flags`。** 如果 node 修改了包内容，要清掉 `VNET_BUFFER_F_OFFLOAD_*` 相关的标记，否则硬件卸载会基于错误的旧信息做校验和计算，抓包看到的就是校验和错误的包。

## 调试手段

```bash
# 看节点统计
vpp# show node counters

# 开 trace，看单个包经过的每个节点
vpp# trace add af-packet-input 50
vpp# show trace

# 看 graph 结构
vpp# show vlib graph
```

`trace` 是最好用的工具：它会把每个节点对包做了什么、buffer 的 offset 变化都打出来，比加日志快一百倍。唯一注意是**开 trace 会让性能下降 10 倍以上**，只在复现单包问题时用，测性能前务必 `clear trace`。

## 一点体会

VPP 的 node 模型本质上是"手写的流水线"，性能来自极致的可预测性——没有分支预测失败的调度器，没有不确定的内存分配。代价是所有资源管理都要自己来。

写完第一个 node 大概需要两天，第二个只要两小时。真正的门槛不是 API，而是理解 buffer 在整条 graph 里只有一个副本这个前提——一旦需要复制或者持有跨节点的引用，就必须想清楚生命周期。

<!-- section: post:ndr-asset-fingerprint -->
NDR 的告警如果只写"10.10.3.9 在扫描 445 端口"，运维看一眼就关了。但如果写"研发部王工的 Windows 11 笔记本（曾连接 3 个域控）在扫描财务服务器的 445 端口"，处理优先级完全不同。

资产画像不是锦上添花，它是把告警变成"可行动信息"的关键。这篇讲我们怎么用一个 20 万条的指纹库做到这件事。

## 数据从哪来

资产识别不能只靠端口扫描，主动扫描在生产环境是禁忌。我们用被动信号：

| 信号 | 来源 | 能推断什么 |
| --- | --- | --- |
| DHCP Option 55 | 广播流量 | 操作系统家族（指纹序列） |
| User-Agent | HTTP 流量 | 浏览器、客户端软件、版本 |
| JA4 / JA4S | TLS 握手 | 客户端/服务端软件栈 |
| SMB Negotiate | 445 流量 | Windows 版本、域信息 |
| mDNS / SSDP | 组播 | 设备型号（打印机、摄像头、电视） |
| TCP 时钟指纹 | 所有 TCP 流量 | 操作系统内核（物理机/虚拟机） |
| 端口组合 | 连接行为 | 服务角色 |

单一信号都不够可靠：DHCP 指纹能识别 Windows 11 但分不清是台式还是笔记本；JA4 能识别 Chrome 但同一版本 Windows/Mac 都一样。**必须多信号融合。**

## 融合策略：加权投票 + 冲突检测

每类信号给出一个候选项和置信度，最后加权求和：

```text
score(candidate) = Σ (weight_signal × confidence_signal)

weight:
  DHCP Option 55   : 0.35
  SMB Negotiate    : 0.30
  TCP 时钟指纹     : 0.20
  JA4              : 0.10
  User-Agent       : 0.05
```

权重不是拍脑袋来的，是用 3000 台已知资产做标注、跑网格搜索得到的。Windows 环境 DHCP 指纹最可靠（因为 DHCP 请求必经），所以权重最高；但在纯静态 IP 的数据中心里，DHCP 信号缺失，权重要动态归一化。

冲突检测比投票更重要。典型冲突：

- DHCP 说 Windows 11，JA4 说 curl → 大概率是开发机跑了脚本，**标记为"疑似自动化"**；
- SMB 说 Windows Server 2019，但 TCP 时钟指纹显示是 KVM 虚拟机 → **标记为虚拟化环境**；
- 同一 IP 一小时内有 3 种操作系统指纹 → **NAT 网关或代理**，不应该当作单一资产。

第三条尤其重要。我们早期把一台 NAT 出口设备识别成了 47 台不同的机器，导致资产总数虚高、告警重复。后来加了"多指纹冲突 → 判定为网关"的规则，问题解决。

## 指纹库的工程化

20 万条记录的库，直接线性匹配是不现实的（每流一次匹配 × 每秒百万流 = 灾难）。我们的做法是**分层索引**：

```text
第一层：精确 hash（DHCP 指纹、JA4、SMB 摘要）→ O(1) 命中，覆盖 78%
第二层：前缀树（User-Agent 版本号）         → O(len)，覆盖 15%
第三层：规则引擎（端口组合 + 时钟指纹）      → 兜底，覆盖 7%
```

前两层能覆盖 93% 的流量，延迟可以忽略。第三层才走完整的规则匹配，但只对"前两层未命中"的流做，实际 QPS 很低。

库的更新是个持续过程：

```bash
# 每天从现网抽取未命中的指纹，聚类后进人工审核队列
xflow-cli asset unknown --since 24h --cluster --min-count 50 > candidates.csv

# 审核后合并
xflow-cli asset import candidates.csv --reviewed --tag auto-promoted
```

我们有个硬规矩：**新指纹必须先在"观察模式"跑 7 天**，确认它能稳定匹配到已知资产，才允许参与告警判定。跳过这一步的后果是，一个新加的指纹把 800 台设备错标成"未知 IoT"，值班同学半夜被叫起来。

## 暴露面评分

资产画像的最终用途是给告警排优先级。我们用一个简单的可解释公式：

```text
risk = 0.35 × 资产重要性
     + 0.25 × 暴露程度（是否可从公网访问）
     + 0.20 × 漏洞历史（近 90 天告警数）
     + 0.10 × 业务角色（数据库/域控 +分）
     + 0.10 × 数据敏感度
```

每项 0–100 分，加权后归一。这个公式不完美，但好处是**每个分项都能解释**——值班同学看到"这台机器风险 87 分"时，能立刻知道是因为它是可从公网访问的域控，而不是一个黑盒模型的输出。

## 效果

上线前后对比（同一套检测规则）：

| 指标 | 无资产画像 | 有资产画像 |
| --- | --- | --- |
| 日均告警 | 4,200 | 1,900 |
| 高危告警中真实事件占比 | 12% | 41% |
| 平均处置时长 | 47 min | 18 min |
| 值班误报投诉 | 每周 6 次 | 每周 1 次 |

告警总量降了一半多，不是因为检测变弱了，而是因为**同类告警被合并了**——同一台机器、同一个攻击链的 20 条告警被聚合为 1 条事件。

## 一句总结

资产画像的本质是把"IP"还原成"谁在用、用来干什么"。这件事没有银弹，只能靠多源信号融合 + 长期维护指纹库。但只要做到了，检测系统的可用性会有质的变化。
