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

`GET /api/scanline-beacon/study-demo` 提供分区连拍进阶示例，`GET /api/scanline-beacon/blend-demo` 提供整数档叠合工单示例；二者都可直接交回 `POST /api/scanline-beacon/run`。叠合工单放在输入的 `blend` 字段，按总权重档数混合多张原片的线性传感读数，叠合后才编码，并对区外饱和按原片、位置和通道标记。

`npm run check` 按生产运算入口执行有界算例。自动化测试套件暂缓。业务细节见 `PROJECT_SPEC.md`。

## 分区连拍相位规划

横向连续分区独立设置刷新率、相位和扫描顺序；对候选触发、连拍时刻和三个抖动采样点进行周期积分。按最差损失与平均损失排序，损失包含条纹差、拼缝差、暗区比例及理想曝光偏差。输出推荐候选以及最差采样帧的实际成像和分区裁切计数。抖动极值以离散采样估计。

页面点击“载入进阶示例”，也可从 `GET /api/scanline-beacon/study-demo` 获取配置，再交由原计算接口。`study` 为可选参数。
