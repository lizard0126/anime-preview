# 新番导视发布图片生成（desktop）

「节操新番导视」的发布图片生成工具。读取 `web` 端导出的 JSON 文件，批量渲染并导出用于发布的新番导视图片。

本工具刻意保持了轻量架构：不使用 Electron，只用一个很小的 Node 本地服务加系统自带的 Edge 浏览器完成截图。

## 功能特性

- 导入 `web` 端导出的 JSON，逐部预览渲染效果。
- 左编辑区、右预览区、底部日志的分栏界面，便于快速检查。
- 支持勾选需要导出的番剧，批量生成 PNG。
- 图片排版沿用导视活动的统一样式：斜置标签、竖排标题、视觉图、头像评论、奖牌与底部版权。
- 视觉图、头像、评论图片由本地服务拉取后内嵌，不依赖浏览器跨域。

## 快速开始

```bash
cd desktop
npm install
npm start
```

浏览器打开 `http://127.0.0.1:3100`。

服务默认监听 `127.0.0.1`，端口可通过环境变量覆盖：

```bash
set PORT=3200   # Windows CMD
npm start
```

## 使用流程

1. 在 `web` 端选好季度，点「导出 JSON」。
2. 在本工具点「导入 JSON」，选择刚导出的文件。
3. 在左侧列表勾选需要生成的番剧，点「预览」在右侧查看效果。
4. 点「导出图片」，图片会保存到 `desktop/output/<时间戳>/` 目录。

## 输出说明

- 每张图片宽 800px，高度随评论数量自动变化。
- 文件按 `序号_番剧名称.png` 命名，例如 `001_番剧中文名.png`。
- 每次导出会新建一个以时间命名的目录，不会覆盖之前的输出。

## 输入 JSON 格式

工具读取的 JSON 与 `web` 端导出格式一致：

```json
{
  "title": "新番速递",
  "season": "202610",
  "exportedAt": "2026-12-26T00:00:00.000Z",
  "animes": [
    {
      "title": "番剧中文名",
      "subtitle": "番剧日文名",
      "visual": "https://...",
      "comments": [
        {
          "name": "昵称",
          "qq": "QQ号",
          "avatar": "https://q1.qlogo.cn/...",
          "text": "评论内容",
          "medal": "金牌",
          "images": ["data:image/png;base64,..."]
        }
      ]
    }
  ]
}
```

如果 JSON 中缺少 `visual` 字段（例如旧版本导出的文件），视觉图位置会显示「暂无视觉图」占位，标题和评论仍会正常生成。

## 目录结构

```text
desktop/
├── server.js              # 本地服务入口
├── package.json
├── src/
│   ├── render.js          # 将数据渲染为带内嵌字体的 HTML
│   ├── screenshot.js      # 调用 Edge/Chrome 整页截图
│   └── fonts/             # 标题 / 标签 / 版权字体
└── public/
    ├── index.html
    ├── app.js
    └── styles.css
```

## 技术说明

- 使用 `puppeteer-core` 驱动系统自带的 Edge 或 Chrome，不下载 Chromium。
- 启动时会依次查找 Edge、Chrome 的常见安装路径；找不到浏览器会提示错误。
- 所有图片和字体在生成时内嵌为 base64，生成的 HTML 可独立打开。

## 自定义

- 替换 `src/fonts/` 下的 `label.ttf`、`title.ttf`、`footer.ttf` 即可更换对应字体。
- 修改 `src/render.js` 中的 `buildCss()` 可调整卡片排版与配色。

## 常见问题

**找不到浏览器？**

请确认系统安装了 Edge 或 Chrome。若安装在非默认路径，可在 `src/screenshot.js` 的 `BROWSER_PATHS` 中补充路径。

**生成的图片里视觉图为空？**

说明导入的 JSON 没有 `visual` 字段。请回到 `web` 端重新抓取该季度后再导出，即可带上视觉图等番剧信息。

**端口被占用？**

通过环境变量 `PORT` 更换端口后重新 `npm start`。
