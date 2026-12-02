<!-- section: overview -->
## 为什么 API 需要单独一套监测

WAF 保护的是"入口"，但真实的 API 风险大多不在入口：内部服务之间的东西向调用、被遗忘的旧版本接口、上线时忘记鉴权的调试端口。这些流量根本不会经过 WAF。

APIGuard 的思路是**贴着业务流量走**，用 eBPF 在 socket 层拿到明文（服务端 TLS 终结后的位置），不依赖任何 SDK 改造，不要求业务方加一行代码。

## 三条数据通路

```text
① 流量发现：eBPF kprobe (tcp_sendmsg)  →  五元组 + 字节流
② 接口还原：HTTP/2 & gRPC 帧重组       →  method + path + schema
③ 行为建模：ClickHouse 聚合            →  调用序列 / 频次 / 数据量画像
```

不解析 payload 内容到字段级别是刻意的取舍：字段级解析成本高、隐私风险大。我们只在**入口和出口做特征采样**（比如响应里是否出现身份证正则），不做全量 DPI。

## 核心能力

### 影子 API 发现

把运行时观测到的 `(method, path)` 集合与网关/OpenAPI 文档里的声明做差集。实践中发现三类问题：

1. 文档里没有，但每天有几万次调用 → **影子接口**，通常是老版本或内部调试口；
2. 文档里有，但 30 天零调用 → **僵尸接口**，建议下线，否则就是长期暴露面；
3. 参数结构在运行时发生了变化（新增了 `is_admin` 字段）→ **参数漂移**，往往是越权漏洞的前兆。

### 越权行为检测

BOLA（对象级授权失效）是 OWASP API Top 10 的第一名，也是规则引擎最难覆盖的。APIGuard 用调用序列做检测：

```text
同一 token 在 60 秒内请求 /api/v1/orders/{id}，id 覆盖 > 50 个不同值
且响应状态码 200 占比 > 90%
→ 判定：水平越权遍历
```

这个判断不需要理解业务，只需要统计"对象标识的枚举速率"。实测在电商和 SaaS 环境中误报率低于 3%。

### 敏感数据外泄

在响应侧做采样正则匹配（身份证、手机号、银行卡、JWT），结合"接口平时是否返回这类数据"的基线，只有**偏离基线**才告警。

## 性能开销

eBPF 程序挂在 `tcp_sendmsg` / `tcp_recvmsg` 上，只做定长头部拷贝 + ringbuf 发送，payload 只采样前 512 字节。

| 场景 | 无 Agent | 有 Agent | 开销 |
| --- | --- | --- | --- |
| HTTP 短连接 8k QPS | 3.2 ms p99 | 3.3 ms p99 | +3.1% |
| gRPC 长连接 20k QPS | 1.8 ms p99 | 1.84 ms p99 | +2.2% |
| 大响应体 10 MB | 42 ms | 43.1 ms | +2.6% |

> 单节点数据基于 8C16G 容器、内核 5.15、单次采样 512B；高并发场景建议按 5% 预留 CPU。

## 当前状态

项目处于内测阶段（v0.9.x），支持 HTTP/1.1、HTTP/2、gRPC、Dubbo；Kafka 与 Pulsar 两种外发通道；Java / Go / Node 服务的符号解析已验证，Rust 二进制因缺少稳定 ABI 暂不支持栈回溯。

<!-- section: doc:quickstart -->
## 1. 前置条件

- Linux 内核 ≥ 5.10（推荐 5.15 LTS），开启 `CONFIG_BPF_SYSCALL`、`CONFIG_DEBUG_INFO_BTF`
- 容器运行时：containerd 1.6+ 或 Docker 20.10+
- 需要 `CAP_BPF`、`CAP_PERFMON`、`CAP_SYS_ADMIN`

```bash
# 检查 BTF 是否可用
ls /sys/kernel/btf/vmlinux && echo "BTF OK"
```

## 2. 以 DaemonSet 方式部署

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: apiguard-agent
  namespace: apiguard
spec:
  selector:
    matchLabels: { app: apiguard-agent }
  template:
    metadata:
      labels: { app: apiguard-agent }
    spec:
      hostPID: true
      hostNetwork: true
      containers:
        - name: agent
          image: registry.local/apiguard/agent:0.9.3
          securityContext:
            privileged: true
          env:
            - name: APIGUARD_SERVER
              value: "https://apiguard.internal:9443"
            - name: APIGUARD_TOKEN
              valueFrom:
                secretKeyRef: { name: apiguard, key: token }
          volumeMounts:
            - { name: btf, mountPath: /sys/kernel/btf, readOnly: true }
            - { name: run, mountPath: /var/run/apiguard }
      volumes:
        - { name: btf, hostPath: { path: /sys/kernel/btf } }
        - { name: run, hostPath: { path: /var/run/apiguard } }
