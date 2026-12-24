# API 说明

- Base URL：`http://127.0.0.1:3000`（可通过 `HOST`/`PORT` 配置）
- 请求与响应格式：`application/json; charset=utf-8`
- 时间格式：UTC ISO-8601，例如 `2026-12-21T08:00:00.000Z`
- 证件号脱敏格式：保留前 3 位与后 4 位，中间以 `*` 替代，总长度保持 18 位，例如 `110101199003071234` → `110***********1234`

## 申请对象（CardApplication）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | number | 申请编号（主键） |
| `applicantName` | string | 申请人姓名（已去首尾空格） |
| `idNumber` | string | 证件号，响应中始终脱敏 |
| `mobile` | string | 手机号 |
| `cardType` | string | `DEBIT`（借记卡）或 `CREDIT`（信用卡） |
| `status` | string | `PENDING`（待审核）/ `APPROVED`（已通过）/ `REJECTED`（已拒绝） |
| `rejectReason` | string \| null | 拒绝原因；`REJECTED` 时非空，其余状态为 `null` |
| `createdAt` | string | 创建时间（UTC ISO-8601） |
| `updatedAt` | string | 更新时间（UTC ISO-8601） |

## 错误响应

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "mobile", "message": "mobile must be an 11-digit mainland China mobile number" }
    ]
  }
}
```

| HTTP | `error.code` | 场景 |
|---|---|---|
| 400 | `VALIDATION_ERROR` | 字段缺失或校验失败（`details` 给出字段级错误，不回显证件号/手机号值） |
| 400 | `INVALID_JSON` | 请求体不是合法 JSON |
| 404 | `NOT_FOUND` | 申请不存在、路径 `id` 非正整数、或路由不存在 |
| 409 | `DUPLICATE_APPLICATION` | 同一 `idNumber` + `cardType` 已存在 `PENDING` 或 `APPROVED` 申请 |
| 409 | `INVALID_STATE` | 对非 `PENDING` 状态申请执行审核通过/拒绝 |
| 413 | `PAYLOAD_TOO_LARGE` | 请求体超过 100kb |
| 500 | `INTERNAL_ERROR` | 未预期服务端错误（不返回内部细节） |

## 输入校验规则

- `applicantName`：必填字符串；去首尾空格后长度 2–50（按 Unicode 字符计）。
- `idNumber`：必填字符串；去首尾空格并将末位 `x` 规范化为 `X` 后，须匹配 `^\d{17}[0-9X]$`（18 位身份证号格式，不校验校验码）。
- `mobile`：必填字符串；须匹配 `^1[3-9]\d{9}$`（11 位中国大陆手机号）。
- `cardType`：必填；仅允许 `DEBIT` 或 `CREDIT`（区分大小写）。
- `rejectReason`（审核拒绝时）：必填字符串；去首尾空格后长度 1–200。

## 1. 创建银行卡申请

`POST /api/card-applications`

请求体：

```json
{
  "applicantName": "张三",
  "idNumber": "110101199003071234",
  "mobile": "13800138000",
  "cardType": "DEBIT"
}
```

成功响应：`201 Created`

```json
{
  "id": 1,
  "applicantName": "张三",
  "idNumber": "110***********1234",
  "mobile": "13800138000",
  "cardType": "DEBIT",
  "status": "PENDING",
  "rejectReason": null,
  "createdAt": "2026-12-21T08:00:00.000Z",
  "updatedAt": "2026-12-21T08:00:00.000Z"
}
```

错误：`400 VALIDATION_ERROR`；`409 DUPLICATE_APPLICATION`（同一证件号 + 卡类型已有 `PENDING`/`APPROVED` 申请）。

```bash
curl -sS -X POST http://127.0.0.1:3000/api/card-applications \
  -H 'Content-Type: application/json' \
  -d '{"applicantName":"张三","idNumber":"110101199003071234","mobile":"13800138000","cardType":"DEBIT"}'
```

## 2. 查询申请详情

`GET /api/card-applications/{id}`

成功响应：`200 OK`，返回脱敏后的申请对象（示例同创建响应）。

错误：`404 NOT_FOUND`（申请不存在或 `id` 非正整数）。

```bash
curl -sS http://127.0.0.1:3000/api/card-applications/1
```

## 3. 审核通过

`POST /api/card-applications/{id}/approve`

无请求体。

成功响应：`200 OK`，`status` 变为 `APPROVED`，`rejectReason` 为 `null`，`updatedAt` 更新为当前时间。

错误：

- `404 NOT_FOUND`：申请不存在。
- `409 INVALID_STATE`：申请已处于 `APPROVED` 或 `REJECTED` 终态。

```bash
curl -sS -X POST http://127.0.0.1:3000/api/card-applications/1/approve
```

## 4. 审核拒绝

`POST /api/card-applications/{id}/reject`

请求体：

```json
{ "rejectReason": "证件信息不清晰" }
```

成功响应：`200 OK`，`status` 变为 `REJECTED`，`rejectReason` 为去首尾空格后的拒绝原因，`updatedAt` 更新。

```json
{
  "id": 1,
  "applicantName": "张三",
  "idNumber": "110***********1234",
  "mobile": "13800138000",
  "cardType": "DEBIT",
  "status": "REJECTED",
  "rejectReason": "证件信息不清晰",
  "createdAt": "2026-12-21T08:00:00.000Z",
  "updatedAt": "2026-12-21T08:05:00.000Z"
}
```

错误：

- `400 VALIDATION_ERROR`：`rejectReason` 缺失、非字符串、去空格后为空或长度超过 200。
- `404 NOT_FOUND`：申请不存在。
- `409 INVALID_STATE`：申请已处于 `APPROVED` 或 `REJECTED` 终态。

```bash
curl -sS -X POST http://127.0.0.1:3000/api/card-applications/1/reject \
  -H 'Content-Type: application/json' \
  -d '{"rejectReason":"证件信息不清晰"}'
```

## 健康检查

`GET /health` → `200 OK` `{"status":"ok"}`
