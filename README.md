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
