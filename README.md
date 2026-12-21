# bank-manager

银行卡申请受理与审核最小闭环后端服务：提供银行卡申请创建、查询、审核通过、审核拒绝 4 个 HTTP API，包含输入校验、证件号脱敏、状态流转与冲突控制、关系型数据库持久化、可重复执行的建表/迁移与回滚脚本、自动化测试。

## 技术栈

| 项 | 选型 | 说明 |
|---|---|---|
| 运行时 | Node.js >= 20（本地验证版本 v22.22.2） | 无 Java/Maven 环境，使用仓库可实际执行的 Node.js 技术栈 |
| Web 框架 | Express 5 | 提供 JSON API |
| 数据库 | SQLite 3（`better-sqlite3` 驱动） | 关系型数据库；运行库与测试库使用同一 SQLite 引擎和同一份 DDL，无方言差异 |
| 测试框架 | Node.js 内置 `node:test` + `node:assert` | 无需额外测试依赖，HTTP 层使用内置 `fetch` |

> 本地与测试数据库均为本地 SQLite 文件或内存库，不依赖、不触碰任何生产数据库；生产数据库变更不在本工单范围。

## 快速开始

环境要求：Node.js >= 20、npm。

```bash
# 1. 安装依赖
npm install

# 2. 初始化/迁移数据库（可重复执行，默认写入 ./data/bank-manager.sqlite）
npm run db:migrate

# 3. 启动服务（默认 http://127.0.0.1:3000）
npm start

# 4. 运行自动化测试（使用内存 SQLite，测试库自动初始化，无需手工改库）
npm test
```

可选环境变量：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `3000` | 监听端口 |
| `HOST` | `127.0.0.1` | 监听地址 |
| `DB_PATH` | `./data/bank-manager.sqlite` | SQLite 数据库文件路径（`npm start` / `npm run db:migrate` 均读取） |

数据库脚本命令：

```bash
# 建表/迁移脚本（幂等，可连续执行多次）
npm run db:migrate
# 指定数据库文件
node src/db/migrate.js --db /tmp/bank-manager.sqlite

# 回滚（删除 card_application 表，可重复执行）
npm run db:rollback
node src/db/rollback.js --db /tmp/bank-manager.sqlite
```

## API 概览

| 方法 | 路径 | 说明 | 成功状态码 |
|---|---|---|---|
| `POST` | `/api/card-applications` | 创建银行卡申请 | `201` |
| `GET` | `/api/card-applications/{id}` | 查询申请详情 | `200` |
| `POST` | `/api/card-applications/{id}/approve` | 审核通过 | `200` |
| `POST` | `/api/card-applications/{id}/reject` | 审核拒绝（body 需 `rejectReason`） | `200` |

另提供 `GET /health` 健康检查。

详细字段、校验规则、错误码与 curl 示例见 [`docs/api.md`](docs/api.md)。

### 核心规则摘要

- 申请字段：`id`、`applicantName`、`idNumber`、`mobile`、`cardType`（`DEBIT`｜`CREDIT`）、`status`（`PENDING`｜`APPROVED`｜`REJECTED`）、`rejectReason`、`createdAt`、`updatedAt`。
- 输入校验：`applicantName` 去首尾空格后长度 2–50；`idNumber` 规范化后须为 18 位身份证号格式（17 位数字 + 末位数字或 `X`，`x` 统一转为 `X`）；`mobile` 为 11 位中国大陆手机号（`1[3-9]` 开头 + 9 位数字）；`cardType` 仅 `DEBIT`/`CREDIT`。
- 证件号脱敏：接口响应统一脱敏为保留前 3 位与后 4 位、中间以 `*` 替代（如 `110***********1234`）；日志不输出请求体、完整证件号或完整手机号。
- 状态流转：新建固定 `PENDING`；仅 `PENDING` 可审核通过/拒绝；重复审核或对终态申请审核返回 `409`；对不存在申请返回 `404`。
- 拒绝原因：审核拒绝必须提供去首尾空格后长度 1–200 的 `rejectReason`；审核通过时 `rejectReason` 为 `null`。
- 重复申请：同一 `idNumber` + 同一 `cardType` 存在 `PENDING` 或 `APPROVED` 记录时，再次创建返回 `409`；`REJECTED` 记录不阻断重新申请。
- 时间字段：`createdAt`/`updatedAt` 为 UTC 的 ISO-8601 格式（如 `2026-12-21T08:00:00.000Z`）。

