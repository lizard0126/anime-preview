# 节操新番导视（anime-preview）

面向「天央动漫社·节操部」新番导视活动的一套工具，包含两个相互配合的独立子项目：

- `web/` —— 评论收集服务。社团成员在浏览器里填写对新番的评论，数据实时同步，并可导出为 JSON。
- `desktop/` —— 发布图片生成工具。读取 `web` 端导出的 JSON，批量渲染并导出用于发布的新番导视图片。

## 整体工作流

```text
[web 端] 抓取季度番剧列表
              │
              ▼
[web 端] 成员填写评论（实时同步）
              │
              ▼
[web 端] 按季度导出 JSON
              │
              ▼
[desktop 端] 导入 JSON → 预览 → 导出图片
```

## 目录结构

```text
anime-preview/
├── web/                      # 评论收集服务（Express + SQLite）
│   ├── api/
│   │   ├── server.js         # 服务入口，默认监听 127.0.0.1:2222
│   │   ├── db.js             # SQLite 数据库初始化
│   │   ├── handlers/         # 抓取番剧列表
│   │   └── routes/           # 评论 / 同步 / 导入导出 / 季度数据
│   └── public/               # 前端页面（原生 JS 单页应用）
│
└── desktop/                  # 发布图片生成工具（Node + puppeteer-core）
    ├── server.js             # 本地服务，默认监听 127.0.0.1:3100
    ├── src/                  # HTML 渲染、Edge 截图、字体
    └── public/               # 工具界面
```

## 快速开始

两个子项目相互独立，可以分别运行。一般流程是先在 `web` 端收集并导出评论，再到 `desktop` 端生成图片。

### 1. 启动 web 端

```bash
cd web
npm install
npm start
```

浏览器打开 `http://127.0.0.1:2222`。

### 2. 启动 desktop 端

```bash
cd desktop
npm install
npm start
```

浏览器打开 `http://127.0.0.1:3100`。

## 环境要求

- Node.js 18 或更高版本
- npm 9 或更高版本
- 生成图片需要系统安装 Edge 或 Chrome（Windows 10/11 默认自带 Edge）

## 子项目说明

- [web 端 README](web/README.md)
- [desktop 端 README](desktop/README.md)

## 数据交换格式

`web` 端导出的 JSON 与 `desktop` 端导入的 JSON 结构一致，以番剧标题为匹配依据：

```json
{
  "title": "新番速递",
  "season": "202610",
  "exportedAt": "2026-12-26T00:00:00.000Z",
  "animes": [
    {
      "title": "番剧中文名",
      "subtitle": "番剧日文名",
      "type": "TV",
      "tags": ["标签"],
      "visual": "https://...",
      "staff": "制作信息",
      "cast": "声优信息",
      "broadcast": "放送时间",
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