```

## 3. 指定要观测的命名空间

```bash
apiguard-cli scope add --namespace prod-payment --namespace prod-order
apiguard-cli scope add --namespace prod-payment --include-port 8080,9090
```

不加 scope 时 agent 会观测宿主机上所有 TCP 流量，数据量会非常大。

## 4. 生成第一份 API 清单

```bash
apiguard-cli discover --since 1h --format table
```

```text
METHOD  PATH                          CALLS   P99     SOURCE      DOC
GET     /api/v1/orders                128,402 12ms    observed    ✓
POST    /api/v1/orders                21,330  38ms    observed    ✓
GET     /api/v1/orders/{id}/items     96,118  9ms     observed    ✗ 影子
POST    /api/v1/internal/reindex      1,204   412ms   observed    ✗ 影子
GET     /api/v1/users/{id}/profile    8,921   15ms    observed    ✓
```

带 `影子` 标记的两条就是文档里没有的接口，建议先确认归属再决定是否下线。

<!-- section: doc:config -->
## 检测策略配置

策略文件支持 YAML 声明，也支持在 Web 控制台可视化编辑后导出。

```yaml
rules:
  - id: api-bola-enumeration
    name: 对象级越权遍历
    enabled: true
    window: 60s
    group_by: [token_id]
    condition:
      path_regex: "^/api/v1/(orders|users|invoices)/\\{[^}]+\\}$"
      distinct_object_ids: "> 50"
      success_ratio: "> 0.9"
    severity: high
    action: [alert, throttle]
```

## 规则字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `window` | duration | 统计窗口，最小 10s，最大 1h |
| `group_by` | string[] | 聚合维度，可选 `token_id`、`client_ip`、`user_agent`、`api_key` |
| `distinct_object_ids` | 表达式 | 窗口内不同对象 ID 数量阈值 |
| `success_ratio` | 表达式 | 成功响应占比阈值 |
| `action` | string[] | `alert` / `throttle` / `block` / `webhook` |

## 白名单

扫描器、压测流量、健康检查会产生大量噪声，建议在接入时就把它们排除：

```yaml
suppressions:
  - match:
      user_agent_regex: "(?i)(kube-probe|prometheus|jmeter)"
    reason: "健康检查与压测"
    expires: 2026-12-31
  - match:
      path_prefix: "/healthz"
```

> 白名单一定要带 `expires`。没有过期时间的白名单，一年后就是最大的盲区。

## 数据外发

```yaml
sink:
  type: kafka
  brokers: ["kafka-01:9092", "kafka-02:9092"]
  topic: apiguard.events
  compression: zstd
  batch:
    max_bytes: 1048576
    linger_ms: 200
```

事件 schema 固定为 `{ ts, agent_id, ns, pod, method, path, status, latency_ms, req_bytes, resp_bytes, token_hash, tags }`，`token_hash` 是 HMAC-SHA256 后前 16 字节，不可逆。

<!-- section: doc:api -->
## 认证

```http
POST /api/v1/auth/token
Content-Type: application/json

{ "client_id": "ci-pipeline", "client_secret": "..." }
```

响应：

```json
{ "access_token": "eyJhbGciOi...", "expires_in": 3600, "scope": "inventory:read events:read" }
```

## 接口清单

### 查询 API 清单

```http
GET /api/v1/inventory?ns=prod-payment&shadow=true&limit=200
```

```json
{
  "total": 2,
  "items": [
    {
      "method": "POST",
      "path": "/api/v1/internal/reindex",
      "calls_24h": 28914,
      "p99_ms": 412,
      "documented": false,
      "first_seen": "2026-09-02T11:20:00Z",
      "risk": "high"
    }
  ]
}
```

### 查询事件

```http
GET /api/v1/events?rule=api-bola-enumeration&from=2026-11-01&to=2026-11-20
```

### 下发策略

```http
POST /api/v1/policies
Content-Type: application/yaml

<policy.yaml 内容>
```

策略下发是**灰度生效**的：先在新版本 agent 上生效 10%，观察 5 分钟误报率，再全量。这个行为可以通过 `?rollout=immediate` 强制关闭，但不建议在生产使用。

## 错误码

| 状态码 | code | 说明 |
| --- | --- | --- |
| 400 | `INVALID_POLICY` | 策略语法错误，`detail` 里有行号 |
| 401 | `TOKEN_EXPIRED` | token 过期，重新获取 |
| 409 | `SCOPE_CONFLICT` | 命名空间已被其他 agent 声明 |
| 429 | `RATE_LIMITED` | 超过 600 req/min |
