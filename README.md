# 600 天 · 像素纪念岛

胡宇航 & 张思雅的 600 天纪念站。整站是一座可以走动的像素小岛：每个进来的人先给自己捏一个像素角色，然后在岛上走、坐船出海、去七个地点；两个人打开同一个网址还能实时看见对方、互相打招呼。内容、照片、心情、心愿都还是原来那套数据。

| 项目 | 值 |
| --- | --- |
| 在一起 | 2025-04-09 |
| 第 600 天 | 2026-11-30 |
| 线上地址 | http://8.137.178.137/ |
| 仓库 | https://github.com/herryhabsburg/600days （公开，main 分支） |
| 服务器目录 | `/var/www/600days` |
| 技术 | 原生 HTML/CSS/JS + Canvas 2D + 零依赖 Node 小服务；无构建、无 npm、无 CDN、无联网字体 |
| 手机 | 375px 宽可以完整玩，点地面走路、点房子进屋 |

---

## 1. 一分钟打开

**只看画面（不需要服务器）**

双击 `index.html`，或双击 `启动本地预览.bat` 再打开：<http://localhost:3001>。

纯前端能看岛、走路、日夜、地图、信、船票、日历；照片/视频/首页照片要连上服务器才有。

**看完整版（能上传、能同步）**

```bash
node server/server.js --static
```

然后浏览器打开 <http://localhost:3001>。第一次运行会自动按 seed 文件生成 `data/*.json`。

**手机上**

直接开 <http://8.137.178.137/>。如果你在电脑上改了代码，先推到 GitHub，再按第 10 节让服务器 `git pull`，手机上 `Ctrl+F5` / 清缓存强刷。

---

## 2. 怎么玩

- **先做自己**：第一次打开会先让你做一个角色——选男孩/女孩、填名字、从 4 个形象里挑一个，点「上岛」。
- **走路**：点地面，你的角色会寻路走过去；电脑上也可以用方向键 / WASD。
- **出海**：只能从码头那条船出海——走到岛南边码头尽头的船旁边，点「出海」（或按 `E`）确认；在海上只能走海面，想上岛必须开回码头这条船旁边，点「上岛」确认。
- **进屋**：点房子，或走到门口按 `E` / 回车；走到门口点一下房子也会直接开。
- **角色**：右上角「角色」可以切换由谁在岛上走、新建角色、改名字/换形象、删角色；不是当前角色的岛民会自己在岛上散步。
- **看见对方**：两个人分别用自己的手机打开同一个网址，就能在岛上看到对方控制的角色和头顶名字；对方走路、坐船、换形象都会同步。
- **互相互动**：点一下对方的角色，会弹出「招手 / 比心 / 送花 / 抱抱」。互动开始后两个人都会站定、面向对方把动作做完（约 3 秒），期间不能移动；屏幕上会出现动作动画、爱心和带进度条的横幅提示。
- **上岛成员**：进岛上木牌的「上岛成员」页，能看到所有来过的人，以及他们现在是在岛上、出海，还是已下线。
- **地图**：右上角「地图」，整座岛缩小，点地图上的房子或下面的地点名会自动走过去。
- **白天 / 夜晚**：右上角切换，晚上有灯光、星星、萤火虫，灯塔光束会扫海面。
- **池塘**：走到池塘边，底部提示「点一下池塘喂鱼」，点水面有鱼跳和水花。
- **贝壳**：沙滩上藏着 3 个会闪光的小贝壳，捡齐会浮出一段隐藏的话。
- **彩蛋**：左上角「600 天」连续点 5 次。
- **三只小狗**：雪纳瑞豆豆、小土狗混柯基妹妹、小土狗混土松花花，头上都有名字；点一下它们会跟你说话，它们也会自己在岛上溜达。

### 你的角色和岛民

角色会存在这台设备的浏览器里（`localStorage` 的 `island-characters` / `island-active-character`）：刷新、关掉浏览器再开，角色还在；换一台设备要重新建一个。

- 第一次打开必须做一个角色才能上岛；
- 右上角「角色」：查看这台设备上创建过的所有角色、切换当前角色、新建、改名字/换形象、删掉；
- 不是当前角色的角色会作为岛民，在岛上单独走路、自己散步；
- 点「角色」里的「换 TA 走」，镜头和小人就会切到那个角色身上。

