# 从演示到 WorkBuddy 工作区

## 快速预填

在网页按客户需求生成工作台，点「去 WorkBuddy 搭建」，核对指令后打开桌面客户端。默认仅附场景指令与必要数值参数。要带入具体目标或自定义环节，请先脱敏，勾选附上需求并重新检查内容。链接可能写入系统历史。网页无法判断客户端是否执行任务。链接未生效、过长或被截断时复制完整内容即可。

2026-12-14 在 macOS Chrome 和 WorkBuddy 5.12.3 用自媒体公开示例核对了输入框的开头与末尾。此次只预填，没有发送或调用外部账号。

## 交付清单

| 交付物 | 如何使用 | 怎样验收 |
| --- | --- | --- |
| 场景包 | 解压到全新受信任目录。阅读 HOWTO.md，运行 node server.mjs | 打开 http://127.0.0.1:17862 核对需求与预设。若端口已占用，先停止原演示服务 |
| task.md | 在 WorkBuddy 指定解压目录，核对并提交任务 | 检查可运行页面、产物与未接入项，不能只看生成说明 |
| expert.md | 在“我的专家 → 创建专家”粘贴配置，核对模型和权限 | 用示例请求检查角色是否执行约定流程 |
| poc-*.zip | 单独上传这个内层 Skill ZIP，外层场景包不能直接安装 | 检查技能列表，在新任务用虚构材料验证 |
| connector.mjs | 在包目录运行 node connector.mjs --config 获得本机绝对路径配置。在支持 stdio 的客户端添加自定义 MCP，保留已有配置 | 检查 tools/list 返回下列四个工具，再单独试调用。客户端版本或组织策略可能限制接入 |

## 四个本机工具的试题

| 工具 | 调用参数 | 预期 |
| --- | --- | --- |
| plan_clip | {"start":1,"end":4,"duration":12,"ratio":"9:16","mute":false} | 3 秒、540×960 的剪辑计划 |
| plan_posts | {"topic":"门店活动","date":"2026-12-31"} | 3 个渠道，次日进入 2027 年 |
| review_stock | {"rows":[["CUP",70,25,5]],"days":14} | 补 110 件 |
| check_flow | {"steps":["登记","检测","交付"],"stage":1,"action":"back","reason":"缺件"} | 回到编号 0 的登记环节 |

命令行连接器使用标准输入输出，无需 API 密钥。仅做结构化计算，不读取本地文件、不接入私有 ERP、不替用户发布或审批。客户端接入应在客户批准的测试空间内核实。单机演练结果不能替代账号权限、审计、稳定性和生产数据验证。

## 视频成片复核

网页下载剪辑单 clip.json，准备已获授权的本地原片。在包含 render.mjs 的目录执行以下命令，需提前准备 FFmpeg、FFprobe 和 libx264。

~~~sh
node render.mjs dawn.mp4 clip.json
ffprobe -v error -show_entries stream=codec_name,width,height,duration -of csv cut.mp4
~~~

请确保原片覆盖整个时间段。程序不覆盖已存在的 cut.mp4。默认导出有声时保留存在的音轨。单段居中裁切可能截断边缘字幕，逐帧核对后再交付。

## 官方参考

[个人专家与开发规范](https://open.workbuddy.cn/docs/expert) · [技能目录与字段](https://open.workbuddy.cn/docs/skill) · [连接器规范](https://open.workbuddy.cn/docs/connector)
