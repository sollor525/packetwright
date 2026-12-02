<!-- section: overview -->
## 设计目标

做 NDR 的第一驱动力很朴素：**在真实链路上把包完整地看一遍，并且事后还能回看。**

大多数开源 IDS 在实验室 1G 环境下表现良好，一旦进入 10G/25G 生产链路就会遇到三个问题：抓包丢包导致取证链断裂、协议解析只覆盖 HTTP/DNS 等常见流量、告警无法回溯到原始 PCAP。XFlow 的设计目标就是围绕这三点做工程化取舍：

- **线速不丢包**：数据面基于 VPP，配合 DPDK 或 AF_XDP 两种接入方式，单机 25G×2 双向线速；
- **协议可扩展**：协议识别做成 graph node 插件，新增协议只写一个 `.c` 文件，不动机器；
- **可回溯**：元数据进 ClickHouse，原始包按环形缓冲落盘，告警直接关联到 PCAP 切片；
- **可编排**：检测规则、富化逻辑、外发动作都可以用 Lua 脚本挂载，不用重新编译。

## 整体架构

```text
[采集层]  VPP / DPDK / AF_XDP · 多队列 RSS · 无锁并行
    ↓  流元数据 + PCAP 环形缓冲（按流切片）
[解析层]  200+ 协议识别 / 会话重组 / TLS 指纹（SNI · JA4 · 证书链）
    ↓
[检测层]  Hyperscan 规则 + 行为模型 + 情报富化 + Lua 插件
    ↓
[存储层]  ClickHouse（元数据 90 天）+ 对象存储（PCAP 热数据）
    ↓
[呈现层]  Web 控制台 / REST API / Grafana 看板
```

采集层用 `worker` 线程绑定独立网卡队列（RSS），每个 worker 是一个 VPP 线程，走 `device-input → xflow-parse → xflow-detect` 的 graph 路径，节点之间用 `vlib_buffer_t` 的下一节点索引串联，避免任何跨线程锁。

解析层不是"一个协议一个大 if"，而是流状态机表：TCP 流表 + UDP 伪流表，按五元组哈希，超时回收。TLS 的 SNI、JA4、证书链在同一个节点里一次性提取，避免多次遍历 payload。

检测层分两条路径。**规则路径**是 Suricata 兼容规则，编译成 Hyperscan 多模式数据库，在 payload 上做一次扫描；**行为路径**是滑窗统计，比如"同一源 IP 在 30 秒内对 200 个不同目的端口发起 SYN"，这类规则用规则引擎写很别扭，用窗口聚合就很自然。

## 性能参考

实验室环境：2 × Intel E810-XXVDA2 (25G)，Intel Xeon Gold 6338N × 2，VPP 24.06，开启 8 个 worker，关闭超线程。测试流量为混合业务流（HTTP/TLS/DNS/自定义工控协议），规则集 12,800 条。

| 包长 | 单向吞吐 | 丢包率 | CPU（单核占比） |
| --- | --- | --- | --- |
| 64 B | 18.2 Mpps | 0.00% | 96% |
| 512 B | 9.4 Gbps | 0.00% | 71% |
| 1518 B | 24.1 Gbps | 0.00% | 58% |

> 数据来自特定硬件与规则集，不同网卡、驱动版本、规则数量会显著改变结果，仅作容量规划参考。

小包场景是真正的瓶颈：25G 线速 64B 需要约 37 Mpps，单机做不到，实际部署建议按 10–15 Mpps 规划单节点容量，或者用小包分流 + 多节点水平扩展。

## 部署形态

- **单机一体**：采集、分析、存储同机，适合 PoC 与分支节点（16C/64G/2T NVMe 起）；
- **两级架构**：边缘只做采集与轻量检测，中心做关联分析与长期存储；
- **纯旁路**：交换机的镜像口/TAP 接入，不影响业务转发，这是生产环境最常见的做法。

## 已知限制

- 不解密 TLS 1.3（无密钥日志时），只能做到指纹与元数据层面；
- 工控协议深度解析目前覆盖 Modbus、S7comm、DNP3、IEC104，OPC UA 还在做；
- 单流乱序重组窗口固定 64 个包，极端乱序链路会丢片段。

<!-- section: doc:quickstart -->
## 1. 环境要求