### 两个人实时同岛

两台设备打开同一个网址（`http://8.137.178.137/`），各自创建角色后就能互相看见：

- 对方的角色、头顶名字、当前位置每 1.5 秒同步一次；对方走路、上船、换形象/名字都会跟着变；
- 点对方的角色，可以 **招手 / 比心 / 送花 / 抱抱**；两个人会同时停下、面向对方把动作做完（约 3 秒），期间不能移动，屏幕上会出现动作动画、爱心和横幅；
- 在线状态由 `server/server.js` 在内存里维护，不写数据库；服务重启、或者离开页面超过 30 秒，对方就会先消失，重新打开页面会自动回来；
- 互动记录只在服务器内存保留最近 60 秒，不保存聊天记录；
- 岛上木牌的「上岛成员」页会列出所有来过的人，状态分为：在岛上 / 出海 / 已下线（超过 30 秒没动静算下线）；
- 角色本身和“当前用哪个角色”仍然存在**各自浏览器**里；服务器只转发实时位置和互动；
- 这个页面是公开可访问的（没有登录），任何人打开都能看到岛上的角色名字，所以别把地址到处发。

### 坐船出海

岛南边有一条木栈道，尽头停着一条小船。

- 在岛上只能走陆地，点海面会提示你去码头；
- 走到船旁边会出现「出海」按钮，点它并确认，角色才会坐船出海；
- 海上只能走海面（比陆地稍快），点岛屿陆地会提示“要上岛得开回码头的船那里”；
- 想上岛，把船开回码头这条船旁边，会出现「上岛」按钮，确认后回到木栈道上；
- 小动物和其他岛民不会下海。

七个地点对应关系：

| 地点 | 原板块 | 里面有什么 |
| --- | --- | --- |
| 岛上木牌 | 首页 600 天 | 第 N 天大字、起止日期、首页照片、换照片 |
| 时光码头 | 我们的故事 | 一张张「船票」，翻页、加船票、撕船票 |
| 回忆照相馆 | 照片墙 | 照片、大图、添加、删除、调顺序 |
| 海边电影院 | 视频角 | 视频列表、播放、添加、删除、调顺序 |
| 双人小屋 | 我们的日常 | 月历 + 两个人每天的心情 |
| 心愿花园 | 未来清单 | 心愿星星、点亮、添加/删除、6 颗星连成爱心 |
| 悄悄话灯塔 | 想对你说 | 打字机打出那封信 |

---

## 3. 文件结构

```text
600/
├─ index.html          # 像素岛首页（正式入口）
├─ island.html         # 旧链接跳转到 index.html
├─ classic.html        # 改版前的旧首页（回滚用，不主动宣传）
├─ content.js          # 所有可改文案：日期、名字、角色形象/三只小狗、信、彩蛋、初始故事/心愿、帮助
├─ pixel.css           # 小岛 UI 样式（HUD、面板、相册、日历、花园、地图）
├─ pixel.js            # Canvas 像素引擎 + 七个地点面板 + 数据接口
├─ style.css / main.js # 旧版整站的样式和脚本（旧内页仍在使用）
├─ story.html 等 6 个   # 旧版内页（我们的故事/照片墙/视频角/日常/未来/信），保留可访问
├─ images/             # 旧版占位图和照片占位
├─ media/              # 上传的照片/视频（uploads/ 和 uploads.json 不进 git）
├─ data/               # 运行数据（* .json 不进 git，seed 文件进 git）
├─ server/server.js    # 零依赖 Node：静态站 + JSON 接口 + 上传
├─ deploy/             # systemd unit 和一键安装脚本
├─ nginx.conf.example  # nginx 参考配置
├─ 启动本地预览.bat
└─ README.md
```

页面里引用的版本号（`pixel.css?v=5`）：改了 `pixel.css` / `pixel.js` / `content.js` 之后，把 `index.html` 里的 `?v=5` 改成 `?v=6`（三处一起改），手机才不会拿旧缓存。

---

## 4. 改文案

几乎全部集中在 `content.js`：

