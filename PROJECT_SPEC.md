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

## 共轨预充档签发

固定机位为共轨 LED 墙签发最低预充档。相机、扫描及画面固定，工单指定上电时刻、容量、恒定补给和离散预充档；同轨所有亮组按固定负载耗电，与颜色无关。电量在零至容量内连续变化，净供耗反向才离开所停边界（边界饱和钳制）。各色在自身门槛及以下不发光，门槛至满电倍率线性增至一。逐行对曝光内所属扫描组的真实发光积分，时间轴从上电时刻起算，含开拍前负载影响。拆轨对照按横向各区独立电源及初值计算，沿原非负色值和增益、曝光及底光。取验收点逐色“编码前拆轨值减共轨值”均不超工单下降量的最低档签发；交付共轨图与各区拆轨图；最高档失败则保留已逐档打开/写出的图。不同预充档可因电量到达同一边界而产生相同读数，选择仍取最低合格档。旧模式（条纹预测与分区连拍）照常。

- 最低合格档选择、边界等价读数与失败保留。参见 `node tools/check.js precharge`。
- 工单执行与图像产物：`node tools/precharge.js`（默认写入 `artifacts/precharge/`，支持 `--order`、`--out`）。
- 领域模块：`domain/rail.js`（电量轨迹、边界钳制、倍率与解析积分）、`domain/precharge-order.js`（内置工单）、`domain/precharge.js`（校验、逐档验收、成像）；Node PNG 编码见 `tools/png-write.js`，交付编排见 `tools/precharge-deliver.js`。
- HTTP：`GET /api/scanline-beacon/precharge-order`、`POST /api/scanline-beacon/precharge`；页面 `/web/precharge.html`。
