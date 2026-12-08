# 频闪条纹台产品规格

导入 LED 墙静帧，根据显示周期、行组 PWM 和摄像逐行曝光积分，生成条纹预测及行覆盖曲线。

## 业务规则

时间统一为毫秒。每个周期分割给相同长度的扫描组时隙，点亮时间为时隙长度乘 duty。计算相机每行时间范围内与周期性点亮窗口的交集；先在线性域按覆盖率和增益成像，再编码到屏幕 RGB。均匀参照采用 duty / groups。

## 职责与流程

浏览器与 Node HTTP 服务共享 `domain/run.js`，校验、领域计算、产物整理由各自模块负责。浏览器的计算在线程中执行，读取失败时保留上一次有效结果。示例与导入走同一入口。

- 短曝光条纹预测。参见 `node tools/check.js flicker`。
- 整周期曝光精确均匀。参见 `node tools/check.js fullperiod`。
- 熄屏时无亮灯覆盖。参见 `node tools/check.js dark`。
- 相隔整周期的触发等价。参见 `node tools/check.js phase`。
- 反向读出改变逐行曝光。参见 `node tools/check.js readout`。
- 全局快门无读出起点差。参见 `node tools/check.js global`。
- 显示反向改变首行组别。参见 `node tools/check.js scan`。
- 拒绝超过墙面高度的扫描组数。参见 `node tools/check.js groups`。
- 无相机增益只剩环境光。参见 `node tools/check.js gain`。
- 相位比较以当前实验为起点。参见 `node tools/check.js sweep`。

自动化测试套件暂缓，随仓提供有界的生产流程检查命令。

## 分区连拍相位规划

横向连续分区独立设置刷新率、相位和扫描顺序；对候选触发、连拍时刻和三个抖动采样点进行周期积分。按最差损失与平均损失排序，损失包含条纹差、拼缝差、暗区比例及理想曝光偏差。输出推荐候选以及最差采样帧的实际成像和分区裁切计数。抖动极值以离散采样估计。

页面点击“载入进阶示例”，也可从 `GET /api/scanline-beacon/study-demo` 获取配置，再交由原计算接口。`study` 为可选参数。

- 连拍候选按最差及平均损失排序。参见 `node tools/check.js burst_rank`。
- 全黑分区保持环境光。参见 `node tools/check.js burst_zero`。
- 横向分区必须完整覆盖画幅。参见 `node tools/check.js burst_partition`。
- 整数周期曝光消除异步差异。参见 `node tools/check.js burst_period`。
- 抖动风险与零抖动对比。参见 `node tools/check.js burst_jitter`。

## 分区连拍整数档叠合

工单给至多八个触发、选片上限、总权重档数（1 至 64）、验收矩形及线性色差上限。选片各至少一档且共用全图权重，档数合计为总权重档数。逐片按真实亮窗、逐行曝光、原增益及底光产生传感读数，超过满幅的部分先丢掉（读数按满幅保留），再按档数在线性域混合，叠合后才编码到屏幕 RGB。

选片在验收矩形内任一色道超满幅则该组合无效；区外饱和不影响有效性，但按原片、位置和通道标记。参考用相同图案、相机和传感限幅，灯取理想平均（各分区 duty / groups）。验收区最大绝对线性色差不得超过工单上限。

组合排序为误差最小，再取片数少、原序号序列小、权重序列小。无解时报明确原因；可查每片原片（含饱和计数与编码预览）与档数，预览与下载同图。搜索在墙钟时限内保证终止，常规工单为精确解，触发时限时退回当前最优可行组合并标记。

页面点击“载入叠合工单”，也可从 `GET /api/scanline-beacon/blend-demo` 获取配置，再交由 `POST /api/scanline-beacon/run`（输入以 `blend` 字段携带工单）。`blend` 为可选参数，旧连拍与基础实验保持不变。

- 整数档叠合给出可行组合并标记区外饱和。参见 `node tools/check.js blend_demo`。
- 验收区内超满幅则组合无效并报因。参见 `node tools/check.js blend_clip`。
- 色差超上限标记不可行但仍给最优组合。参见 `node tools/check.js blend_tolerance`。
- 并列时取片数少、序号小、权重序列小并拒绝越界。参见 `node tools/check.js blend_tiebreak`。
- 选片序号严格递增且结果可复现。参见 `node tools/check.js blend_order`。