| 字段 | 作用 |
| --- | --- |
| `startDate` | 起始日，天数由浏览器按本地日期实时算，不写死 |
| `names` | 两个人的名字 |
| `title` / `subtitle` / `intro` / `heroNote` | 岛上木牌的文字 |
| `egg` | 连点 5 次「600 天」后出现的话 |
| `letter` | 灯塔里那封一行一句的信（数组） |
| `shellSecret` | 集齐三个贝壳后出现的话 |
| `storySeed` | 没有服务器时显示的初始船票 |
| `planSeed` | 没有服务器时显示的初始心愿 |
| `character` | 创建角色用的文案和 4 个男孩 / 4 个女孩形象的颜色 |
| `pets` | 三只小狗的名字、品种和点它们时说的话 |
| `help` | 「怎么玩」面板里的条目 |
| `locations` | 七个地点的名字、副标题、门口提示 |

改完保存，浏览器强刷（`Ctrl+F5` / 手机清缓存）就能看到。

---

## 5. 换首页照片

进岛 → 点「岛上木牌」（入口木牌）→「换一张」→ 选图 → 输入暗号。

照片会上传到服务器 `media/uploads/`，并把地址写进 `data/settings.json`；点「恢复默认」清掉。手机和电脑看到的是同一张。

---

## 6. 照片和视频

**上传**：进「回忆照相馆」点「＋ 添加照片」，或进「海边电影院」点「＋ 添加视频」，选完文件输入暗号即可；支持一次多选。

- 照片：jpg / png / webp / gif 等，单张 ≤ 20MB；
- 视频：mp4 等浏览器能放的格式，单个 ≤ 200MB；
- 存服务器 `media/uploads/`，索引在 `media/uploads.json`；
- 照片/视频卡片右上角：`◀ ▶` 调顺序，`×` 删除；顺序也会存服务器；
- 大图/播放：点照片或视频卡片。

> 手机上发视频建议先用手机压缩一下，200MB 以内；上传时保持页面在前台。

---

## 7. 故事 / 日常 / 心愿

- **时光码头（故事）**：点「＋ 加一张船票」填日期、标题、一句话；「撕掉这张」删除当前票。
- **双人小屋（日常）**：点日历上的任意一天，在「宇」「思」两个输入框里各写一句，点到别处自动保存；有心情的日子下面会有一个蓝点一个粉点。
- **心愿花园（清单）**：点星星点亮，再点一次取消；输入框里写新的心愿点「种一颗星」；`×` 移除。点亮 6 个后上面的心会发光。

这三个写操作都不需要暗号；照片/视频的上传删除、顺序、首页照片、故事增删需要暗号。

---

## 8. 数据存在哪

| 内容 | 位置 | 进 git 吗 |
| --- | --- | --- |
| 照片/视频文件 | `media/uploads/` | 不进（.gitignore） |
| 照片/视频索引 | `media/uploads.json` | 不进 |
| 首页照片设置 | `data/settings.json` | 不进 |
| 故事 | `data/stories.json` | 不进 |
| 每日心情 | `data/checkins.json` | 不进 |
| 心愿清单 | `data/plans.json` | 不进 |
| 初始数据 | `data/*.seed.json` | 进 |

服务器上的真实数据都在 `/var/www/600days/media/` 和 `/var/www/600days/data/`，**更新代码不会覆盖**（`git pull` 只更新进 git 的文件）。

---

## 9. 本地预览

```bash
# 在 E:\600
node server/server.js --static
# 打开 http://localhost:3001
```

或者双击 `启动本地预览.bat`（Windows，会自动开浏览器）。

- 不启动 Node、直接双击 `index.html`：可以用键盘/点击走路，但照片、上传、同步都不可用；
- 改了 `pixel.js` / `pixel.css` 手机看不到变化：先强刷，还不行就把 `index.html` 里的 `?v=5` 改成 `?v=6`。

---

## 10. 部署 / 更新

前置：服务器已装 nginx、git、Node（v20），`600days-api` 已由 `deploy/install-api.sh` 装好并随系统启动，nginx 把 `/api/` 反代到 `127.0.0.1:3001`。

**日常更新（只改前端）**

```bash
# 本机
git add -A
git commit -m "更新像素岛"
git push origin main

# 服务器
cd /var/www/600days
sudo git pull
```

然后手机/电脑强制刷新。**只改前端不用重启 Node 服务。**

**什么时候要重启**

- 改了 `server/server.js`、`deploy/` 或环境变量（`EDIT_CODE` / `PORT`）→ `sudo systemctl restart 600days-api`；
- 只改了 html/css/js/content/图片 → 不用重启。

