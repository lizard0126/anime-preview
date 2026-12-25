# 新番导视评论收集（web）

「节操新番导视」的评论收集端。社团成员在浏览器里选择季度、填写对新番的评论，评论会实时同步到所有在线成员，并可导出为 JSON 交给图片生成工具使用。

## 功能特性

- 按季度代码从 yuc.wiki 抓取番剧列表，并解析标题、类型、标签、视觉图、制作、声优等信息。
- 抓取后的季度数据会持久化保存，下次打开页面直接从本地加载，无需重复抓取。
- 季度选择采用下拉菜单，可随时在已保存的季度之间切换。
- 评论按「番剧标题 + 昵称」唯一存储，支持头像、奖牌（金/银/黑）和图片附件。
- 通过 SSE 实时同步评论，多人同时打开页面也能看到彼此的最新改动。
- 支持按当前季度导出 JSON，以及导入历史 JSON 合并评论。

## 快速开始

```bash
cd web
npm install
npm start
```

浏览器打开 `http://127.0.0.1:2222`。

服务默认监听 `127.0.0.1`，端口可通过环境变量覆盖：

```bash
set PORT=3333   # Windows CMD
npm start
```

## 使用流程

1. 在顶部输入季度代码（如 `202610`），点击「从 yuc.wiki 抓取」。
2. 抓取成功后，该季度会出现在「季度」下拉菜单中，之后打开页面会自动加载。
3. 填写昵称和 QQ 号（QQ 号会自动生成头像），在右侧给番剧写评论。
4. 评论自动实时同步，点「导出 JSON」即可按当前季度导出数据。

## API 一览

| 方法 | 路径 | 说明 |
| ---- | ---- | ---- |
| GET | `/api/fetch-anime?season=202610` | 从 yuc.wiki 抓取并保存季度番剧列表 |
| GET | `/api/animes/seasons` | 列出已保存的季度及番剧/评论数量 |
| GET | `/api/animes?season=202610` | 读取某个季度已保存的番剧信息 |
| GET | `/api/comments` | 获取评论（可用 `?title=` 过滤） |
| POST | `/api/comments` | 新增或更新评论 |
| DELETE | `/api/comments/:title/:name` | 删除指定番剧下的某条评论 |
| GET | `/api/sync` | SSE 实时同步通道 |
| GET | `/api/transfer/export?season=202610` | 导出评论 JSON（带番剧信息） |
| POST | `/api/transfer/import` | 导入评论 JSON 并合并 |
| GET | `/api/health` | 健康检查 |

## 数据库

数据保存在 `api/data.sqlite`（首次启动自动创建），包含两张表：

- `comments`：评论数据，以 `(anime_title, name)` 为唯一约束。
- `animes`：按季度保存的番剧信息，以 `(season, title)` 为唯一约束。

数据库文件已被 `.gitignore` 排除，不会随代码提交。

## 导出 JSON 格式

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

## 目录结构

```text
web/
├── api/
│   ├── server.js              # 服务入口
│   ├── db.js                  # 数据库初始化
│   ├── handlers/
│   │   └── fetch-anime.js     # 抓取并解析 yuc.wiki
│   └── routes/
│       ├── animes.js          # 季度数据读取
│       ├── comments.js        # 评论增删改查
│       ├── sync.js            # SSE 实时同步
│       └── transfer.js        # JSON 导入导出
└── public/
    ├── index.html
    ├── app.js
    └── styles.css
```

## 注意事项

- 评论图片以 base64 形式直接存入 SQLite，图片较多时数据库体积会较快增长。
- 导出 JSON 需要先在网页端抓取过对应季度，否则 JSON 中不包含视觉图等番剧信息，只有评论。
- 修改后端代码后需要重启 `npm start`，修改前端代码后需要刷新浏览器（建议 Ctrl+F5 清缓存）。
