<!-- section: overview -->
## 定位

XShield 是一个可 inline 部署的入侵防御系统。和纯告警型 IDS 的区别只有一条，但这条区别决定了一切：**它必须在毫秒级做出丢弃决定，而且不能误伤业务。**

因此设计上有三条硬约束：

1. **延迟预算 100 微秒**：从包进入网卡到决定放行/丢弃，P99 不超过 100μs；
2. **失效即透明**：任何软件崩溃、断电、进程被 kill，硬件 bypass 必须在 10ms 内直通；
3. **规则热加载**：更新规则集不重启、不丢包、不中断会话。

## 检测引擎

规则编译链：Suricata 语法 → 中间表示 → Hyperscan 数据库 → 多模式流式扫描。

```text
rules/*.rules
      │  parser (兼容 Suricata 5/6/7 语法)
      ▼
   IR  (match tree + sticky buffer)
      │  hs_compile_multi()
      ▼
hyperscan db (二进制，可 mmap)
      │
      ▼
worker 线程内扫描，单包平均 1.7 μs（12,800 条规则）
```

Hyperscan 的价值在于把上千条正则编译成一台 DFA 状态机，一次扫描完成全部匹配。代价是编译慢（12,800 条规则约 40 秒）且吃内存（约 1.2 GB），所以规则库在构建期就预编译好，运行时只做 mmap。

## 虚拟补丁

漏洞从披露到业务方打上补丁，平均需要 30–90 天。这段时间里，IPS 的虚拟补丁是唯一能挡住的东西。

XShield 内置 3,200+ 条 CVE 虚拟补丁规则，覆盖：

| 类别 | 数量 | 示例 |
| --- | --- | --- |
| Web 中间件 | 860 | Log4Shell、Spring4Shell、Confluence OGNL |
| 网络设备 | 420 | Cisco IOS XE Web UI、Fortinet SSL-VPN |
| 数据库 | 380 | MySQL UDF 提权、Redis 未授权 |
| 工控 | 210 | Modbus 功能码滥用、S7 停止 CPU |
| 其他 | 1,330 | 各类框架反序列化 |

每条虚拟补丁都标注了**误报风险等级**与**推荐的处置动作**（drop / reject / alert），高风险规则默认只告警，避免把业务打挂。

## 部署模式

### Inline 桥接（推荐）

```text
[核心交换机] ── eth1 ─┤ XShield ├─ eth2 ── [防火墙]
```

两个口组成透明桥，不改 IP、不改路由。业务侧完全无感，出问题时拔掉设备或触发 bypass 即可。

### 旁路 + 联动阻断

镜像口采集，检测到攻击后通过 BGP FlowSpec / 防火墙 API 下发阻断。适合不能接受任何串接风险的核心链路，代价是阻断有 3–10 秒延迟。

### 单臂代理

通过策略路由把特定网段引到 XShield，只防护重点业务，不需要改造网络拓扑。

## 性能

| 场景 | 吞吐 | 延迟增加 | 丢包 |
| --- | --- | --- | --- |
| 1518 B 混合流量 | 38.6 Gbps | +42 μs | 0 |
| 512 B 混合流量 | 21.2 Gbps | +51 μs | 0 |
| 64 B 小包 | 14.3 Mpps | +68 μs | 0.001% |
| 规则集扩容至 30,000 条 | 31.4 Gbps | +71 μs | 0 |

> 4 × E810 25G，32 核，规则集 12,800 条（除最后一行）。延迟为 P99 增量。

## 已知限制

- 不做 TLS 解密，加密流量只能基于 SNI/证书/指纹做策略；
- 分片重组只处理前 8 个分片，超大分片攻击可能绕过；
- 规则编译需要 1.5 GB 内存峰值，小内存设备建议预先编译后分发。

<!-- section: doc:quickstart -->
## 1. 硬件与接线

最少三个网口：1 个管理口 + 2 个业务口（一进一出）。业务口必须是同一型号网卡，否则桥接性能会打折。

```text
管理口 eth0: 10.0.8.21/24  (Web 控制台 8443)
业务口 eth1: 无 IP，接上联
业务口 eth2: 无 IP，接下联
```

## 2. 安装

```bash
curl -fsSL https://get.xshield.io/install.sh | sudo bash -s -- --iface-pair eth1,eth2
```

安装器会：创建透明桥 `br-xshield`、关闭 eth1/eth2 的 IPv6、写入 bypass 看门狗、启动 `xshieldd`。

## 3. 首次配置

浏览器访问 `https://10.0.8.21:8443`，四步向导：

1. **许可与模式**：选择 inline / tap / span；
2. **规则集**：推荐"平衡"（12,800 条，误报率 < 0.5%）；
3. **网络段**：填入受保护网段，例如 `10.0.0.0/16`、`172.16.0.0/12`；
4. **处置动作**：高风险 drop、中风险 reject、低风险 alert。

## 4. 验证防护生效

用一个安全的测试规则验证链路是否在 inline 通路上：

```bash
# 在被保护网段的一台机器上执行
curl -s "http://testmynids.org/uid/index.html"
```

控制台「告警」页应出现 `GPL ATTACK_RESPONSE id check returned root`，说明流量确实经过了检测引擎。

## 5. Bypass 自测

```bash
sudo systemctl stop xshieldd
# 观察业务侧 ping 是否中断（预期：不中断）
ping -c 3 10.0.1.1
sudo systemctl start xshieldd
```

如果 stop 之后业务断了，说明 bypass 看门狗没有正确接管，立刻检查：