> v7（实时同岛）改了 `server/server.js`，**拉完必须重启一次 API**，否则看不到对方：

```bash
cd /var/www/600days
sudo git pull
sudo systemctl restart 600days-api
curl -s http://127.0.0.1:3001/api/health
```

**先备份再更新（推荐）**

```bash
cd /var/www/600days
sudo mkdir -p /root/600days-backup
sudo tar czf /root/600days-backup/data-$(date +%Y%m%d-%H%M).tar.gz media/uploads media/uploads.json data
sudo git pull
```

**第一次部署 / 换服务器**

1. `git clone https://github.com/herryhabsburg/600days.git /var/www/600days`
2. `sudo bash deploy/install-api.sh`（会建目录、写 systemd、启动服务、健康检查）
3. 把 `nginx.conf.example` 拷到 `/etc/nginx/conf.d/600days.conf`，改 `root /var/www/600days;` 和 `server_name`，`sudo nginx -t && sudo systemctl reload nginx`
4. 安全组放行 80 / 443
5. `curl http://127.0.0.1:3001/api/health` 应返回 `{"ok":true,...}`

nginx 关键点（详见 `nginx.conf.example`）：

```nginx
root /var/www/600days;
location /api/ {
  proxy_pass http://127.0.0.1:3001;
  client_max_body_size 200m;
  proxy_request_buffering off;
}
```

---

## 11. 备份和恢复

**备份（在服务器）**

```bash
cd /var/www/600days
sudo mkdir -p /root/600days-backup
sudo tar czf /root/600days-backup/data-$(date +%Y%m%d-%H%M).tar.gz media/uploads media/uploads.json data
ls -lh /root/600days-backup
```

**恢复**

```bash
cd /var/www/600days
sudo tar xzf /root/600days-backup/data-20261129-1200.tar.gz
sudo chown -R www-data:www-data media data
sudo systemctl restart 600days-api
```

建议每次大改前备份一次；数据量小，备份包一般几百 KB 到几 MB。

---

## 12. 回滚旧版

改版前的整站都还在：

- 旧首页：<http://8.137.178.137/classic.html>
- 旧内页：`story.html` / `gallery.html` / `videos.html` / `daily.html` / `future.html` / `letter.html`

如果只想临时给某个朋友看旧版，把地址换成 `classic.html` 即可。

真要整体回滚，用 git 把 `index.html` 换回旧版（旧版内容在 `classic.html`，或在 git 历史里）：

```bash
cd /var/www/600days
sudo git log --oneline | head
# 找到改版前的提交，比如 d838583，然后：
sudo git checkout d838583 -- index.html
sudo systemctl reload nginx
# 想恢复新版：sudo git checkout main -- index.html
```

---

## 13. 暗号

上传、删除、调顺序、换首页照片、增删故事需要暗号。

- 默认暗号：`600days`
- 修改方式：服务器上编辑 `/etc/systemd/system/600days-api.service` 里的 `Environment=EDIT_CODE=...`，然后：

```bash
sudo systemctl daemon-reload
sudo systemctl restart 600days-api
```

暗号只存在服务器环境变量里，前端不会写死；输一次浏览器会记住，输错会重新问。

---

## 14. 常见问题

**Q1：改了页面，手机上还是旧的？**
先强刷；还不行，把 `index.html` 里 `pixel.css?v=5` / `pixel.js?v=5` / `content.js?v=5` 改成 `?v=6`，推送、`git pull` 后再看。

**Q2：照片/视频传不上去？**
先看 `http://8.137.178.137/api/health` 是不是 200；502 就是 Node 服务没跑（见 Q5）。再看单文件大小是否超 20MB / 200MB。

**Q3：传完自己看得到，对方看不到？**
确认对方打开的是 `http://8.137.178.137/`，不是本地文件。

**Q4：大图/视频点了没反应？**
照片/视频存服务器；本地双击 `index.html` 没有后端，会显示空状态。用 `node server/server.js --static` 打开本地版。

**Q5：为什么点海面不会出海？**

出海只能在码头那条船旁边选「出海」，在岛上点海面会提示你去码头。坐船时想上岛，也要开回码头那条船旁边选「上岛」。

**Q6：互动的时候为什么不能动？**

