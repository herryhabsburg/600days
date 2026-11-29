# 600 天纪念站

给张思雅和胡宇航的 600 天纪念网站。纯静态站点：HTML + CSS + 原生 JavaScript，**无框架、无构建、无 npm、无 CDN、无联网字体**。双击 `index.html` 即可预览；部署到阿里云 ECS 后，服务器上 `git pull` 就生效。

| 项目 | 值 |
| --- | --- |
| 起始日 | 2025-04-09 |
| 第 600 天 | 2026-11-30（日期差恰好 600 天） |
| 天数显示 | 不写死，`main.js` 按访客设备的本地日期实时计算 |
| 设计基准 | 手机 375px 宽优先，桌面自适应 |
| 仓库根 = 站点根 | 是。服务器上 clone / pull 到的目录就是 Nginx 的 `root` |

**最短路径**（详细步骤见对应章节）：

1. 双击 `E:\600\index.html` 先看效果（第 1 节）
2. 在 GitHub 建私有仓库 `600days`，本机 `push`（第 8 节）
3. 服务器 `git clone` 到 `/var/www/600days`（第 9、10 节）
4. 拷 `nginx.conf.example` 到 `/etc/nginx/conf.d/600days.conf`、改域名、reload（第 11 节）
5. 域名 A 记录指向 ECS、安全组放行 80/443（第 12 节），有证书再开 HTTPS（第 13 节）

## 目录

