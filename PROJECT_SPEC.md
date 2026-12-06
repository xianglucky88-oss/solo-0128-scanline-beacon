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
