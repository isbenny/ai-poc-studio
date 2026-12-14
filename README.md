# PoC Studio · 企业 AI 工作台搭建与验证

**现场接需求，跑一遍业务，带走能继续用的工作台。** 从一段原片、一场活动或一批 SKU 开始，做出客户能检查的产物。

[打开搭建台](https://isbenny.github.io/ai-poc-studio/) · [下载本机版](https://github.com/isbenny/ai-poc-studio/releases/latest/download/poc-studio.zip) · [接入 WorkBuddy](WORKBUDDY.md) · [架构与成本](DESIGN.md)

Local-first AI pilot studio for enterprise demos. Run an interactive workflow, review outputs, and take home an offline workspace, a WorkBuddy skill and a read-only MCP server. No package install or analytics. MIT.

| 点击体验 | 可操作的流程 | 带走的结果 |
| --- | --- | --- |
| [视频剪辑](https://isbenny.github.io/ai-poc-studio/?demo=video) | 品牌片、带货切片、课程精剪。换素材，选入出点，对比原片与横竖裁切 | 浏览器导出 MP4 或 WebM，剪辑单可交给 FFmpeg |
| [自媒体工作台](https://isbenny.github.io/ai-poc-studio/?demo=media) | 活动矩阵、新品种草、案例复盘。分渠道改稿、生成封面和审稿 | PNG 封面与已确认排期 CSV |
| [电商工作台](https://isbenny.github.io/ai-poc-studio/?demo=shop) | 库存预警、大促、短周期补货。试改销量和在途量，再单独确认 | 核对过的采购草稿 CSV |
| [流程搭建](https://isbenny.github.io/ai-poc-studio/?demo=flow) | 维修、采购、项目交付。使用 → 自定义 2–8 个环节，模拟推进和退回 | 演练流水 CSV |

## 带去见客户

1. 输入“从最近七天销量计算，备货 14 天”或选一个模板。网页按关键词和参数匹配工作台。没有匹配时用流程搭建，可写“受理 → 上门 → 客户签收”。开放式定制交给 WorkBuddy 继续搭建。
2. 用虚构样例或获授权的脱敏副本现场操作。比如销量 70、库存 25、在途 5 的商品，目标从 7 天调到 14 天，补货建议从 40 件变为 110 件。参数一改，旧确认自动撤销。
3. 在本机版调用 Ollama 生成执行建议或渠道草稿，记录模型和耗时。浏览器裁切、库存计算、封面绘制无需模型。客户端未接入时，演示不能当成实际系统集成。
4. 点击「去 WorkBuddy 搭建」预览指令，或下载场景包复用已搭好的项目。按[交付清单](WORKBUDDY.md)配置专家、单独上传 Skill、按需启用本机连接器。没有自动发送或远程安装。
5. 在现场验收里记录判定，按客户真实业务量修改成本，打开客户报告打印。汇总不附客户原片、稿件或 SKU 明细。每条记录的业务单位需在会谈中约定。

## 适用边界

用于单机售前试点，暂不包含多人权限、正式审批、平台发稿、ERP 下单和真实账号授权。视频是单段居中裁切，浏览器按实时速度录制，精确交付建议复查 FFmpeg 结果。客户素材不会随场景包分发，需求原文和流程参数会写入包中，请先脱敏。清空会话不删除已下载文件。

## 继续使用字段评测

[字段评测](https://isbenny.github.io/ai-poc-studio/#lab) 保留了第一版的原文核对能力。客户说“R760 服务器需要 2 台，最好在 3 周内到货”。模型有一次只返回了“2”。如果报价系统要求单位，这一条就得返工。

# PoC Studio · AI 场景验证台

**把客户带来的三条询价跑一遍，再决定值不值得买算力。**

[在线试用](https://isbenny.github.io/ai-poc-studio/) · [下载本机版](https://github.com/isbenny/ai-poc-studio/releases/latest/download/poc-studio.zip) · [现场手册与架构](DESIGN.md) · [提交脱敏反例](https://github.com/isbenny/ai-poc-studio/issues/new)

A local-first AI pilot workbench for presales teams. Compare rule-based extraction with Ollama or a manually imported WorkBuddy run, check source evidence, and model the cost of ownership. No build step or analytics. MIT.

> 客户说“R760 服务器需要 2 台，最好在 3 周内到货”。模型有一次只返回了“2”。如果报价系统要求单位，这一条就得返工。点击结果编号查看原文，标为「需返工」，再看这笔额外人工如何改变采购判断。

## 十分钟验证一次业务需求

1. 选一个场景。先用三条虚构示例，再换成获授权的脱敏样本。每行一笔，或导入带「原文」列的 UTF-8 CSV。支持 TXT、Markdown，每批最多 30 条、每条 1200 字符、文件 256 KB。
2. 选择引擎。网页默认在浏览器中运行**规则基线**。本机版可选已安装的 Ollama 模型。WorkBuddy 模式打开任务后手动粘贴脱敏资料，再把 JSON 数组粘回本站。跳转只带场景指令。
3. 点击行号复查原文，判断通过、需返工或不可用。模型字段若无法在本条原文中逐字找到会被拦下。原文中出现的字也可能关联错对象，仍要人工判断。
4. 打开 [成本测算](https://isbenny.github.io/ai-poc-studio/#cost)，填客户报价、插座功率、业务量、复核耗时和兑现比例。全部复核后可手动采用本批回退率。试着把工时兑现设为 0，再比较回本周期。
5. 打开客户报告，打印或存成 PDF。报告不含业务原文或字段值。结果 CSV 含提取值，留在授权范围内。离场前清空会话并清理剪贴板和下载文件。

| 场景 | 核对字段 | 值得专门试的反例 |
| --- | --- | --- |
| 销售询价 | 产品型号、数量、交期 | 只问价格，未给交货时间 |
| 售后工单 | 型号、故障、诉求 | 缺型号仍有故障和服务诉求 |
| 会议待办 | 负责人、事项、截止时间 | “小周”是人名，负责人也可能待定 |
| 订单交付 | 订单号、物流单号、配送状态 | 待发货时尚无运单 |

## 本机运行

安装 [Node.js 22+](https://nodejs.org/) 和 [Ollama](https://ollama.com/)，准备一个支持结构化输出的本地模型。提前下载和预热模型，隔离环境可离线运行。无需 npm install。

~~~sh
git clone https://github.com/isbenny/ai-poc-studio.git
cd ai-poc-studio
node server.mjs
~~~

也可解压发布包，在解压目录运行同一命令，或使用 Windows 的 start.bat、macOS 的 start.command。访问 [http://127.0.0.1:17862](http://127.0.0.1:17862)，从「规则基线」下拉框选模型。结束时按 Ctrl+C。若模型未出现，检查本机 11434 端口和 ollama list，点击「检查模型」。未启动 Ollama 也能运行规则和测算。

## 实测与复现

2026-12-14，本机 qwen3:4b 逐条处理 12 条公开虚构样本，全部返回结构化结果，**32/36 个字段与手写目标逐字一致**。含应为空的字段，样本也用于调整提示词，不能推断生产准确率。没有在 DGX Spark 或 GX10 上做性能测试。

| 场景 | 一致字段 | 观察到的问题 |
| --- | ---: | --- |
| 销售 | 9/9 | 第一轮漏掉数量单位，补充字段约束后复测通过 |
| 售后 | 7/9 | “显示器黑屏，麻烦安排换货。”返回三个空值 |
| 会议 | 7/9 | 事项带入了时间，未定负责人被填成“待定” |
| 交付 | 9/9 | 样本覆盖有限，仍需测试多运单和撤销 |

~~~sh
node --test test.mjs studio.test.mjs
# 本机服务运行时另开终端，使用这组公开样本
node verify-local.mjs qwen3:4b
~~~

[测试目标](fixture.mjs) · [模型调用](server.mjs) · [计算公式和字段规则](core.mjs) · [Awesome WorkBuddy](https://github.com/isbenny/awesome-workbuddy)

请只提交虚构或充分脱敏的最小复现。欢迎增加新行业样本、字段规则和测试。不得上传真实客户资料、合同、密钥或生产日志。