点对方角色发起招手/比心/送花/抱抱后，两个人会站定把动作做完（约 3 秒），这是设定；等横幅消失就能继续走。

**Q7：在岛上看不到对方？**

1. 两边都要把页面强刷到最新版（v7）：手机浏览器清缓存或 `Ctrl+F5`；
2. 服务器上执行过 `sudo systemctl restart 600days-api`（v7 改了服务端，没重启就还是旧接口）；
3. 打开 `http://8.137.178.137/api/health` 应是 200；
4. 两个人要用**不同设备/浏览器**，同一浏览器多标签会共用同一个当前角色；
5. 对方离开页面超过 30 秒会先消失，重新打开就会回来。

**Q8：`/api/health` 返回 502？**
服务器上执行：

```bash
sudo systemctl status 600days-api --no-pager
sudo systemctl restart 600days-api
sudo journalctl -u 600days-api -n 50 --no-pager
```

**Q9：贝壳彩蛋看一次就没了？**
集齐后浮出的那段话只弹一次；捡过的贝壳记在浏览器 `localStorage` 的 `island-shells` 里。想重看可以清掉这个键（手机浏览器设置里清站点数据）。

**Q10：域名 / HTTPS？**
现在用 IP 访问。有域名后把域名 A 记录指到服务器，改 nginx `server_name`；HTTPS 可以用 certbot 申请证书（`nginx.conf.example` 里有 443 的注释块参考）。

**Q11：整站多大？**
纯代码 + 占位图约 1MB，不含后来上传的照片/视频；照片视频存在服务器，不进 git。

**Q12：两个人都能写吗？**
日常心情、心愿清单、故事船票不需要暗号，两个人都能写；照片/视频要暗号（防止被乱删）。

---

## 15. 技术说明

- 像素岛用 Canvas 2D：逻辑分辨率随屏幕自适应，`image-rendering: pixelated`，所有美术由 `pixel.js` 里的像素函数程序化绘制，没有外部图片素材；
- 角色、岛民、三只小狗都是程序化像素精灵，角色数据存在浏览器 `localStorage`（不进服务器、不进 git）；
- 没有任何框架、构建步骤、npm 依赖、CDN、在线字体；字体用系统等宽 + 系统中文字体栈；
- 移动端优先：375px 可完整操作，HUD 和面板按钮留了触摸尺寸，禁止页面缩放和横向滚动；
- 天数不写死，按访客设备本地日期实时计算；
- 七个地点全部走原来的接口：`/api/media`、`/api/stories`、`/api/settings`、`/api/checkin`、`/api/plans`、`/api/upload`、`/api/media/order`；
- 实时同岛用四个接口：`/api/island/sync`（位置同步 + 拉对方 + 拉互动）、`/api/island/interact`（打招呼）、`/api/island/leave`（离开）、`/api/island/members`（上岛成员与状态）；在线状态放内存，成员名册落盘到 `data/island-members.json`（不进 git）；
- 旧版内页仍保留，可在 `classic.html` 或直接输入地址访问。

---

## 16. 版本记录

| 版本 | 内容 |
| --- | --- |
| v8（2026-11-29） | 只在码头上下船；互动时两人站定 + 屏幕动作动画 + 横幅；岛上木牌新增「上岛成员」页（在岛上/出海/已下线） |
| v7（2026-11-29） | 两台设备实时同岛：能看到对方角色、头顶名字、位置同步；点对方可招手/比心/送花/抱抱 |
| v6（2026-11-29） | 上岛先创建自己的角色（性别/名字/4 种形象）、右上角角色界面、多角色各自散步、海面坐船、三只小狗豆豆/妹妹/花花 |
| v5（2026-11-29） | 像素纪念岛正式上线：岛、双人行走、日夜、七个地点、地图、池塘喂鱼、贝壳彩蛋、心愿连心、旧站留存 |
| v4 | M3 趣味层：地图、喂鱼、贝壳、猫狗跟随、夜间灯塔 |
| v3 | M2 双人小屋日历心情、心愿花园 |
| v2 | M2 照相馆/电影院/码头/灯塔/首页木牌接真实数据 |
| v1 | M1 可走的小岛、双人牵手、日夜切换、七个门牌预览 |
| v8（旧版） | 旧版整站：7 个页面 + 上传/排序/删除，留作回滚 |
