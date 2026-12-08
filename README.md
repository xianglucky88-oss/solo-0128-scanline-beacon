# 频闪条纹台

导入 LED 墙静帧，根据显示周期、行组 PWM 和摄像逐行曝光积分，生成条纹预测及行覆盖曲线。

## Linux 启动

需要 Node.js 20 或更新版本。前端为原生 HTML、CSS、JavaScript，后端使用 Node 标准库。无需拉取 npm 依赖。

```sh
npm run build
npm run check
npm start
```

在浏览器打开 `http://127.0.0.1:4128`。页面预载内置示例，可编辑 JSON 后应用，也可保存当前有效输入或导出产物。`HOST` 和 `PORT` 可覆盖监听地址。

用 `GET /api/scanline-beacon/demo` 取得有版本号的完整示例。`POST /api/scanline-beacon/run` 读取同格式 JSON，交付结果和过程证据。HTTP 结果里的像素或音频字节以数组表达。请求体和本地导入上限为 4 MB。

`npm run check` 按生产运算入口执行有界算例。自动化测试套件暂缓。业务细节见 `PROJECT_SPEC.md`。

## 分区连拍相位规划

横向连续分区独立设置刷新率、相位和扫描顺序；对候选触发、连拍时刻和三个抖动采样点进行周期积分。按最差损失与平均损失排序，损失包含条纹差、拼缝差、暗区比例及理想曝光偏差。输出推荐候选以及最差采样帧的实际成像和分区裁切计数。抖动极值以离散采样估计。

页面点击“载入进阶示例”，也可从 `GET /api/scanline-beacon/study-demo` 获取配置，再交由原计算接口。`study` 为可选参数。

## 共轨预充档签发

固定机位（相机、扫描、画面沿用内置示例）按工单选择最低离散预充档：工单给出上电时刻、容量、恒定补给、各色发光门槛、离散预充档、验收点与编码前下降量；同轨亮组按固定负载耗电且与颜色无关。电量在 `[0, 容量]` 内连续变化，边界饱和钳制，净供耗反向才离开所停边界；各色在门槛及以下不发光，门槛到满电倍率线性增至一。逐行对曝光窗内所属扫描组的真实发光积分（从上电时刻起算，含开拍前负载），拆轨对照按横向各区独立电源与初值计算，色值、增益、曝光、底光沿用原实验。在验收点逐色比较“编码前拆轨值 − 共轨值”，取全部不超过工单下降量的最低档；不同档可能因电量到达同一边界而读数相同，并列时仍取最低档；最高档失败时保留已逐档写出的图像。

```sh
node tools/precharge.js                 # 用内置工单生成产物到 artifacts/precharge/
node tools/precharge.js --order wo.json --out out/precharge
node tools/check.js precharge           # 领域算例与交付链路检查
```

产物：`common-rail.png`（签发档共轨图）、`split-rail.png`（拆轨合成图）、`zone-*.png`（各区拆轨裁切图）、`zones-contact.png`（拼版总览）、`levels/tier-*.png`（逐档共轨图，失败也保留）、`decision.json`（逐档逐验收点逐色证据）、`work-order.json`、`签发报告.md`。服务接口：`GET /api/scanline-beacon/precharge-order` 取内置工单，`POST /api/scanline-beacon/precharge` 提交工单 JSON 返回完整结果；浏览器页面 `http://127.0.0.1:4128/web/precharge.html`。旧的条纹与连拍流程保持不变。