### 快速调用示例

```bash
# 创建申请
curl -sS -X POST http://127.0.0.1:3000/api/card-applications \
  -H 'Content-Type: application/json' \
  -d '{"applicantName":"张三","idNumber":"110101199003071234","mobile":"13800138000","cardType":"DEBIT"}'

# 查询详情
curl -sS http://127.0.0.1:3000/api/card-applications/1

# 审核通过
curl -sS -X POST http://127.0.0.1:3000/api/card-applications/1/approve

# 审核拒绝
curl -sS -X POST http://127.0.0.1:3000/api/card-applications/1/reject \
  -H 'Content-Type: application/json' \
  -d '{"rejectReason":"证件信息不清晰"}'
```

## 项目结构

```
bank-manager/
├── db/
│   ├── migrations/001_create_card_application.sql   # 建表、CHECK 约束、活跃唯一索引（幂等）
│   └── rollback/001_drop_card_application.sql       # 回滚脚本（幂等）
├── src/
│   ├── app.js                     # Express 应用装配、请求日志与统一错误处理
│   ├── server.js                  # 启动入口（自动执行迁移）
│   ├── config.js                  # 环境变量配置
│   ├── errors.js                  # 业务错误类型（400/404/409）
│   ├── domain/masking.js          # 证件号/手机号脱敏
│   ├── domain/validation.js       # 入参校验与规范化
│   ├── db/database.js             # 打开 SQLite、执行迁移/回滚脚本
│   ├── db/migrate.js              # 迁移命令入口
│   ├── db/rollback.js             # 回滚命令入口
│   ├── repository/cardApplicationRepository.js  # 数据访问、条件更新与事务
│   └── routes/cardApplications.js # HTTP 路由
├── test/                          # 自动化测试（node:test）
├── docs/api.md                    # 接口说明与示例
└── README.md
```

## 数据库设计

数据库方言为 **SQLite 3**（运行库与测试库使用同一引擎及同一份迁移脚本 `db/migrations/001_create_card_application.sql`）。表名 `card_application`，主键 `id INTEGER PRIMARY KEY AUTOINCREMENT`。

| 列 | 类型 | 约束/说明 |
|---|---|---|
| `id` | INTEGER | 主键，自增，无业务含义 |
| `applicant_name` | VARCHAR(50) | `NOT NULL`；CHECK 长度 2–50 且去空格后 >= 2 |
| `id_number` | VARCHAR(18) | `NOT NULL`；CHECK 长度 18；存储规范化后的完整证件号（明文，用于精确判重，见 DBA-DC-04） |
| `mobile` | VARCHAR(11) | `NOT NULL`；CHECK 长度 11 |
| `card_type` | VARCHAR(10) | `NOT NULL`；CHECK `IN ('DEBIT','CREDIT')` |
| `status` | VARCHAR(10) | `NOT NULL DEFAULT 'PENDING'`；CHECK `IN ('PENDING','APPROVED','REJECTED')` |
| `reject_reason` | VARCHAR(200) | `NULL`；CHECK：`REJECTED` 时非空且去空格后长度 >= 1 且 <= 200；非 `REJECTED` 时必须为 `NULL` |
| `created_at` | TIMESTAMP | `NOT NULL`，UTC ISO-8601 文本 |
| `updated_at` | TIMESTAMP | `NOT NULL`，UTC ISO-8601 文本 |

约束与索引：