1. [本地预览](#1-本地预览)
2. [文件结构](#2-文件结构)
3. [怎么改文字](#3-怎么改文字)
4. [怎么换照片](#4-怎么换照片)
5. [小数字口径（天数 / 小时 / 饭）](#5-小数字口径天数--小时--饭)
6. [彩蛋](#6-彩蛋)
7. [缓存与版本号](#7-缓存与版本号)
8. [推到 GitHub 私有仓库](#8-推到-github-私有仓库)
9. [部署到阿里云 ECS](#9-部署到阿里云-ecs)
10. [私有仓库鉴权：SSH Deploy Key vs HTTPS + PAT](#10-私有仓库鉴权ssh-deploy-key-vs-https--pat)
11. [Nginx 配置](#11-nginx-配置)
12. [域名、A 记录、安全组、备案](#12-域名a-记录安全组备案)
13. [HTTPS 证书](#13-https-证书)
14. [日常更新四行小抄](#14-日常更新四行小抄)
15. [可改动清单](#15-可改动清单)
16. [照片替换清单（photo-01 ~ photo-12）](#16-照片替换清单photo-01--photo-12)
17. [验收清单](#17-验收清单)
18. [回滚办法](#18-回滚办法)
19. [常见问题](#19-常见问题)
20. [待填项清单](#20-待填项清单)

---

## 1. 本地预览

**最直接：双击 `E:\600\index.html`。** 所有资源都是相对路径（如 `./images/photo-01.jpg`），`file://` 打开也能正常显示图片、动画、灯箱和彩蛋。

想模拟线上 HTTP 环境（有些浏览器的行为在 `file://` 下略有差异），可以起一个临时静态服务：

```bat
cd E:\600
python -m http.server 8000
```

然后浏览器打开 <http://localhost:8000/>。没有 `python` 命令就试 `py -m http.server 8000`。看完在终端按 `Ctrl+C` 停掉。

改完文件刷新页面即可；如果看到的是旧内容，用 `Ctrl+F5` 强制刷新（见第 7、19 节）。

## 2. 文件结构

```text
600/                     ← 仓库根 = 站点根（不要建子目录）
├── index.html           # 页面结构 + 全部文字（用 <!-- 可改：xxx --> 注释标记可改位置）
├── style.css            # 样式（奶油白底、低饱和暖粉主色、375px 优先）
├── main.js              # 天数计算 / 数字动画 / 滚动淡入 / 灯箱 / 彩蛋；顶部是唯一配置块
├── images/
│   ├── photo-01.webp    # 首屏主图 + 照片墙第 1 格（webp 优先）
│   ├── photo-01.jpg     # 同名 jpg 回退（<picture> 回退用）
│   ├── photo-02.webp    # 时间轴节点 1 + 照片墙第 2 格
│   ├── photo-02.jpg
│   ├── ...
│   ├── photo-12.webp    # 照片墙第 12 格
│   └── photo-12.jpg
├── README.md            # 本文档
├── .gitignore           # 不把系统/编辑器垃圾文件提交进仓库
└── nginx.conf.example   # 服务器 Nginx 配置示例（只是示例文件，Nginx 不会自动加载它）
```

要点：

- 图片全部用 `<picture>`：先试 webp、失败回退 jpg，并带 `loading="lazy"`（延迟加载）。
- 所有资源都是相对路径（`./style.css`、`./images/photo-01.jpg`），没有以 `/` 开头的绝对路径，所以站点放在服务器任何目录下都能跑。
- 站点里没有任何外链（字体、图标、统计脚本都没有），断网也能完整显示。

## 3. 怎么改文字

**所有文字都在 `index.html` 里**，`main.js` 里没有散落文案（那边只有起始日、每天几顿饭、计数器时长这类数字配置）。

改文字的方法：在编辑器里搜索 `可改：`，逐条跳到对应位置改。锚点长这样：

```html
<!-- 可改：首屏大标题（数字由 main.js 按起始日实时更新，不用改） -->
<h1>……</h1>
```

锚点就是普通 HTML 注释，不影响页面显示；有的锚点后面带括号说明（如首屏大标题、情话段落），在编辑器里搜索表中的锚点文字就能命中。

页面区块与锚点对照（搜索锚点即 `<!-- 可改：下面这段 -->` 中的文字）：

| 区块 | 内容 | 搜索锚点 |
| --- | --- | --- |
| 网页标签页 | 浏览器标签上显示的标题 | `可改：网页标题` |
| 首屏 | 日期区间、大标题、副标题、我们俩的一句话、主图（webp/jpg 文件名和 alt 也在这里改） | `可改：首屏日期区间`、`可改：首屏大标题`、`可改：首屏副标题`、`可改：首屏的一句话`、`可改：首屏主图` |
| 首屏下滑 | 下滑提示文字 | `可改：下滑提示` |
| 天数计数器 | 计数器上方的说明文字 | `可改：天数说明` |
| 时间轴 | 区块标题 + 6 个节点（日期、标题、正文） | `可改：时间轴标题`、`可改：时间轴节点1` ~ `可改：时间轴节点6` |
| 照片墙 | 区块标题 + 每张照片的 alt 说明（换图时改） | `可改：照片墙标题`、`可改：照片墙照片说明` |
| 小数字清单 | 600 天 / 约 14400 小时 / 约 1200 顿饭等条目 | `可改：小数字清单` |
| 情话段落 | 3~5 句情话（一行一句） | `可改：情话段落` |
| 结尾 | 「以后还有很多个 600 天」 | `可改：结尾` |
| 页脚 | 页脚的名字与日期 | `可改：页脚名字与日期` |
| 彩蛋 | 连点标题 5 次浮出的那段话 | `可改：彩蛋文字` |

精确的「文件:行号」见第 15 节的可改动清单（行号随文件改动会漂移，**以搜索锚点为准**）。

注意：

- 只改文字不用改版本号（`?v=1`），HTML 不缓存，存盘刷新就能看到。
- 不要删标签、不要动 `<picture>` / `<img>` / `class` 属性，只改标签中间的文字。
- `main.js` 里 `START_DATE`、`MEALS_PER_DAY`、`COUNT_DURATION` 是数字配置，见第 5 节；`main.js` 里没有 HTML 注释锚点，但配置块每行有 `// 可改：……` 的文字注释，直接搜变量名最快。

## 4. 怎么换照片

### 4.1 规则

- 共 12 组照片：`images/photo-01` ~ `images/photo-12`，**每组两个文件**：`.webp` 和 `.jpg`。
- 文件名、扩展名、大小写**全部保持不变**（`photo-01.webp` 不能写成 `Photo-01.webp` 或 `photo-1.webp`）。
- 替换时 **webp 和 jpg 两个都换**：现代浏览器优先用 webp，老浏览器用 jpg。只换一个会出现「同一个人看到新旧两张图」或「老浏览器看到旧图」。
- 建议尺寸 4:3（如 1200×900），单张 ≤ 200KB；12 组（24 个文件）总量控制在 6MB 内。
- 换完在浏览器里刷新检查：F12 → Network 面板看图片是否 200，Console 是否报错。
- 每张照片的 `alt` 说明文字（图片加载失败时显示、读屏软件朗读）在 `index.html` 的 `可改：照片墙照片说明` 锚点附近，换图时顺手改成「这张照片拍的是什么」。

### 4.2 步骤

1. 选好照片，裁成 4:3，导出成 `photo-XX.jpg` 和 `photo-XX.webp` 两个文件。
2. 覆盖 `E:\600\images\` 里的同名文件（12 组逐一替换）。
3. 双击 `index.html` 刷新，检查首屏、时间轴、照片墙里显示的是否是新照片。
4. 按第 17 节跑一次体积检查，确认没超标。

导出 webp 的简单办法：用系统图片工具/「画图」导出 jpg；webp 可用在线转换（如 Squoosh）或本机装了 ImageMagick 时用命令：

```bat
rem 裁剪成 1200x900（4:3，短边填满后居中裁切），可选
magick 原图.jpg -resize "1200x900^" -gravity center -extent 1200x900 -quality 82 photo-01.jpg
rem 由 jpg 生成 webp
magick photo-01.jpg -quality 80 photo-01.webp
```

（没装 ImageMagick 就跳过命令，用图形工具导出同样尺寸即可。）

### 4.3 换图后的缓存问题

图片地址不带版本号，Nginx 又给图片设了 30 天缓存，所以**换同名图片后，访客可能最长 30 天还看到旧图**（你自己 `Ctrl+F5` 强刷通常就好）。想立刻让所有人看到新图，有两条路：

- 把图片文件名改成新名字（如 `photo-01-2.jpg`），同时改 `index.html` 里对应 `src` / `srcset`（改两处：webp 的 `srcset`、jpg 的 `src`）；
- 或者给图片地址加版本号，如 `./images/photo-01.jpg?v=2`（同样要改 `index.html`）。

## 5. 小数字口径（天数 / 小时 / 饭）

页面上的数字**不是手写死的**，`main.js` 顶部只有一个配置块（带「可改：」中文注释），按访客设备的当天日期实时计算：

| 显示 | 计算方式 | 2026-11-30（第 600 天）当天 |
| --- | --- | --- |
| 天数 | 今天与 `START_DATE` 的日期差（自然日，不看具体时刻） | 600 |
| 小时 | 天数 × 24 | 约 14400 |
| 顿饭 | 天数 × `MEALS_PER_DAY`（估算） | 约 1200 |

- 起始日：`var START_DATE = "2025-04-09";`。想改起始日就改这里，格式必须是 `"YYYY-MM-DD"`，改完刷新看天数对不对。
- 每天几顿饭：`var MEALS_PER_DAY = 2;`，只是「约 N 顿饭」的估算参数，改成 3 就按每天 3 顿算。
- 计数器滚动时长：`var COUNT_DURATION = 1800;`（毫秒）—— 天数计数器从 0 滚到目标值的用时，默认 1800 毫秒（1.8 秒）。想更快改 1200，想更慢改 2600，改太小会看不清数字。
- 「约」是字面意思：按整天数估算，不精确到小时、不区分早中晚，属于轻量统计。
- 时区：按访客设备本地日期计算，服务器时间不影响显示（纯前端）。不同时区的访客可能差一天，属预期。
- 第 600 天之后：继续显示 601、602……不会停在 600。
- 自检：2026-11-29 打开应显示 599，2026-11-30 显示 600，2026-12-01 显示 601。

## 6. 彩蛋

- 连续点击首屏大标题 **5 次**，会浮出一段话（手机上同样可点）。
- 想改这段话：`index.html` 搜 `可改：彩蛋文字`。
- 关闭浏览器 JavaScript 或 JS 报错时，彩蛋不出现，正文文字和图片不受影响。

## 7. 缓存与版本号

`index.html` 里引用样式和脚本时带了版本号查询串：

```html
<link rel="stylesheet" href="./style.css?v=1">
<script src="./main.js?v=1" defer></script>
```

规则：

- **改了 `style.css` 或 `main.js` → 把 `?v=1` 改成 `?v=2`**（两处都改，下次再 +1）。这样浏览器会当成新文件重新下载，老访客立刻看到新样式/新逻辑。
- 只改 `index.html` 的文字或换图片，**不用**动版本号（HTML 本身不缓存）。
- 原因：Nginx 把 css/js/图片设成了 30 天缓存（第 11 节），靠版本号查询串打破缓存。
- 图片是例外：图片地址没带版本号，换同名图片可能命中缓存，处理办法见 4.3 和 19 节。

## 8. 推到 GitHub 私有仓库

### 8.1 建仓库（网页操作）

GitHub 右上角 **+** → **New repository**：

- Repository name：`600days`（建议，和 README 里的地址一致）
- 可见性：**Private**
- **不要**勾选 "Add a README file"、"Add .gitignore"、"Choose a license"（会生成额外提交，和本地历史冲突）

点 **Create repository**。

### 8.2 本机配置 remote 并推送

本机 `E:\600` 已经 `git init` 并完成首次提交（仓库根 = 站点根）。只需配 remote 再 push：

```bat
cd E:\600
git branch --show-current
git remote add origin https://github.com/<你的GitHub用户名>/600days.git
git push -u origin main
```

- `git branch --show-current` 应该输出 `main`。如果是 `master`，先改名：`git branch -M main`。
- 如果提示 `remote origin already exists`：改用
  `git remote set-url origin https://github.com/<你的GitHub用户名>/600days.git`。
- push 时按提示在浏览器里登录 GitHub 授权（或用第 10 节的 PAT）。

### 8.3 git 身份检查

提交作者信息来自 git 配置，第一次用先确认：

```bat
git config --global user.name
git config --global user.email
```

输出为空就设置（邮箱用你的 GitHub 注册邮箱）：

```bat
git config --global user.name "胡宇航"
git config --global user.email "你的GitHub注册邮箱"
```

### 8.4 从零兜底命令（换电脑 / 本地没有仓库时）

如果 `E:\600` 里没有 `.git`（比如只拷了文件），从零初始化：

```bat
cd E:\600
git init
git branch -M main
git add .
git commit -m "600 天纪念站：首版"
git remote add origin https://github.com/<你的GitHub用户名>/600days.git
git push -u origin main
```

push 成功后刷新 GitHub 仓库页，确认能看到 `index.html`、`images/` 等文件，且仓库显示 **Private**。

## 9. 部署到阿里云 ECS

### 9.1 服务器环境

```bash
# Ubuntu / Debian
sudo apt update && sudo apt install -y nginx git rsync

# Alibaba Cloud Linux / CentOS / Rocky（老系统把 dnf 换成 yum）
sudo dnf install -y nginx git rsync

nginx -v
sudo systemctl enable --now nginx
```

已装过 nginx / git 可跳过安装。确认磁盘空间：`df -h /var/www`。

### 9.2 情形 A：目录已存在且非空（以前手动拷过文件）

```bash
# 1) 先备份，出错能整目录回滚
sudo cp -a /var/www/600days /var/www/600days.bak.$(date +%Y%m%d%H%M)

# 2) 临时目录 clone 一份（SSH deploy key 见第 10 节，先配好）
sudo git clone git@github-600days:<你的GitHub用户名>/600days.git /tmp/600days-clone

# 3) 同步到站点目录；--delete 会删掉站点目录里"仓库中没有"的文件
sudo rsync -a --delete /tmp/600days-clone/ /var/www/600days/

# 4) 清理临时目录
sudo rm -rf /tmp/600days-clone
```

说明：

- 第 3 步连 `.git` 一起同步，所以 `/var/www/600days` 之后就是正常的 git 仓库，以后直接 `git pull`。
- `--delete` 不手软：执行前确认第 1 步备份成功（`ls -ld /var/www/600days.bak.*`）。
- 如果原来那堆文件里有你唯一的一份照片原图，先拷到本机再执行。

### 9.3 情形 B：空目录 / 全新服务器

```bash
sudo mkdir -p /var/www
sudo git clone git@github-600days:<你的GitHub用户名>/600days.git /var/www/600days
```

（HTTPS 方式把 URL 换成 `https://github.com/<你的GitHub用户名>/600days.git`，鉴权见第 10 节。）

### 9.4 目录属主与 www-data 读权限

- Nginx 以 `www-data`（Debian/Ubuntu）或 `nginx`（RHEL 系）用户读取站点文件，需要「目录可进入 + 文件可读」，即 `755` / `644` —— git clone 出来默认就是这样，**通常不用改**。
- 保持 `root` 所有即可，**不要 `chmod -R 777`**。以后 `sudo git pull` 以 root 写文件，权限仍是 644，Nginx 照样能读。
- 验证 Nginx 能读：

```bash
ls -ld /var/www /var/www/600days
sudo -u www-data test -r /var/www/600days/index.html && echo "nginx 可读 OK"
# RHEL 系把 www-data 换成 nginx
```

- 如果之前手传文件导致权限混乱，统一修一下：

```bash
sudo chown -R root:root /var/www/600days
sudo find /var/www/600days -type d -exec chmod 755 {} \;
sudo find /var/www/600days -type f -exec chmod 644 {} \;
```

## 10. 私有仓库鉴权：SSH Deploy Key vs HTTPS + PAT

私有仓库在服务器上 `git pull` 需要鉴权，两种方式选一种。

### 10.1 SSH Deploy Key（推荐：只读、不过期、权限最小）

在服务器上执行（**用哪个用户 pull 就以哪个用户生成**；下面以 `root` + `sudo` 为例）：

```bash
ssh-keygen -t ed25519 -C "600days-deploy" -f ~/.ssh/600days_deploy -N ""
cat ~/.ssh/600days_deploy.pub
```

复制输出的一整行公钥，然后：

GitHub 仓库页 → **Settings** → **Deploy keys** → **Add deploy key**

- Title：`ecs-600days`
- Key：粘贴上面复制的公钥
- **不要勾** "Allow write access"（服务器只需要读，最小权限）
- Add key

配置 SSH 别名（推荐，避免和服务器上其他 GitHub key 互相抢占；直接用 `git@github.com:...` 也可以，但别名更稳）：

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
```

测通（看到 `You've successfully authenticated, but GitHub does not provide shell access.` 就对了）：

```bash
ssh -T git@github-600days
```

克隆 / 修改 remote：

```bash
# 首次克隆
sudo git clone git@github-600days:<你的GitHub用户名>/600days.git /var/www/600days

# 已有仓库：改 remote
cd /var/www/600days
sudo git remote set-url origin git@github-600days:<你的GitHub用户名>/600days.git
```

注意：`sudo` 执行时用的是 **root 的 `~/.ssh`**（即 `/root/.ssh`）。如果以后想让普通用户 pull，就在那个用户家目录里重新生成 key、加一次 Deploy Key，保持「生成 key 的用户」和「执行 pull 的用户」一致。

### 10.2 HTTPS + PAT（能拉，但会过期，长期放服务器有风险）

1. 生成 token：GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token
   - Repository access：只选 `600days`
   - Permissions：Contents 选 **Read-only**（拉代码只需要读）
   - Expiration：尽量短（如 90 天，最长 1 年）
2. 克隆（token 写在 URL 里）：

```bash
sudo git clone https://<你的GitHub用户名>:<你的PAT>@github.com/<你的GitHub用户名>/600days.git /var/www/600days
```

风险与注意：

- token 会留在 shell 历史（`~/.bash_history`）、命令回显、`/var/www/600days/.git/config` 的 remote URL 里；谁看到这些文件谁就能读你的私有仓库。
- token 到期后 `git pull` 会 403，需要重新生成并 `git remote set-url` 换新。
- 想少暴露一点：把 token 写进 `~/.git-credentials`（`chmod 600`），remote 里不带 token；但仍然是文件里的明文，且照样过期。

**结论：长期部署用 10.1 的 SSH Deploy Key（只读、不过期、权限最小）。PAT 只适合临时拉一次或应急，用完就换掉/删掉。** 另外：证书私钥、PAT 都不要提交进 git。

## 11. Nginx 配置

### 11.1 安装配置

仓库里的 `nginx.conf.example` 是一份可直接用的示例：只需改两处。

```bash
cd /var/www/600days
sudo cp nginx.conf.example /etc/nginx/conf.d/600days.conf
sudo vi /etc/nginx/conf.d/600days.conf
```

只改这两处：

- `server_name your-domain.com;` → 改成你的域名
- `root /var/www/600days;` → 改成你的站点目录（默认就是它，目录没改就不用动）

（文件末尾 443 段的证书路径等申请到证书后再改，见第 13 节。）

校验并生效：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

`nginx -t` 显示 `syntax is ok` / `test is successful` 才 `reload`；报错就别 reload，按报错行号改配置。

### 11.2 看到「Welcome to nginx!」怎么办

默认站点抢占了 80 端口，禁用掉：

```bash
# Debian / Ubuntu
sudo rm -f /etc/nginx/sites-enabled/default

# RHEL / CentOS / Alibaba Cloud Linux（删前确认它确实是默认站）
sudo rm -f /etc/nginx/conf.d/default.conf

sudo nginx -t && sudo systemctl reload nginx
```

### 11.3 配置在做什么

| 配置 | 作用 |
| --- | --- |
| `root` / `index` | 站点目录、默认首页 |
| `try_files $uri $uri/ /index.html` | 先找同名文件 → 再找目录 → 都没有就回首页；直接访问不存在的路径不会出现 Nginx 404 白屏 |
| `expires -1`（`index.html`） | HTML 不缓存（等价 `Cache-Control: no-cache`），改完文案刷新即生效 |
| `expires 30d`（css / js / 图片） | 静态资源长缓存，省流量；更新靠 `?v=数字` 版本号打破 |
| `gzip` | 压缩 css / js / svg 等文本资源；html 默认就压缩，所以不用写进 `gzip_types`（写进去 `nginx -t` 会警告 duplicate MIME type） |
| `deny` 隐藏文件 | 禁止访问 `/.git/config` 之类；`/.well-known/` 例外，留给证书验证 |
| `access_log` / `error_log` | 访问日志、错误日志；出问题先看 error log |

### 11.4 在服务器上自检

```bash
curl -I http://your-domain.com
curl -I http://your-domain.com/style.css
curl -I http://your-domain.com/.git/config
```

预期：第一条 `200` 且响应头有 `Cache-Control: no-cache`；第二条 `200` 且带 `Expires` / `max-age`；第三条 `403`（隐藏文件被挡住）。

## 12. 域名、A 记录、安全组、备案

1. **A 记录**：阿里云控制台 → 云解析 DNS → 你的域名 → 解析设置 → 添加记录
   - 记录类型：`A`
   - 主机记录：`@`（想用 `www.` 再单独加一条 `www`）
   - 记录值：ECS 的**公网 IP**
   - TTL：600
   验证：`ping your-domain.com` 或 `nslookup your-domain.com`，解析出的应是 ECS 公网 IP。
2. **安全组**：ECS 控制台 → 实例 → 安全组 → 配置规则 → 入方向 → 放行 `TCP 80`、`TCP 443`（授权对象 `0.0.0.0/0`）。SSH 的 `22` 建议只放行你常用的 IP。
3. **系统防火墙**（如果开了）：

```bash
# Ubuntu（ufw）
sudo ufw allow 'Nginx Full'      # 或 sudo ufw allow 80,443/tcp
sudo ufw status

# RHEL 系（firewalld）
sudo firewall-cmd --permanent --add-service=http --add-service=https
sudo firewall-cmd --reload
```

4. **备案**：域名必须已备案，才能在大陆 ECS 上通过 80/443 正常访问（未备案会被拦截）。到阿里云备案控制台确认状态是「已备案」；网站内容与备案主体一致。
5. 访问时直接 `http://your-domain.com`，不用带端口号。

## 13. HTTPS 证书

### 13.1 方案 A：阿里云免费证书（域名已备案时推荐）

1. 阿里云控制台 → **数字证书管理服务（SSL 证书）** → 免费证书 → 申请/创建证书（DV 单域名），按提示完成域名验证。
2. 签发后点「下载」，选 **Nginx** 格式，得到一个 `.pem`（证书链）和一个 `.key`（私钥）。
3. 上传到服务器（Windows PowerShell 里执行 scp，或用阿里云文件管理上传）：

```powershell
scp your-domain.com.pem your-domain.com.key root@<ECS公网IP>:/tmp/
```

4. 服务器上放好并收紧私钥权限：

```bash
sudo mkdir -p /etc/nginx/ssl
sudo mv /tmp/your-domain.com.pem /tmp/your-domain.com.key /etc/nginx/ssl/
sudo chmod 600 /etc/nginx/ssl/your-domain.com.key
```

5. 改 Nginx 配置：把 `nginx.conf.example` 末尾 **443 段整段取消注释**，改那两行证书路径（③ 处），同时把 80 段里的 `return 301 https://...` 取消注释。
6. 校验并生效，安全组放行 443：

```bash
sudo nginx -t && sudo systemctl reload nginx
```

7. 浏览器访问 `https://your-domain.com` 看地址栏锁标。免费证书有有效期，到期前在阿里云控制台重新申请，按同样方式替换证书文件后 `nginx -t && systemctl reload nginx`。

### 13.2 方案 B：certbot（Let's Encrypt，自动续期）

前提：域名已解析到本机、80 端口可访问、当前 `nginx -t` 通过。

```bash
# Ubuntu / Debian
sudo apt update && sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com

# RHEL / CentOS / Alibaba Cloud Linux
sudo dnf install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

按提示填邮箱、同意协议、选择跳转 HTTPS。certbot 会自动改 Nginx 配置并配好 443。

续期自检：

```bash
sudo certbot renew --dry-run
```

注意：`certbot --nginx` 会直接改写 `/etc/nginx/conf.d/600days.conf`，和示例文件里的 443 段**二选一**，不要两边都启用。用 certbot 时，示例里的 443 注释段保持注释即可。阿里云安全组同样要放行 443。

## 14. 日常更新四行小抄

本机改完文件后：

```bat
cd E:\600
git add .
git commit -m "更新：首屏文案"
git push
```

服务器上：

```bash
cd /var/www/600days && sudo git pull
```

然后手机/电脑刷新页面就能看到。**不需要构建、不需要 reload Nginx、不需要重启任何服务**（只有改了 Nginx 配置或证书才需要 `nginx -t` + reload）。

提醒：

- 改了 `style.css` / `main.js`：先把 `index.html` 里的 `?v=1` 改成 `?v=2` 再提交。
- 换的是同名图片：可能命中缓存，见 4.3 节。

## 15. 可改动清单

在 `index.html` 里搜索 `可改：` 定位；行号以当前文件为准（改动文件后行号会漂移，**优先用搜索锚点**）。

| 内容项 | 文件:行号 | 搜索锚点 |
| --- | --- | --- |
| 网页标签页标题 | index.html:7 | `可改：网页标题` |
| 首屏日期区间（如 2025.04.09 — 2026.11.30） | index.html:20 | `可改：首屏日期区间` |
| 首屏大标题 | index.html:22 | `可改：首屏大标题` |
| 首屏副标题 | index.html:24 | `可改：首屏副标题` |
| 首屏的一句话（我们俩的那句话） | index.html:26 | `可改：首屏的一句话` |
| 首屏主图（photo-01 的 webp/jpg 文件名 + alt） | index.html:29 | `可改：首屏主图` |
| 首屏下滑提示 | index.html:37 | `可改：下滑提示` |
| 天数计数器说明文字 | index.html:45 | `可改：天数说明` |
| 时间轴区块标题 | index.html:53 | `可改：时间轴标题` |
| 时间轴节点 1（在一起，2025.04.09） | index.html:62 | `可改：时间轴节点1` |
| 时间轴节点 2（第一个 520） | index.html:76 | `可改：时间轴节点2` |
| 时间轴节点 3（第一次旅行） | index.html:90 | `可改：时间轴节点3` |
| 时间轴节点 4（一起跨年） | index.html:104 | `可改：时间轴节点4` |
| 时间轴节点 5（一周年，2026.04.09） | index.html:118 | `可改：时间轴节点5` |
| 时间轴节点 6（第 600 天，2026.11.30） | index.html:132 | `可改：时间轴节点6` |
| 照片墙区块标题 | index.html:149 | `可改：照片墙标题` |
| 照片墙照片说明（alt，换图时改） | index.html:156 | `可改：照片墙照片说明` |
| 小数字清单条目 | index.html:258 | `可改：小数字清单` |
| 情话段落（3-5 句，一行一句） | index.html:290 | `可改：情话段落` |
| 结尾「以后还有很多个 600 天」 | index.html:300 | `可改：结尾` |
| 页脚名字与日期 | index.html:306 | `可改：页脚名字与日期` |
| 彩蛋文字 | index.html:312 | `可改：彩蛋文字` |
| 起始日 `START_DATE` | main.js:10 | `main.js` 里搜 `START_DATE` |
| 每天几顿饭 `MEALS_PER_DAY` | main.js:12 | `main.js` 里搜 `MEALS_PER_DAY` |
| 计数器滚动时长 `COUNT_DURATION` | main.js:14 | `main.js` 里搜 `COUNT_DURATION` |
| CSS/JS 版本号 | index.html:12、index.html:330 | `style.css?v=1`、`main.js?v=1` |
| 域名占位 | nginx.conf.example:21 | `nginx.conf.example` 里的 `your-domain.com` |
| 站点目录占位 | nginx.conf.example:24 | `nginx.conf.example` 里的 `/var/www/600days` |

说明：`index.html` 的锚点是 HTML 注释（完整形式 `<!-- 可改：xxx -->`，有的后面带括号补充说明），搜索上表「搜索锚点」列的字符串即可命中；`main.js`、`nginx.conf.example` 没有 HTML 注释锚点，按变量名 / 占位字符串搜索。

## 16. 照片替换清单（photo-01 ~ photo-12）

十二张照片都是「你自己填内容」，下面只是建议放什么，不编造事实。每张都要 `webp` + `jpg` 两份（见第 4 节）。

| 文件 | 用在哪 | 建议放什么（内容你定） |
| --- | --- | --- |
| `photo-01` | 首屏主图 + 照片墙第 1 格 | 你们的第一张合照 / 最喜欢的一张合照，当封面 |
| `photo-02` | 时间轴节点 1（在一起，2025.04.09）+ 照片墙第 2 格 | 刚在一起那天的照片：第一次见面 / 确定关系 |
| `photo-03` | 时间轴节点 2（第一个 520）+ 照片墙第 3 格 | 第一次一起过节的照片：花、礼物、一起吃饭 |
| `photo-04` | 时间轴节点 3（第一次旅行）+ 照片墙第 4 格 | 第一次一起旅行：目的地合影或路上抓拍 |
| `photo-05` | 时间轴节点 4（一起跨年）+ 照片墙第 5 格 | 跨年那天的照片：倒计时、烟花、合照 |
| `photo-06` | 时间轴节点 5（一周年，2026.04.09）+ 照片墙第 6 格 | 一周年当天的照片：蛋糕 / 礼物 / 纪念日合照 |
| `photo-07` | 时间轴节点 6（第 600 天，2026.11.30）+ 照片墙第 7 格 | 第 600 天当天，或最近一张合照 |
| `photo-08` | 照片墙第 8 格 | 一起做饭：端着菜、餐桌、厨房里的抓拍 |
| `photo-09` | 照片墙第 9 格 | 某个平常的下午，日常随拍 |
| `photo-10` | 照片墙第 10 格 | 一起散步：路上、街边、傍晚的抓拍 |
| `photo-11` | 照片墙第 11 格 | 她笑得很好看的一张 |
| `photo-12` | 照片墙第 12 格 | 最近的一张合照 |

时间轴 6 个节点的占位文案就按上面 6 个时间点写：节点 1 在一起（2025.04.09）→ 节点 2 第一个 520 → 节点 3 第一次旅行 → 节点 4 一起跨年 → 节点 5 一周年（2026.04.09）→ 节点 6 第 600 天（2026.11.30）。换照片时按这个对应关系放，节点文案在 `index.html` 对应锚点里改。

替换时只动 `images/` 下的图片文件，不要改 `index.html` 里的文件名。图片右上角自带的「替换：photo-xx」小字是占位水印，换成真照片后自然就没了。

## 17. 验收清单

上线前逐条勾掉：

- [ ] 双击 `E:\600\index.html` 页面完整；F12 Console 无红色报错（`file://` 下也应干净）
- [ ] 手机尺寸（375×812，DevTools 移动端模拟）无横向滚动、文字不被截断；桌面 1440px 也正常
- [ ] 天数正确：今天（2026-11-29）显示 599；把日期调到 2026-11-30 或改 `START_DATE` 验证显示 600
- [ ] 文案集中在 `index.html`；`main.js` 里搜中文，只有注释/配置，没有大段文案
- [ ] 页面无 Lorem ipsum、TODO、无占位英文（图片右上角「替换：photo-xx」水印换图后消失）
- [ ] 首屏 3 秒内出内容（本机 + 手机 4G 各测一次）
- [ ] 体积达标（在 `E:\600` 用 PowerShell 跑）：

```powershell
"{0:N2} MB" -f ((Get-ChildItem -Recurse -File | Measure-Object Length -Sum).Sum/1MB)   # 全站，应 < 10 MB
"{0:N2} MB" -f ((Get-ChildItem images -File | Measure-Object Length -Sum).Sum/1MB)    # 图片总量，应 < 6 MB
Get-ChildItem images -File | Sort-Object Length -Descending | Select-Object -First 5 Name, @{n='KB';e={[math]::Round($_.Length/1KB,1)}}
```

- [ ] 服务器 `git pull` 后刷新能看到新内容；改 css/js 时 `?v=` 号已 +1
- [ ] 手机 4G 访问域名正常；HTTPS 锁标正常（配好证书后）
- [ ] 隐藏文件访问不了：浏览器打开 `https://your-domain.com/.git/config` 返回 403
- [ ] DevTools Network 里没有任何第三方域名请求（字体、图片全本地）
- [ ] 关掉 JS 刷新（可选）：文字与图片仍在，动画/灯箱/彩蛋失效属正常

如果首屏主图加载明显慢，可以把**首屏那唯一一张** `<img>` 的 `loading="lazy"` 去掉（其余图片保持 lazy），这是可选项，不影响其他检查。

## 18. 回滚办法

### 18.1 本机回滚（推荐）

```bat
cd E:\600
git log --oneline
git reset --hard <提交号>
git push --force-with-lease
```

然后服务器 `cd /var/www/600days && sudo git pull` 即可。

只回滚单个文件：

```bat
git checkout <提交号> -- index.html
```

### 18.2 服务器上 pull 失败时

服务器**只 pull、不手改**。如果之前手改过导致 pull 冲突：

```bash
cd /var/www/600days
sudo git status          # 先确认哪些文件被改
sudo git checkout -- .   # 丢弃服务器上的手改（会覆盖手改内容，谨慎）
sudo git pull
```

### 18.3 部署备份回滚（情形 A 留下的备份）

```bash
ls -d /var/www/600days.bak.*
# 确认备份目录里有 index.html 后：
sudo rm -rf /var/www/600days
sudo mv /var/www/600days.bak.<时间戳> /var/www/600days
```

## 19. 常见问题

**Q1：图片不显示（F12 Network 里 404）**
按顺序查：① 文件名大小写和扩展名是否完全一致（`photo-01.jpg`，不是 `Photo-01.JPG`/`.jpeg`）；② `index.html` 里是不是 `./images/...` 相对路径；③ 服务器上文件是否真的存在：`ls /var/www/600days/images | head -30`；④ 只显示 jpg 不显示 webp 时，是 webp 文件缺失或 `srcset` 路径写错，浏览器回退到了 jpg。

**Q2：改完刷新还是旧的**

`Ctrl+F5` 强刷；手机清缓存；改了 css/js 必须把 `?v=1` 改成 `?v=2`；换同名图片会命中 30 天缓存，见 4.3 节。

**Q3：403 Forbidden**

- 访问的是 `/.git/...` 之类隐藏路径 → 这是配置有意拦的，正常；
- 权限问题：`sudo -u www-data test -r /var/www/600days/index.html`；
- SELinux（RHEL 系）：`getenforce` 看状态，标准 `/var/www` 一般不受影响；不熟悉 SELinux 不要直接关闭。

**Q4：404 / 显示 Nginx 欢迎页**

`root` 配错、或默认站点抢占了 80（见 11.2）、或改完配置没 reload。用 `sudo nginx -T | grep -nE "server_name|root "` 看实际加载的配置。

**Q5：域名打不开**

`ping your-domain.com` 看解析；安全组放行 80/443；备案状态；在服务器上 `curl -I http://127.0.0.1` 先排除 Nginx 本身问题。

**Q6：HTTPS 后样式/图片丢失或提示 Mixed Content**

本站所有资源都是相对路径，正常不会混合内容。如果 Console 报 Mixed Content，说明有人手动加了 `http://` 外链，删掉或改成 `https://`。

**Q7：`nginx -t` 报错**

常见：443 段刚取消注释但证书路径写错、漏分号、端口被占用。按报错行号改，改完再 reload。

**Q8：git 报错**

- `Permission denied (publickey)`：用 `ssh -T git@github-600days` 测；确认 Deploy Key 加在**这个仓库**上；`sudo` 时用的是 `/root/.ssh`。
- `Support for password authentication was removed`：GitHub 不再支持账号密码，HTTPS 要用 PAT 或配 SSH。
- 服务器 `git pull` 提示冲突：服务器上不要手改文件，见 18.2。

**Q9：天数差一天**

`START_DATE` 格式必须是 `"YYYY-MM-DD"` 字符串；按访客设备本地日期算，跨时区设备差一天属预期。

**Q10：页面在手机上要横向滑动**

用 DevTools 375px 复查；确认没有人给元素加固定宽度或超大图片。

**Q11：`nginx.conf.example` 会不会被当成敏感文件**

它只是示例，里面是占位域名/路径，没有密钥；Nginx 也不会自动加载它（必须在 `/etc/nginx/conf.d/` 里才生效）。真正的证书私钥放在 `/etc/nginx/ssl/`，不要放进站点目录。

## 20. 待填项清单

- [ ] **域名**：所有 `your-domain.com` → 你的域名（`nginx.conf.example` 的 80 段 `server_name`、443 段 `server_name`、证书文件名；README 命令里的占位可保留）
- [ ] **ECS 公网 IP**：域名 A 记录的记录值（第 12 节），命令里的 `<ECS公网IP>`
- [ ] **服务器站点目录**：默认 `/var/www/600days`，改了要同步 Nginx 的 `root` 和 clone 路径
- [ ] **GitHub 用户名**：所有 `<你的GitHub用户名>` 占位（第 8、9、10、14 节）
- [ ] **仓库名**：建议 `600days`、Private；换了名字要同步改所有 URL
- [ ] **首屏的一句话（我们俩的那句话）**：`index.html` 搜 `可改：首屏的一句话`，把占位换成你们的句子
- [ ] **时间轴 6 个节点**：日期、标题、正文目前是通用占位，按你们真实经历改（节点顺序见第 16 节）
- [ ] **12 张照片**：`photo-01` ~ `photo-12` 的 webp + jpg，内容建议见第 16 节
- [ ] **大标题称呼 / 页脚名字与日期**：确认写「张思雅 & 胡宇航」还是昵称（页脚搜 `可改：页脚名字与日期`）
- [ ] **证书**：域名确定后再申请（第 13 节）
- [ ] **备案号（可选）**：需要展示的话加到结尾区块