| 项目 | 最低配置 | 推荐配置 |
| --- | --- | --- |
| CPU | 8 核 x86_64（支持 AVX2） | 16 核以上，关闭超线程 |
| 内存 | 32 GB | 64 GB+（大页 4 GB×8） |
| 磁盘 | 500 GB SSD | 2 TB NVMe（PCAP 热数据） |
| 网卡 | Intel X710 / E810 / Mellanox CX-5 | E810-XXVDA2（支持 AF_XDP ZC） |
| 系统 | Ubuntu 22.04 / Rocky 9 | Ubuntu 22.04 + 内核 5.15+ |

## 2. 安装

使用离线包安装（内网环境不需要外网）：

```bash
tar -xzf xflow-2.4.1.el9.x86_64.tar.gz -C /opt
cd /opt/xflow
sudo ./install.sh --with-vpp --hugepages 8192
```

安装脚本会完成四件事：写入 VPP 大页配置、安装 systemd 单元、初始化 SQLite 元数据库、生成默认 `xflow.yaml`。

初始化管理员账号：

```bash
xflow-cli user add --name admin --role super --password 'ChangeMe@2026'
```

## 3. 接入第一路流量

### 方式 A：AF_XDP（推荐，无需独占网卡驱动）

```bash
# 确认网卡支持 XDP native 模式
ethtool -i enp3s0f0
ip link set dev enp3s0f0 promisc on

# 绑定队列 0-3 到 XDP socket
xflow-cli capture add \
  --iface enp3s0f0 \
  --mode af_xdp \
  --queues 0-3 \
  --xdp-mode native \
  --bpf-pin /sys/fs/bpf/xflow
```

AF_XDP 的好处是网卡仍然对内核可见，`tcpdump`、`ip` 等工具照常能用；代价是小包吞吐比 DPDK 低 15%–25%。

### 方式 B：DPDK（追求极限性能）

```bash
# 绑定到 vfio-pci，注意这一步之后内核看不到该网卡
dpdk-devbind.py --bind=vfio-pci 0000:3b:00.0

xflow-cli capture add \
  --pci 0000:3b:00.0 \
  --mode dpdk \
  --queues 8
```

对应 VPP 配置由 CLI 自动写入 `/etc/vpp/startup.conf`：

```text
dpdk {
  dev 0000:3b:00.0 {
    num-rx-queues 8
    num-tx-queues 8
  }
  num-mbufs 262144
}
```

## 4. 验证

```bash
xflow-cli status
```

```text
NODE        STATE     RX PPS     DROP     LATENCY
worker-0    running   2.41M      0        12us
worker-1    running   2.38M      0        11us
worker-2    running   2.40M      0        12us
worker-3    running   2.39M      0        11us
```

浏览器打开 `https://<ip>:8443`，默认账号 `admin`，首次登录强制改密。

## 5. 下一步

