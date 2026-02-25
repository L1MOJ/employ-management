# 工厂员工计件记账系统（手机优先）

这是一个无需登录、云端保存的计件记账网页原型。

## 功能

- 员工管理：新增、改名、启用/停用
- 款式管理：新增、改名、设置/修改工价（可留空待定）、启用/停用
- 删除能力：支持删除员工、删除款式、删除单条记账记录（与停用/启用分开）
- 记账录入：选择员工、款式，输入件数，手选日期后保存（同日同员工同款式自动合并件数）
- 查询统计：按员工 + 时间范围 / 年份 / 年月查询
- 导出：Excel（`记账明细` + `员工汇总` 两个工作表）
- 一键导出：按当前查询方式可一键查询并导出全部员工
- 工价后补：款式工价更新后，历史金额自动按最新工价重算

## 文件说明

- `supabase-schema.sql`: Supabase 数据库建表与策略
- `index.html`: 页面结构
- `styles.css`: 手机优先样式
- `app.js`: 业务逻辑（Supabase + 导出）
- `config.js`: 本地开发可手填配置（Vercel 会在构建时覆盖为环境变量）
- `scripts/build.mjs`: 构建脚本，生成 `dist/`
- `vercel.json`: Vercel 构建与输出目录配置

## 1) 创建 Supabase 项目

1. 打开 [Supabase](https://supabase.com/) 创建项目
2. 在 SQL Editor 执行 `supabase-schema.sql`
3. 在 `Project Settings -> API` 复制：
- `Project URL`
- `anon public key`

## 2) 本地启动（开发）

可直接用任意静态服务器启动当前目录，例如：

```bash
python3 -m http.server 8080
```

然后打开：

- 电脑：`http://localhost:8080`
- 手机：电脑和手机同一局域网时，用电脑局域网 IP 访问（如 `http://192.168.1.20:8080`）

## 3) 配置方式（2选1）

### 方式A：本地手动配置

打开页面后在“云端配置”中填入：

- Supabase URL
- Supabase ANON KEY

点击“保存并连接”。

### 方式B：Vercel 环境变量注入（推荐）

在 Vercel 项目里配置以下环境变量后，页面会自动连接 Supabase，不再显示手动配置区：

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

## 4) Vercel 上线步骤（推荐）

1. 把当前项目推到 GitHub
2. 在 Vercel 里 `Add New -> Project`，导入该仓库
3. 在项目设置里添加环境变量：
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
4. 点击 Deploy（本项目会自动执行 `npm run build`，输出 `dist`）
5. 部署完成后，用 Vercel 分配的域名直接访问（手机和电脑都可用）

## 5) 使用流程（给妈妈）

1. 先到“员工管理”新增员工
2. 到“款式管理”新增款式（工价不确定可以先留空）
3. 在“记账录入”里每天记件数
4. 在“查询与导出”里选查询方式（时间范围/年份/年月）：
- 若导出单个员工：先选员工，点击查询，再点导出 Excel
- 若导出全部员工：直接点击“一键查询并导出所有员工”

## 注意事项

- 当前是“无登录”模式，SQL 中为 `anon` 开放了读写策略，适合小范围私用。
- 如果未来要更安全，可升级为“登录 + 权限控制”。
