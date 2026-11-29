# 600 天纪念站

给张思雅和胡宇航的 600 天纪念网站。**7 个页面，每个页面一个板块**，页面本身是纯静态的 HTML/CSS/JS；另外带一个零依赖的 Node 小服务，负责「网页上添加照片/视频/故事」「换首页照片」「未来清单」和「我们的日常」，两个人打开都能看到。

| 项目 | 值 |
| --- | --- |
| 起始日 | 2025-04-09 |
| 第 600 天 | 2026-11-30（日期差恰好 600 天；今天打开显示 599） |
| 天数显示 | 不写死，`main.js` 按访客设备本地日期实时计算 |
| 页面 | 首页 / 我们的故事 / 照片墙 / 视频角 / 我们的日常 / 未来清单 / 想对你说 |
| 照片、视频 | 网页上传，存服务器 `media/uploads/`，两个人都能看到；也可以直接替换 `images/` 里的占位图 |
| 我们的故事 | 时间轴只放文字，网页上可以加/删故事，存服务器 `data/stories.json` |
| 首页照片 | 点首页照片上的「更换照片」直接换，存服务器 `data/settings.json` |
| 我们的日常 | 月历形式，点任意一天直接写两个人的当日心情，存服务器 `data/checkins.json` |
| 未来清单 | 打勾、添加、删除，存服务器 `data/plans.json`，两个人同步 |
| 技术 | 原生 HTML/CSS/JS + Node 内置模块（无框架、无构建、无 npm 依赖、无外链 CDN、无联网字体） |
| 仓库根 | 就是站点根。Nginx 的 `root` 指到仓库目录即可 |

**最短路径**（细节见对应章节）：

1. 双击 `E:\600\index.html` 先看页面（第 1 节）
2. 想看完整效果（能上传、能同步清单）：装 Node，`node server/server.js --static`，开 `http://localhost:3001`（第 1 节）
3. 在 GitHub 建私有仓库 `600days`，本机 `push`（第 8 节）
4. 服务器装 nginx/git/node，把代码拉到 `/var/www/600days`（第 9.1–9.2 节）
5. 用 systemd 起上传服务，用 `deploy/600days-api.service`（第 9.3 节）
6. 拷 `nginx.conf.example` 到 `/etc/nginx/conf.d/`、改域名和目录、reload（第 9.4 节）
7. 域名 A 记录指向 ECS、安全组放行 80/443（第 11 节），有证书再开 HTTPS（第 12 节）

## 目录