- `ck_card_application_applicant_name` / `ck_card_application_id_number` / `ck_card_application_mobile`：字段长度检查。
- `ck_card_application_card_type`：卡类型取值检查。
- `ck_card_application_status`：状态取值检查。
- `ck_card_application_reject_reason`：拒绝原因与状态一致性检查。
- `uk_card_application_active`：部分唯一索引
  `CREATE UNIQUE INDEX uk_card_application_active ON card_application (id_number, card_type) WHERE status IN ('PENDING','APPROVED')`。
  仅 `PENDING`/`APPROVED` 记录参与唯一约束，`REJECTED` 记录可多条共存且不阻断重新申请。SQLite 唯一索引允许同一索引键的多行中部分行不进入索引（`WHERE` 过滤），因此无需生成列。
- 主键索引覆盖按 `id` 查询/更新；`uk_card_application_active` 覆盖判重路径。按 DBA-DC-06，本需求无按状态列表查询，不单独建立 `status` 索引。

并发与一致性：

- 审核通过/拒绝使用单条条件更新（`UPDATE ... WHERE id = ? AND status = 'PENDING'`），在事务内执行；受影响行数为 0 时再按主键区分 `404`（不存在）与 `409`（已终态）。并发重复审核仅一次成功，其余稳定返回 `409`。
- 创建直接 `INSERT`，由 `uk_card_application_active` 唯一索引兜底并发判重；捕获唯一约束冲突（`SQLITE_CONSTRAINT_UNIQUE`）并映射为 `409 DUPLICATE_APPLICATION`，不返回 `500`。
- 默认事务隔离与 SQLite 写串行化保证上述语义。

迁移与回滚：

- `db/migrations/001_create_card_application.sql` 使用 `CREATE TABLE IF NOT EXISTS` 与 `CREATE UNIQUE INDEX IF NOT EXISTS`，连续执行多次成功且不丢数据；`src/server.js` 启动时自动执行迁移，`npm run db:migrate` 提供独立入口。
- `db/rollback/001_drop_card_application.sql` 使用 `DROP INDEX IF EXISTS` / `DROP TABLE IF EXISTS`，可重复执行；本期为全新表、无存量数据迁移。
- 迁移脚本与说明随仓库提交；仅用于本地/测试数据库初始化，不包含任何生产数据库变更动作。

## 设计决策与边界说明

- **证件号校验严格度**：需求为“按 18 位身份证号格式校验”，实现按格式校验：去首尾空格、末位 `x` 统一大写后匹配 `^\d{17}[0-9X]$`，不校验行政区划、出生日期与校验码。若后续需要更严格校验，需由工单负责人确认范围。
- **证件号存储与脱敏**：按 DBA-DC-04，为支持“证件号 + 卡类型”精确判重采用明文存储（`id_number VARCHAR(18)`）并规范化；接口响应统一脱敏输出；日志仅记录方法、路径、状态码与耗时，不记录请求体与完整证件号/手机号；错误信息不回显证件号。加密/哈希存储不在当前范围。
- **手机号**：需求仅要求证件号脱敏，接口 `mobile` 按输入值返回。
- **时间格式**：统一 UTC ISO-8601（`Date.prototype.toISOString()`）。
- **范围外**：真实支付/制卡/交易/额度/风控/通知、真实银行对接、前端与登录、生产数据库变更、自动合并 MR、发布生产。

## 测试覆盖

`npm test` 运行 `test/*.test.js`，覆盖：

- 合法创建、字段校验失败（姓名/证件号/手机号/卡类型）、拒绝原因为空/超长；
- 重复申请冲突（PENDING、APPROVED）、REJECTED 后允许重新申请、不同卡类型不冲突；
- 查询存在/不存在（404）、非法路径参数；
- 审核通过、审核拒绝、重复审核/非法状态流转（409）、不存在申请审核（404）；
- 并发审核仅一次成功、并发重复创建仅一次成功；
- 数据库层直接验证部分唯一索引、CHECK 约束、迁移幂等、回滚与重新迁移；
- 证件号脱敏与日志不泄露完整证件号；
- 迁移/回滚 CLI 可重复执行。