- 导入规则集：[配置参考](/products/xflow-ndr#doc-config)
- 配置告警外发（Syslog / Kafka / Webhook）
- 把资产段加入扫描范围，等待 15 分钟出第一版资产画像

<!-- section: doc:deploy -->
## 硬件与网络规划

### 网卡选型

| 网卡 | 接入方式 | 25G 小包实测 | 备注 |
| --- | --- | --- | --- |
| Intel E810-XXVDA2 | DPDK / AF_XDP ZC | 22.6 Mpps | 推荐，AF_XDP 零拷贝支持好 |
| Intel X710-DA4 | DPDK / AF_XDP copy | 14.1 Mpps | 性价比高，小包偏弱 |
| Mellanox CX-5 25G | DPDK | 24.8 Mpps | 驱动成熟，AF_XDP 支持一般 |

### 部署拓扑

生产环境建议三级分离，避免采集抖动影响存储：

```text
[镜像口] → [采集节点 ×N] --Kafka--> [分析节点 ×2] --> [存储集群 ClickHouse ×3]
                                        │
                                        └--> [Web / API]
```

采集节点无状态，可以随时横向扩；分析节点做会话关联与告警降噪；ClickHouse 三副本保证元数据不丢。

## 大页与 CPU 绑定

```bash
# 2 MB 大页 8192 个 = 16 GB
echo 8192 > /sys/kernel/mm/hugepages/hugepages-2048kB/nr_hugepages

# 隔离 worker 使用的核，避免调度抖动
GRUB_CMDLINE_LINUX="default_hugepagesz=2M hugepagesz=2M hugepages=8192 \
isolcpus=4-19 nohz_full=4-19 rcu_nocbs=4-19 intel_iommu=on iommu=pt"
```

> `isolcpus` 之后不要把 VPP worker 绑到 0-3 号核，系统中断、软中断都在这几个核上跑，抢 CPU 会直接体现为丢包。

## 高可用

- 采集侧：同一镜像口接两台采集节点，互为备份，用 VRRP 管理一个虚拟管理 IP；
- 分析侧：Kafka 消费组天然支持多实例，`group.id=xflow-analyzer`；
- 存储侧：ClickHouse `ReplicatedMergeTree` + 三节点 ZooKeeper/Keeper；
- 管理面：Web 无状态，前置 Nginx + Keepalived。

## 升级与回滚

```bash
# 灰度：先升级一台采集节点
xflow-cli upgrade --package xflow-2.4.1.tar.gz --node collector-01 --drain

# 观察 30 分钟无丢包、无解析错误后再全量
xflow-cli upgrade --package xflow-2.4.1.tar.gz --all --rolling
```

回滚保留上一版本目录 `/opt/xflow.prev`，`xflow-cli rollback` 可在 40 秒内切回。

<!-- section: doc:config -->
## 配置文件结构

主配置 `/etc/xflow/xflow.yaml`，支持环境变量覆盖（`XFLOW_` 前缀）。

```yaml
capture:
  mode: af_xdp          # af_xdp | dpdk | pcap
  interfaces:
    - name: enp3s0f0
      queues: [0, 1, 2, 3]
      snaplen: 1536
  pcap:
    ring_size_gb: 200
    slice_bytes: 2097152

detect:
  ruleset: /etc/xflow/rules/*.rules
  workers: 8
  hyperscan:
    scratch_size: 65536

storage:
  clickhouse:
    url: http://127.0.0.1:8123
    database: xflow
    batch_rows: 50000

alert:
  sinks:
    - type: kafka
      brokers: ["kafka-01:9092"]
      topic: xflow.alerts
    - type: webhook
      url: https://soar.internal/api/hook
      secret: ${XFLOW_WEBHOOK_SECRET}
```

## 关键参数说明

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `capture.snaplen` | 1536 | 抓包截断长度，调大可保留完整 payload，但落盘量线性上升 |
| `capture.pcap.ring_size_gb` | 200 | 环形缓冲总容量，写满后覆盖最旧切片 |
| `detect.workers` | CPU/2 | 建议等于绑定的物理核数，超线程无收益 |
| `storage.batch_rows` | 50000 | ClickHouse 批量写入行数，过小会打爆 part 数量 |
| `alert.cooldown` | 300 | 同规则同源告警抑制窗口（秒） |

## 自定义检测规则

兼容 Suricata 语法，额外支持 `xflow.` 富化关键字：

```text
alert tcp any any -> $HOME_NET 445 (
  msg:"SMB 横向移动 - 异常会话建立";
  flow:established,to_server;
  content:"|ff|SMB"; depth:8;
  xflow.asset_role: "domain_controller";
  xflow.alert_severity: high;
  sid:1000042; rev:3;
)
```

## Lua 插件

`plugins/` 下的 Lua 脚本会在每个流关闭时被调用，可以做自定义打分：

```lua
function on_flow_close(flow)
  local score = 0
  if flow.bytes_out > 50 * 1024 * 1024 and flow.duration < 30 then
    score = score + 40          -- 短时间大流量外发
  end
  if flow.ja4 and suspicious_ja4[flow.ja4] then
    score = score + 35
  end
  if score >= 60 then
    emit_alert{
      type = "data_exfil_suspect",
      severity = "high",
      score = score,
      flow = flow.id,
    }
  end
end
```

## 开放 API

```
GET  /api/v1/flows?src=10.0.0.0/8&proto=tls&limit=100
GET  /api/v1/alerts?severity=high&since=2026-11-01T00:00:00Z
GET  /api/v1/assets/{ip}
POST /api/v1/pcap/slice      # body: { flow_id, before_ms, after_ms }
```

鉴权使用 `Authorization: Bearer <token>`，token 在「系统设置 → API 密钥」生成，支持按 scope 限制（`flows:read`、`alerts:read`、`pcap:read`）。
