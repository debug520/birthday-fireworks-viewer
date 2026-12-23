# 生日烟花 · Birthday Fireworks

[打开生日贺卡](https://birthday-fireworks-viewer.onrender.com/) · [管理相册](https://birthday-fireworks-viewer.onrender.com/album-admin)

一张可以用手势翻看照片的生日贺卡。点击「打开生日惊喜」，日历翻到生日当天，光点汇聚成蛋糕。片尾的烟花持续绽放，照片随手势浮现在蛋糕里，祝福和署名始终留在画面中。

## 如何看照片

等到「再看一次」按钮出现，就可以操作照片。手机竖屏时，祝福显示在蛋糕下方。电脑横屏时，祝福和蛋糕并排显示。

| 动作 | 效果 |
| --- | --- |
| 张开手掌，保持片刻 | 显示照片 |
| 向左挥手 | 下一张，末尾回到第一张 |
| 向右挥手 | 上一张 |
| 拇指和食指捏合或分开 | 缩小或放大当前照片 |
| 握拳 | 收起照片 |

停止操作约 4.5 秒后，照片自动淡出，蛋糕继续播放。点击「再看一次」可以从头播放贺卡。

**不方便使用摄像头时**，在蛋糕上左右滑动、用鼠标拖动或按键盘左右方向键，也能显示并切换照片。

手势识别需要摄像头权限。浏览器使用本地加载的 MediaPipe Hand Landmarker 处理视频帧，前端不会把摄像头画面上传到相册。页面进入后台或重新播放时会停止摄像头。

## 更新相册

1. 登录[相册后台](https://birthday-fireworks-viewer.onrender.com/album-admin)，选择要上传的照片。
2. 上传完成后，在后台确认缩略图已经出现。
3. 回到贺卡片尾，向左滑动查看照片。页面在前台时每分钟刷新一次照片清单，无需重新部署。

照片会按蛋糕轮廓裁切，建议使用主体居中、四周留有空间的图片。**访客无需登录即可查看相册照片**，请只上传适合公开展示的内容。管理密码和会话密钥应保存在后端配置中。

## 本地运行

在仓库根目录解压资源，再启动静态服务器。以下命令需要 Python 3。

```sh
python -m zipfile -e birthday-assets.zip .
python -m http.server 8000 --bind 127.0.0.1
```

浏览器打开 [http://127.0.0.1:8000](http://127.0.0.1:8000)。解压后应能看到 `assets/birthday.mp4`、`assets/birthday-lite.mp4` 和 `assets/hand/`。

本地静态服务器可以预览开场、视频、祝福和重播。照片和上传功能依赖独立的相册服务。仅启动静态服务器时，访问 `/api/photos` 会返回 404，贺卡仍可播放。

## 部署到 Render

线上前端使用 Render Static Site，分支为 `main`，发布目录为 `dist`。构建命令如下。

```sh
mkdir -p dist && cp index.html app.js style.css gallery.mjs hand-gestures.mjs dist/ && unzip -q -o birthday-assets.zip -d dist && test -s dist/assets/hand/hand_landmarker.task
```

相册由独立后端提供。迁移站点时，需要将以下同源路径转发至相册服务，并同步更新后端允许的站点来源。请保留请求方法、上传内容和登录 Cookie。

| 路径 | 用途 |
| --- | --- |
| `GET /api/photos` | 返回照片列表，每项包含 `src` |
| `GET /photos/<id>.jpg` | 读取照片，文件名为 64 位小写十六进制 ID |
| `/album-admin` 和 `/album-admin/*` | 提供管理页面、静态资源、登录、退出和上传 |

## 修改贺卡

| 文件 | 负责内容 |
| --- | --- |
| [index.html](./index.html) | 标题、收件人、竖屏祝福和署名 |
| [style.css](./style.css) | 手机与电脑布局、照片轮廓、淡入淡出 |
| [app.js](./app.js) | 开场烟花、视频清晰度选择、取景和片尾循环 |
| [gallery.mjs](./gallery.mjs) | 相册加载、照片切换、缩放和摄像头管理 |
| [hand-gestures.mjs](./hand-gestures.mjs) | 手部关键点识别与手势判定 |
| `birthday-assets.zip` | 视频、封面、片尾图片和手势模型 |

更换收件人时，记得检查视频和图片中已经嵌入的姓名、年龄与祝福。只修改 HTML 会让竖屏文字和原视频内容不一致。替换视频后，还要检查 `app.js` 中的取景与循环时间点。

发布前可分别用手机竖屏和电脑横屏播放一遍，检查日历是否完整、蛋糕是否居中、祝福是否可读，以及照片淡出后视频能否平滑循环。