```bash
xshield-cli bypass status
# 期望输出：watchdog: armed, last_heartbeat: 0.2s ago, state: bypass
```

<!-- section: doc:deploy -->
## 网卡与 bypass

### 支持的 bypass 方式

| 方式 | 切换时间 | 依赖 | 说明 |
| --- | --- | --- | --- |
| 硬件 bypass（网卡 relay） | < 10 ms | 需 Intel i350/E810 等支持 | 断电也能直通，最可靠 |
| 软件 bypass（tc mirred） | 200–500 ms | 无 | 依赖内核存活，进程崩溃有效，断电无效 |
| 外置 bypass 交换机 | < 5 ms | 额外硬件 | 成本高，适合核心链路 |

> 强烈建议核心链路用硬件 bypass。软件 bypass 在断电时无法工作，而断电恰恰是最常见的故障。

### 中断与队列绑定

```bash
# 每个业务口 8 个 RX 队列，分别绑到不同物理核
for i in $(seq 0 7); do
  echo $((i + 4)) > /sys/class/net/eth1/queues/rx-$i/rps_cpus
done

# 关闭 irqbalance 对业务口的干预，手工绑定
systemctl stop irqbalance
for irq in $(grep eth1 /proc/interrupts | awk -F: '{print $1}'); do
  echo 8 > /proc/irq/$irq/smp_affinity_list
done
```

## 规则管理

```bash
# 导入自定义规则
xshield-cli rules import ./custom.rules --mode merge

# 热加载（不中断转发）
xshield-cli rules reload

# 检查规则语法，不生效
xshield-cli rules check ./custom.rules
```

规则优先级：自定义规则 > 用户导入 > 官方规则集。同一 `sid` 以优先级高的为准。

## 高可用（双机热备）

```text
[上联交换机] ──▶ XShield A（MASTER）──▶ [下联防火墙]
                     │  vrrp 心跳 · 组播 · eth0 · 3s 超时
[上联交换机] ──▶ XShield B（BACKUP）──▶ [下联防火墙]
```

两台设备的业务口需要接入同一对 bypass 交换机，否则切换时会出现链路震荡。心跳超时 3 秒判定主备切换，切换期间由 bypass 直通兜底。

## 容量规划经验值

| 链路带宽 | 推荐规格 | 说明 |
| --- | --- | --- |
| ≤ 1 Gbps | 8C16G | 单机足够，虚拟机也可 |
| 5–10 Gbps | 16C32G | 建议物理机，网卡 X710 |
| 20–40 Gbps | 32C64G + E810 | 必须绑核 + 大页 |

按 70% 利用率规划比较安全：检测引擎在 85% 以上负载时延迟会非线性上升。

<!-- section: doc:config -->
## 策略模型

XShield 的策略是「规则集 + 动作 + 例外」三层结构：

```yaml
policies:
  - name: 生产区-严格
    match:
      src: ["10.10.0.0/16"]
      dst: ["10.20.0.0/16"]
    ruleset: strict-2026.11
    default_action: alert
    overrides:
      - sid: 1000042
        action: drop
        comment: "SMB 横向移动，生产区直接阻断"
      - sid: 2019401
        action: alert
        comment: "Log4Shell 探测量太大，先观察一周"
```

## 动作说明

| 动作 | 行为 | 适用 |
| --- | --- | --- |
| `alert` | 仅记录告警 | 新上线规则、误报风险未验证 |
| `drop` | 静默丢弃该包，会话继续 | 明确的恶意 payload |
| `reject` | 丢弃并回 RST/ICMP | 需要快速断开客户端的场景 |
| `throttle` | 限速到 100 kbps | 疑似扫描但不确定是否恶意 |

## 规则编写示例

### 阻断特定工控功能码

```text
alert tcp any any -> $ICS_NET 502 (
  msg:"Modbus 非法写多个寄存器";
  flow:established,to_server;
  content:"|00 00|"; offset:2; depth:2;
  content:"|00 10|"; within:6;
  byte_test:2,>,125,offset:4,relative;
  classtype:attempted-admin;
  sid:3000117; rev:2;
)
```

### 结合指纹的加密流量策略

```text
alert tls any any -> $HOME_NET any (
  msg:"可疑 C2 - 已知恶意 JA4 指纹";
  tls.ja4: "t13d1516h2_8daaf6152771_b186095e22b6";
  threshold: type limit, track by_src, count 1, seconds 60;
  sid:3000981; rev:1;
)
```

## 告警外发

```yaml
alert:
  syslog:
    enabled: true
    server: 10.0.8.30:514
    format: cef
  kafka:
    enabled: true
    brokers: ["kafka-01:9092"]
    topic: ips.alerts
  webhook:
    enabled: true
    url: https://soar.internal/api/ips
    timeout_ms: 2000
    retry: 2
```

CEF 格式示例：

```text
CEF:0|0xLab|XShield|3.1.0|3000117|Modbus 非法写多个寄存器|8|src=10.10.3.9 dst=10.20.1.4 spt=51244 dpt=502 act=drop
```

## 性能调优参数

| 参数 | 默认 | 建议 |
| --- | --- | --- |
| `engine.workers` | CPU-2 | 等于业务口队列总数 |
| `engine.batch_size` | 32 | 小包多时调到 64 |
| `engine.mode` | `auto` | 高吞吐场景显式设为 `ids`（纯检测）可省 30% CPU |
| `stream.reassembly_mem` | 2 GB | 长连接多时调到 4 GB |