1. [本地预览](#1-本地预览)
2. [文件结构](#2-文件结构)
3. [怎么改文字](#3-怎么改文字)
4. [照片：上传 / 替换占位图](#4-照片上传--替换占位图)
5. [视频：怎么加](#5-视频怎么加)
6. [未来清单与我们的日常](#6-未来清单与我们的日常)
7. [每个页面的动效](#7-每个页面的动效)
8. [推到 GitHub 私有仓库](#8-推到-github-私有仓库)
9. [部署到阿里云 ECS](#9-部署到阿里云-ecs)
10. [私有仓库鉴权：SSH Deploy Key vs HTTPS + PAT](#10-私有仓库鉴权ssh-deploy-key-vs-https--pat)
11. [域名、A 记录、安全组、备案](#11-域名a-记录安全组备案)
12. [HTTPS 证书](#12-https-证书)
13. [日常更新四行小抄](#13-日常更新四行小抄)
14. [备份、迁移、回滚](#14-备份迁移回滚)
15. [可改动清单](#15-可改动清单)
16. [照片替换清单（photo-01 ~ photo-12）](#16-照片替换清单photo-01--photo-12)
17. [验收清单](#17-验收清单)
18. [常见问题](#18-常见问题)
19. [待填项清单](#19-待填项清单)

---

## 1. 本地预览

### 1.1 只看页面（不需要装任何东西）

双击 `E:\600\index.html`。7 个页面之间用顶部导航互相跳转，照片墙、故事时间轴、灯箱、彩蛋、打字机都能看；照片墙里显示的是渐变占位图。

这种模式下**不能真的上传照片/视频**（没有服务器接口），点了会提示；未来清单会存在你当前浏览器里（`localStorage`），换浏览器就看不到。

### 1.2 连上传功能一起本地试（推荐）

需要 Node.js 18 或更高版本（`node -v` 查看；只有页面的话不需要）。**最简单的办法：双击仓库根目录的 `启动本地预览.bat`**，它会自动起服务并打开浏览器。

也可以手动执行：

```bat
cd E:\600
node server/server.js --static
```

然后浏览器打开 <http://localhost:3001>（不要双击 index.html）。这个模式会：

- 用同一个 Node 服务同时提供页面和 `/api/` 接口；
- 第一次运行自动创建 `media/uploads/`、`media/uploads.json`、`data/plans.json`（都在 `.gitignore` 里，不进仓库）；
- 上传暗号默认是 `600days`，可以在启动前用环境变量改（见第 9.3 节）。

停掉服务：终端里按 `Ctrl+C`。

> 不想装 Node 也可以直接双击预览，只是上传/同步清单用不了。

## 2. 文件结构

```text
600/                        ← 仓库根 = 站点根（Nginx 的 root 指这里）
├── index.html              # 首页：600 天 + 天数计数器 + 板块入口 + 小统计 + 结尾
├── story.html              # 我们的故事：6 节点时间轴（滚动进度线 + 图片视差）
├── gallery.html            # 照片墙：上传照片 + 灯箱（左右键 / Esc）
├── videos.html             # 视频角：上传视频 + 点击播放
├── future.html             # 未来清单：打勾 / 添加 / 删除，服务器同步
├── letter.html             # 想对你说：打字机情话 + 结尾
├── daily.html              # 我们的日常：日历 + 每天两人的心情
├── style.css               # 全站样式（引用时带 ?v=8 版本号）
├── main.js                 # 全站脚本 + 顶部配置块（引用时带 ?v=8）
├── images/                 # 12 组占位图：photo-01 ~ photo-12，各 webp + jpg
├── media/                  # 上传的照片/视频（运行时生成，不进 git）
│   ├── uploads/
│   └── uploads.json
├── data/
│   ├── plans.seed.json     # 未来清单的初始 10 条（进 git）
│   ├── stories.seed.json   # 故事的初始 6 条（进 git）
│   ├── settings.seed.json  # 首页照片等设置的初始值（进 git）
│   ├── checkins.seed.json  # 我们的日常的初始值（进 git）
│   ├── plans.json          # 运行时清单（不进 git）
│   ├── stories.json        # 运行时故事（不进 git）
│   ├── settings.json       # 运行时设置（不进 git）
│   └── checkins.json       # 运行时心情记录（不进 git）
├── server/
│   └── server.js           # 上传/清单接口，零依赖 Node（也可 --static 当本地服务器）
├── deploy/
│   └── 600days-api.service # systemd 服务示例
├── nginx.conf.example      # Nginx 配置示例（含 /api/ 反向代理）
├── README.md
└── .gitignore
```

几个要点：

- 页面全部用相对路径（`./style.css`、`./images/photo-01.jpg`），站点放在服务器任何目录都能跑。
- 页面里没有任何外链（字体、图标、统计脚本都没有），断网也能完整显示。
- 改过 CSS/JS 后把 7 个 HTML 里的 `?v=8` 一起改成 `?v=9`，否则老访客可能拿到旧缓存（见第 13 节）。

## 3. 怎么改文字

**所有页面文案都在各自的 HTML 里**，`main.js` 里没有正文文案（只有数字配置）。改法：在编辑器里搜 `可改：`，逐个改。

| 想改什么 | 文件 | 搜索 |
| --- | --- | --- |
| 浏览器标签标题 | 各页 `*.html` | `可改：网页标题` |
| 首页大标题、副标题、日期、那句「我们俩的一句话」 | `index.html` | `可改：首屏` |
| 首屏主图（换图 + alt） | `index.html` | `可改：首屏主图` |
| 首页 5 个入口卡片 | `index.html` | `可改：板块入口卡片` |
| 故事页的节点 | 网页上增删（存 `data/stories.json`） | 故事页底部「加一段故事」 |
| 照片墙 / 视频角 / 未来清单 / 想对你说的页头标题和说明 | 对应 `*.html` | `可改：页面标题与说明` |
| 情话段落（3-5 句） | `letter.html` | `可改：情话段落` |
| 落款 | `letter.html` | `可改：落款` |
| 结尾「以后还有很多个 600 天」 | `index.html`、`letter.html` | `可改：结尾` |
| 彩蛋文字（连点首屏标题 5 次） | `index.html` | `可改：彩蛋文字` |
| 起始日 / 每天几顿饭 / 数字滚动时长 | `main.js` 顶部配置块 | `START_DATE`、`MEALS_PER_DAY`、`COUNT_DURATION` |
| 未来清单初始条目 | `data/plans.seed.json`（首次启动才读） | 直接改 JSON，或在网页上增删 |

说明：

- 只改 HTML 文字不用动版本号（HTML 不缓存），存盘刷新即可。
- 不要删标签、不要动 `class`、`<picture>` 里的路径；只改标签中间的文字。
- 行号会随改动漂移，**以搜索锚点为准**。

### 3.1 我们的故事：加 / 删故事

「我们的故事」页不再配图，整页是文字时间轴。页面最下面有「加一段故事」：选日期、填标题、写一句话，点「加上」（第一次会要暗号）。每条故事右上角有 ×，点了可以删除。

初始 6 条在 `data/stories.seed.json`（只在上线第一次启动时读取）；之后都在网页上增删，存在服务器 `data/stories.json`。纯本地双击预览时存在浏览器里。

## 4. 照片：上传 / 替换占位图

### 4.1 方式 A：网页上传（推荐，她也能用）

1. 打开「照片墙」页，点右上角「添加照片」；
2. 第一次会弹出暗号框，输入暗号（默认 `600days`，见第 9.3 节改）；
3. 从手机/电脑里选照片，可以一次多选；
4. 上传完成会自动刷新，照片保存在服务器 `media/uploads/`，**你们俩打开都能看到**；
5. 想删：照片卡片右上角的 ×，或点开照片 → 底部「删除这一张」（需要暗号）。

支持 jpg / png / webp / gif；前端单张限制 20MB，服务端硬限制 200MB（`MAX_UPLOAD_MB`）。

### 4.2 方式 B：替换占位图（不用上传时）

`images/` 里有 12 组占位图：`photo-01` ~ `photo-12`，每组 `webp` + `jpg` 两个文件。

- 想固定放几张真照片：把真照片导出成同名文件（两个都换）覆盖即可，比如 `photo-01.jpg` + `photo-01.webp`；
- 建议裁成 **4:3**（如 1200×900），单张 ≤200KB，12 组总量控制在 **6MB 以内**（这是静态图，走 git；上传的原图不算在这里，但服务器的出网带宽有限，也别太大）；
- 换图后占位图右上角的「替换：photo-XX.jpg」小字会随文件替换自然消失；
- 图片缺失或加载失败时，页面显示渐变块 + 文件提示，布局不会塌。

### 4.3 两种方式怎么选

- 有大量照片、想随时加、想让她自己加：用网页上传（方式 A）。
- 只挑十来张精修图当门面、希望随代码一起备份：替换 `images/`（方式 B）。
- 两种可以同时用：照片墙会先显示上传的照片，再用占位图补齐 12 格。
- 想调整顺序：按住照片/视频卡片左上角的点阵手柄拖动，松手自动保存（第一次要输暗号）。

### 4.4 上传照片存在哪、会不会被 git 覆盖

在服务器 `media/uploads/`，文件名自动生成，**不进 git**；`git pull` 不会删它们（第 9.2 节的 rsync 命令也加了排除）。首页照片和故事、清单一样，也不在 git 里，备份见第 14 节。

### 4.5 首页那张照片

首页首屏的照片默认是占位图。打开首页，点照片右下角「更换照片」，输暗号后选一张图，上传完就换好了；换过之后右下角会多一个「恢复默认」，点它可以退回占位图。首页照片只用在首屏，不会混进照片墙。

## 5. 视频：怎么加

1. 打开「视频角」页，点「添加视频」；
2. 输入暗号，选视频（可多选）；
3. 上传后显示为卡片，点一下全屏播放（用浏览器原生进度条，可全屏）；
4. 删除：视频卡片右上角的 ×，或播放浮层底部「删除这一张」（需要暗号）。

建议：

- 格式用 **mp4（H.264）** 兼容性最好；webm/mov 多数手机也能放；
- 单段 **30MB 以内**，太长在手机流量下会很慢；
- 服务器单文件上限 200MB（`deploy/600days-api.service` 里的 `MAX_UPLOAD_MB`，同步改 Nginx 的 `client_max_body_size`）。

## 6. 未来清单与我们的日常

- 点圆圈打勾/取消，顶部进度条和「完成 X / Y」会跟着变；
- 在输入框写一件想做的事，点「加上」；
- 每条右边有 `×` 可以删（触屏上常显、桌面上悬停出现）；
- 清单存在服务器 `data/plans.json`，两个人打开都能看到、都能改；
- 纯本地双击预览时，清单存在你浏览器的 `localStorage` 里（不跨设备）。

修改初始清单：`data/plans.seed.json` 只在服务器**第一次启动**（`data/plans.json` 不存在）时读取。运行中想让清单回到初始 10 条，删掉服务器上的 `data/plans.json` 再重启服务即可；平时直接在网页上增删更省事。

### 6.1 我们的日常

- 页面是一个月历，点左右箭头翻月份；写过心情的日子，日期下面会出现小圆点（蓝=宇航写了，粉=思雅写了）；
- 点任意一天，下面会出现两个人各自的心情输入框（宇航蓝、思雅粉）；直接写，点到别处会自动保存；刷新、换设备都还在；
- 不需要暗号，两个人都能直接写；数据存服务器 `data/checkins.json`；
- 纯本地双击预览时，心情存在浏览器 `localStorage`，不跨设备。

## 7. 每个页面的动效

- **首页**：鼠标移动时背景光斑轻微视差；天数计数器滚到视野内从 0 增长；入口卡片悬停 3D 倾斜；连续点大标题 5 次浮出彩蛋。
- **我们的故事**：左侧进度线随滚动生长；故事逐条淡入；添加/删除后立刻刷新。
- **照片墙**：悬停放大；灯箱支持 ←/→ 切换、Esc 关闭、点背景关闭；上传时显示进度；新照片淡入；卡片左上角手柄可拖动排序。
- **视频角**：卡片悬停播放键放大；点开全屏播放层；卡片左上角手柄可拖动排序。
- **未来清单**：打勾有画圆动画、文字划线；进度条平滑增长；新条目滑入。
- **想对你说**：进场后逐字打出情话（点一下信纸可直接看完）。
- **我们的日常**：月历翻页、点日期切换当天；有心情的日子显示蓝色/粉色小点；输入框直接写当天心情。
- **全站**：导航滚动后变毛玻璃、页面淡入、滚动淡入；系统开启「减少动态效果」时会自动降级。

## 8. 推到 GitHub 私有仓库

### 8.1 建仓库

GitHub 右上角 **+** → **New repository**：

- Repository name：`600days`（建议）
- 可见性：**Private**
- **不要**勾 "Add a README file" / "Add .gitignore" / "Choose a license"

点 **Create repository**。

### 8.2 本机推上去

本机 `E:\600` 已经 `git init` 并完成首次提交。配 remote 再 push：

```bat
cd E:\600
git branch --show-current
git remote add origin https://github.com/<你的GitHub用户名>/600days.git
git push -u origin main
```

- 分支不是 `main` 就先 `git branch -M main`；
- 提示 `remote origin already exists` 时用 `git remote set-url origin ...`；
- push 时按提示登录 GitHub。

### 8.3 从零兜底（换电脑 / 没有 .git）

```bat
cd E:\600
git init
git branch -M main
git add .
git commit -m "600 天纪念站：首版"
git remote add origin https://github.com/<你的GitHub用户名>/600days.git
git push -u origin main
```

`.gitignore` 已经排除上传的媒体、运行时清单、系统垃圾文件；仓库里只放代码和静态素材。

## 9. 部署到阿里云 ECS

### 9.1 装环境

```bash
# Ubuntu / Debian
sudo apt update && sudo apt install -y nginx git rsync nodejs
node -v   # 需要 18 或更高；版本太低再按下面装
# 版本不够时（Ubuntu/Debian）：
# curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
# sudo apt install -y nodejs

# Alibaba Cloud Linux / CentOS / Rocky（老系统把 dnf 换成 yum）
sudo dnf install -y nginx git rsync nodejs
node -v
# 版本不够时（RHEL 系）：
# sudo dnf module reset nodejs -y && sudo dnf module enable nodejs:20 -y && sudo dnf install -y nodejs
```

确认磁盘：`df -h /var/www`。

### 9.2 把代码拉到站点目录

**情形 A：`/var/www/600days` 已存在且非空**（以前手传过文件）——先备份，再同步，**排除服务器上的上传数据**：

```bash
# 1) 备份（出错可整目录回滚）
sudo cp -a /var/www/600days /var/www/600days.bak.$(date +%Y%m%d%H%M)

# 2) 临时目录 clone（鉴权方式见第 10 节，先配好）
sudo git clone git@github-600days:<你的GitHub用户名>/600days.git /tmp/600days-clone

# 3) 同步到站点目录；排除上传媒体和运行时清单，否则 --delete 会把它们删掉
sudo rsync -a --delete \
  --exclude 'media/uploads/' \
  --exclude 'media/uploads.json' \
  --exclude 'data/plans.json' \
  /tmp/600days-clone/ /var/www/600days/

# 4) 清理
sudo rm -rf /tmp/600days-clone
```

同步后 `/var/www/600days` 里带着 `.git`，以后直接 `git pull`。

**情形 B：空目录 / 全新服务器**：

```bash
sudo mkdir -p /var/www
sudo git clone git@github-600days:<你的GitHub用户名>/600days.git /var/www/600days
```

### 9.3 启动上传服务（systemd）

```bash
# 1) 运行时目录 + 权限（Node 服务以 www-data 运行，需要能写 media/ 和 data/）
sudo mkdir -p /var/www/600days/media/uploads
sudo chown -R root:root /var/www/600days
sudo find /var/www/600days -type d -exec chmod 755 {} \;
sudo find /var/www/600days -type f -exec chmod 644 {} \;
sudo chown -R www-data:www-data /var/www/600days/media /var/www/600days/data

# 2) 安装服务
sudo cp /var/www/600days/deploy/600days-api.service /etc/systemd/system/600days-api.service
sudo vi /etc/systemd/system/600days-api.service
#    确认：ExecStart 里的 node 路径（command -v node 看）
#    改成你的暗号：Environment=EDIT_CODE=600days
#    需要改端口/上限也在这里

# 3) 启动
sudo systemctl daemon-reload
sudo systemctl enable --now 600days-api
sudo systemctl status 600days-api --no-pager

# 4) 本地自测
curl -s http://127.0.0.1:3001/api/health
```

> **更省事：一键安装/修复**
>
> 上面的步骤也可以直接用一个脚本完成（会按当前目录生成 systemd 服务、建目录、设权限并重启）：
>
> ```bash
> cd /var/www/600days
> sudo bash deploy/install-api.sh
> # 想换暗号：sudo EDIT_CODE=你们的暗号 bash deploy/install-api.sh
> ```
>
> 脚本最后会打印 `/api/health` 的结果，出现 `{"ok":true,...}` 就说明上传服务正常了。

想看日志：`sudo journalctl -u 600days-api -f`。

**暗号说明**：默认 `600days`，改完 systemd 后 `sudo systemctl daemon-reload && sudo systemctl restart 600days-api`。已经输过暗号的手机/浏览器会记住旧暗号，换暗号后第一次上传会提示重新输入。想彻底关闭校验（不推荐）：`Environment=EDIT_CODE=`（空字符串）。

### 9.4 Nginx

```bash
cd /var/www/600days
sudo cp nginx.conf.example /etc/nginx/conf.d/600days.conf
sudo vi /etc/nginx/conf.d/600days.conf
#    只改两处：server_name 你的域名、root /var/www/600days（目录一致就不用动）
sudo nginx -t
sudo systemctl reload nginx
```

配置里已经把 `/api/` 反向代理到 `127.0.0.1:3001`，并把上传大小放到 200m；页面和图片仍由 Nginx 直接读磁盘。

验证：

```bash
curl -I http://your-domain.com          # 200，且 Cache-Control: no-cache
curl -s http://your-domain.com/api/health   # {"ok":true,...}
```

如果看到「Welcome to nginx!」，禁用默认站点：

```bash
# Debian / Ubuntu
sudo rm -f /etc/nginx/sites-enabled/default
# RHEL / CentOS / Alibaba Cloud Linux
sudo rm -f /etc/nginx/conf.d/default.conf
sudo nginx -t && sudo systemctl reload nginx
```

## 10. 私有仓库鉴权：SSH Deploy Key vs HTTPS + PAT

服务器上 `git pull` 需要鉴权，两种方式选一种。

### 10.1 SSH Deploy Key（推荐：只读、不过期、权限最小）

```bash
ssh-keygen -t ed25519 -C "600days-deploy" -f ~/.ssh/600days_deploy -N ""
cat ~/.ssh/600days_deploy.pub
```

GitHub 仓库页 → **Settings** → **Deploy keys** → **Add deploy key**：Title 填 `ecs-600days`，粘贴公钥，**不要勾** "Allow write access"。

配置 SSH 别名（以 root 部署为例，用的是 `/root/.ssh`）：

```bash
cat >> ~/.ssh/config <<'EOF'
Host github-600days
  HostName github.com
  User git
  IdentityFile ~/.ssh/600days_deploy
  IdentitiesOnly yes
EOF
chmod 700 ~/.ssh
chmod 600 ~/.ssh/config ~/.ssh/600days_deploy
ssh -T git@github-600days   # 提示 successfully authenticated 就对了
```

之后 clone / 改 remote 都用 `git@github-600days:<用户名>/600days.git`。

### 10.2 HTTPS + PAT（应急用，会过期）

GitHub → Settings → Developer settings → Personal access tokens → 生成 Fine-grained token，仓库只选 `600days`、Contents 只读，过期时间尽量短。clone 时把 token 写进 URL。

**结论：长期部署用 10.1 的 SSH Deploy Key**；PAT 只在临时拉取时用，用完删掉。Token、证书私钥都不要提交进 git。

## 11. 域名、A 记录、安全组、备案

1. **A 记录**：阿里云 → 云解析 DNS → 域名 → 解析设置 → 添加记录：类型 `A`、主机记录 `@`（想用 `www` 再加一条）、记录值 = ECS **公网 IP**、TTL 600。
2. **安全组**：ECS → 安全组 → 入方向 → 放行 `TCP 80`、`TCP 443`（授权对象 `0.0.0.0/0`）；SSH 的 22 建议只放行自己的 IP。
3. **系统防火墙**（如果开了）：

```bash
# Ubuntu
sudo ufw allow 'Nginx Full'
# RHEL 系
sudo firewall-cmd --permanent --add-service=http --add-service=https && sudo firewall-cmd --reload
```

4. **备案**：域名必须已备案才能在大陆 ECS 的 80/443 正常访问；确认备案状态，网站内容与备案主体一致。

## 12. HTTPS 证书

### 方案 A：阿里云免费证书（备案域名推荐）

1. 阿里云 → 数字证书管理服务 → 免费证书 → 申请 DV 单域名，完成域名验证；
2. 下载 **Nginx** 格式，得到 `.pem` + `.key`；
3. 上传到服务器并放好：

```bash
sudo mkdir -p /etc/nginx/ssl
# 本机 PowerShell 上传示例：
# scp your-domain.com.pem your-domain.com.key root@<ECS公网IP>:/tmp/
sudo mv /tmp/your-domain.com.pem /tmp/your-domain.com.key /etc/nginx/ssl/
sudo chmod 600 /etc/nginx/ssl/your-domain.com.key
```

4. 把 `nginx.conf.example` 末尾 **443 段整段取消注释**，改两行证书路径；同时把 80 段里 `return 301 https://...` 取消注释；
5. `sudo nginx -t && sudo systemctl reload nginx`；安全组放行 443。证书到期前重新申请、替换文件后 reload。

### 方案 B：certbot（Let's Encrypt，自动续期）

```bash
# Ubuntu / Debian
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
# RHEL 系
sudo dnf install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
sudo certbot renew --dry-run
```

注意：`certbot --nginx` 会改写 Nginx 配置里的 443 段，和示例文件里的 443 注释段**二选一**，别两边都启用。

## 13. 日常更新四行小抄

本机改完文件：

```bat
cd E:\600
git add .
git commit -m "更新：照片墙文案"
git push
```

服务器：

```bash
cd /var/www/600days && sudo git pull
```

刷新页面即可看到。**不需要构建、不需要 reload Nginx、不需要重启服务**（改了 Nginx 配置或证书才需要 `nginx -t` + reload）。上传的照片、视频和未来清单不受影响。

- 改了 `style.css` 或 `main.js`：把 7 个 HTML 里的 `?v=8` 全局替换成 `?v=9` 再提交（下次再 +1）。
- 只改文字、换 `images/` 里的图：不用动版本号（HTML 不缓存；同名图片可能命中 30 天缓存，见常见问题）。
- 服务器上不要手改文件，所有改动都从本机 push。

## 14. 备份、迁移、回滚

**备份服务器上的上传数据**（照片、视频、未来清单）：

```bash
cd /var/www/600days
sudo tar czf /root/600days-data-$(date +%Y%m%d).tgz media/uploads data
```

换服务器时：先 clone 代码，再把备份包解压到对应位置，然后恢复 `media/`、`data/` 的 `www-data` 权限。

**代码回滚**：

```bash
# 本机
git log --oneline
git reset --hard <提交号>
git push --force-with-lease
# 服务器
cd /var/www/600days && sudo git pull
```

服务器上如果之前手改过导致 pull 冲突：`sudo git status` 看文件 → `sudo git checkout -- .` 丢弃手改 → `sudo git pull`（不会动上传数据，它们被 gitignore 了）。

## 15. 可改动清单

| 内容 | 文件 | 定位方式 |
| --- | --- | --- |
| 网页标签标题 | `index.html` / `story.html` / `gallery.html` / `videos.html` / `future.html` / `letter.html` | 搜 `可改：网页标题` |
| 首屏日期区间、大标题、副标题、「我们俩的一句话」 | `index.html` | 搜 `可改：首屏` |
| 首屏主图 | `index.html`（换 `images/photo-01.webp` + `.jpg`） | 搜 `可改：首屏主图` |
| 首屏下滑提示 | `index.html` | 搜 `可改：下滑提示` |
| 首页入口 6 张卡片 | `index.html` | 搜 `可改：板块入口卡片` |
| 天数说明文字 | `index.html` | 搜 `可改：天数说明` |
| 小数字统计（天/小时/顿饭） | `index.html` | 搜 `小数字` / 直接改 HTML |
| 故事初始内容 | `data/stories.seed.json` | 改 JSON，或直接在故事页增删 |
| 我们的日常文案 | `daily.html` | 搜 `可改：页面标题与说明` |
| 首页照片 | 网页上换（存 `data/settings.json`） | 首页照片右下角「更换照片」 |
| 各页页头标题与说明 | 各 `*.html` | 搜 `可改：页面标题与说明` |
| 情话段落、落款 | `letter.html` | 搜 `可改：情话段落`、`可改：落款` |
| 结尾句「以后还有很多个 600 天」 | `index.html`、`letter.html` | 搜 `可改：结尾` |
| 彩蛋文字 | `index.html` | 搜 `可改：彩蛋文字` |
| 页脚名字与日期 | 各页 footer | 搜 `可改：页脚名字与日期` |
| 起始日、每天几顿饭、数字滚动时长 | `main.js` 顶部配置块 | 搜 `START_DATE`、`MEALS_PER_DAY`、`COUNT_DURATION` |
| 未来清单初始条目 | `data/plans.seed.json` | 改 JSON，或直接在网页上增删 |
| 上传暗号 | `deploy/600days-api.service` | 搜 `EDIT_CODE` |
| 上传大小上限 | `deploy/600days-api.service` + `nginx.conf.example` | 搜 `MAX_UPLOAD_MB`、`client_max_body_size` |
| 域名 / 站点目录 / 证书路径 | `nginx.conf.example` | 搜 `your-domain.com`、`/var/www/600days` |

> 行号会随改动漂移，用搜索定位；`main.js` 没有 HTML 注释锚点，配置块每行有 `// 可改：…` 注释。

## 16. 照片替换清单（photo-01 ~ photo-12）

12 组占位图对应关系（都可以用网页上传代替）：

| 文件 | 用在哪 | 建议放什么 |
| --- | --- | --- |
| `photo-01` | 首屏默认图 + 照片墙第 1 格 | 你们最喜欢的一张合照，当封面 |
| `photo-02` | 照片墙第 2 格 | 刚在一起那阵子：第一次见面 / 确定关系的日子 |
| `photo-03` | 照片墙第 3 格 | 第一个节日 / 520 / 一次特别的约会 |
| `photo-04` | 照片墙第 4 格 | 第一次一起出门或旅行 |
| `photo-05` | 照片墙第 5 格 | 一起跨年 / 一起过的节日 |
| `photo-06` | 照片墙第 6 格 | 一周年 / 纪念日 |
| `photo-07` | 照片墙第 7 格 | 第 600 天当天 / 最近的合照 |
| `photo-08` | 照片墙第 8 格 | 一起做饭 / 餐桌 |
| `photo-09` | 照片墙第 9 格 | 某个平常的下午 |
| `photo-10` | 照片墙第 10 格 | 一起散步 / 路上 |
| `photo-11` | 照片墙第 11 格 | 她笑得很好看的一张 / 抓拍 |
| `photo-12` | 照片墙第 12 格 | 最近的一张合照 |

每张替换时 **webp + jpg 两个文件都换**，文件名、大小写、扩展名保持不变。

## 17. 验收清单

- [ ] 双击 `index.html`：7 个页面能互相跳转，控制台无红色报错
- [ ] 手机 375px：无横向滚动，图片不撑破容器
- [ ] 今天打开显示 599，2026-11-30 显示 600（或改 `main.js` 起始日验证）
- [ ] 照片墙：点开照片能放大，←/→ 切换，Esc 关闭
- [ ] 首页连点大标题 5 次出现彩蛋
- [ ] 故事页滚动时进度线增长、图片轻微视差
- [ ] 未来清单：打勾、添加、删除都正常（部署后两台设备都试一次）
- [ ] 我们的故事：加一条、删一条，刷新后还在
- [ ] 首页：点「更换照片」换成自己的图，刷新/换设备能看到；「恢复默认」能退回占位图
- [ ] 我们的日常：能左右翻月；点某天直接写心情，保存后日历出现蓝/粉小点，换设备也能看到
- [ ] 服务器上上传一张照片、一段视频，换台设备刷新能看到
- [ ] `git pull` 后页面更新，上传的照片还在
- [ ] 全站体积：代码 + `images/` 在 10MB 内（当前约 0.6MB）
- [ ] 域名 http 可访问、`/api/health` 返回 ok；配好 HTTPS 后锁标正常
- [ ] 上传一个超过 200MB 的文件会被拒绝（413），而不是把服务器写满

## 18. 常见问题

**Q1：上传时提示「暗号不对」**
默认暗号 `600days`。如果改过 `deploy/600days-api.service` 里的 `EDIT_CODE`，改完要 `daemon-reload` + `restart`。浏览器会记住旧暗号，输错后重新弹框输入新的即可；实在不行清一下该站点的浏览器数据。

**Q2：上传提示失败 / 413**
- 单文件超过服务端 `MAX_UPLOAD_MB`（默认 200）；
- 或 Nginx `client_max_body_size` 还是默认 1m —— 用仓库里的 `nginx.conf.example` 并确认 `client_max_body_size 200m;` 生效后 reload；
- 视频再大就往 `MAX_UPLOAD_MB` 和 Nginx 两处一起调。

**Q3：上传成功但页面没显示**
先刷新页面。还不行就 `curl -s http://127.0.0.1:3001/api/media` 看接口是否正常；检查 `media/uploads/` 权限（属主应是 `www-data`）、Nginx 的 `root` 是否指向 `/var/www/600days`。

**Q4：视频点开是黑的 / 不能播放**
换成 **mp4（H.264）**；iPhone/部分手机对 webm 支持不好。文件别太大，移动网络下本来就慢。

**Q5：改了样式/脚本线上没变化**
`style.css`、`main.js` 在 7 个 HTML 里都带 `?v=3`，必须全部改成新数字（如 `?v=4`）再提交；或者先 `Ctrl+F5` 强刷确认本机。换**同名图片**也可能命中 30 天缓存，改文件名或加 `?v=` 参数才能立即生效。

**Q6：上传的照片 404**
`media/uploads/` 不在 git 里，换服务器/重装时要单独恢复（第 14 节备份）；确认目录存在、`www-data` 可读、Nginx `root` 正确。

**Q7：Node 服务起不来**
`sudo journalctl -u 600days-api -e` 看报错；常见是 node 路径不对（`command -v node` 看）、端口 3001 被占用、`media/`/`data/` 没有 `www-data` 写权限。

**Q8：服务器 `git pull` 冲突**
服务器上不要手改文件。`sudo git status` 看是哪个文件，`sudo git checkout -- .` 丢弃手改再 pull；上传数据被忽略，不受影响。

**Q9：`rsync --delete` 会不会删掉上传的照片？**
用第 9.2 节给的命令（带三条 `--exclude`）不会。自己手敲 rsync 时务必带上排除项。

**Q10：能不能关掉上传暗号？**
可以但不推荐：`EDIT_CODE=`（空）后重启服务，任何拿到网址的人都能上传。私密小站建议保留暗号。

**Q11：首页照片换不了 / 提示先输暗号**

点「更换照片」后先输入暗号（默认 `600days`，在 `deploy/600days-api.service` 的 `EDIT_CODE` 里改）。服务器没起或 `/api/` 反向代理没配好时也会失败，先 `curl http://127.0.0.1:3001/api/health` 确认服务在跑。

**Q12：我们的日常怎么记录心情**

左右箭头翻月，点某一天，直接在两个输入框里写当天心情，点到别处自动保存；写过心情的日期下面会出现蓝/粉小圆点。不需要暗号，两个人都能写。

**Q13：故事删不掉 / 加不上**

加、删故事要输暗号（和上传同一个）；纯本地双击预览时不需要。服务器上如果失败，检查 `/api/stories` 接口和 `data/` 目录的写权限。

**Q14：用 http 打开会不会不能上传？**

不会。上传接口和页面同域（`/api/`），HTTP / HTTPS 都能上传，和证书没关系。如果页面提示「上传服务没连上」，先在服务器上确认：

```bash
curl -s http://127.0.0.1:3001/api/health
```

返回 `{"ok":true,...}` 才正常；返回 502 / 连不上，就是 `600days-api` 没跑，运行 `sudo bash deploy/install-api.sh`。

## 19. 待填项清单

- [ ] **域名**：`nginx.conf.example` 里的 `your-domain.com`
- [ ] **服务器站点目录**：默认 `/var/www/600days`，改了要同步 Nginx `root`、systemd `SITE_ROOT`、clone 路径
- [ ] **GitHub 用户名**：所有 `<你的GitHub用户名>` 占位
- [ ] **上传暗号**：`deploy/600days-api.service` 的 `EDIT_CODE`（默认 `600days`）
- [ ] **首屏那句话**：`index.html` 搜 `可改：首屏的一句话`
- [ ] **首页照片**：上线后在首页点「更换照片」上传
- [ ] **故事内容**：在故事页增删，或改 `data/stories.seed.json`
- [ ] **故事页节点**：在网页上增删，或改 `data/stories.seed.json`
- [ ] **12 张照片 / 视频**：上传或替换 `images/`
- [ ] **未来清单**：按你们想做的事改 `data/plans.seed.json` 或网页上增删
- [ ] **我们的日常**：不用初始化，打开日历直接写心情
- [ ] **ECS 公网 IP**：域名 A 记录、命令里的 `<ECS公网IP>`
- [ ] **证书**：域名确定后再申请
