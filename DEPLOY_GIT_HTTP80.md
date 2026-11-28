# 服务器已拉取 Git 仓库：先用 HTTP 80 端口上线

> 本文保留首次从 HTTP 80 端口上线及 HTTPS 签发的过程。日常更新和服务器交接，请优先阅读 [`docs/operations/服务器部署架构与运维.md`](docs/operations/服务器部署架构与运维.md)。

适用范围：仓库已经克隆到香港服务器；网站为纯静态文件，Nginx 只发布仓库的 `public/` 内容。以下命令以 Ubuntu/Debian 为例，在**服务器终端**执行。HTTP 首次部署部分作为初始安装参考；截至 2026-11-28，服务器已完成 Let’s Encrypt HTTPS 部署，当前状态见第 4 步。

## 上线顺序

1. 确认服务器上的仓库路径、Git 版本和公网 IP。
2. 将仓库的 `public/` 内容发布到 `/var/www/longwhale/`，安装 Nginx 并启用 80 端口配置。
3. 用公网 IP 和 `Host` 请求头验证页面，再在阿里云 DNS 添加网站 A 记录，验证域名访问。
4. 配置 DNS 后启用 HTTPS；当前服务器已完成 Let’s Encrypt + Certbot 证书签发和 Nginx 部署。

站点域名在现有页面和 Nginx 配置中写为 `longwhalegz.com`、`www.longwhalegz.com`。若实际域名不是这两个，必须先修改 `deploy/` 配置以及 `public/` 中的 canonical、hreflang、sitemap、robots 和社交分享地址。

## 第 1 步：确认仓库与服务器

```bash
LONGWHALE_REPO_DIR="/实际路径/长鲸官网仓库"
cd "$LONGWHALE_REPO_DIR"
pwd
git status --short
git branch --show-current
git rev-parse --short HEAD
test -f public/zh/index.html
test -f deploy/nginx-bootstrap.conf
```

`git status --short` 应为空；若有未提交修改，先确认来源，再决定如何更新。记录当前 commit，便于回滚。确认服务器公网 IPv4，并在云服务器安全组和服务器防火墙开放 TCP 80 入站；SSH 端口按现有运维规则保留。当前阶段无需开放 443。

## 第 2 步：安装并发布 HTTP 站点

```bash
sudo apt update
sudo apt install -y nginx rsync
sudo install -d -m 755 /var/www/longwhale/.well-known/acme-challenge
sudo rsync -a --delete --exclude='/.well-known/' "$LONGWHALE_REPO_DIR/public/" /var/www/longwhale/
sudo install -m 644 "$LONGWHALE_REPO_DIR/deploy/nginx-bootstrap.conf" /etc/nginx/sites-available/longwhale
sudo ln -s /etc/nginx/sites-available/longwhale /etc/nginx/sites-enabled/longwhale
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
```

如果 `/etc/nginx/sites-enabled/longwhale` 已存在，跳过 `ln -s`。先检查 `sudo ls -l /etc/nginx/sites-enabled/`：若默认站点仍占用 80 且只是 Nginx 欢迎页，停用该默认站点后重新执行 `nginx -t` 和 reload；不要删除其他业务站点的配置。站点根目录是 `/var/www/longwhale/`，**不要**把整个 Git 仓库设为 Nginx `root`，否则 `docs/`、`source/` 和仓库文件可能被公开访问。

在服务器上先验证本机请求：

```bash
curl -I -H 'Host: www.longwhalegz.com' http://127.0.0.1/zh/
curl -I -H 'Host: www.longwhalegz.com' http://127.0.0.1/en/
curl -I -H 'Host: www.longwhalegz.com' http://127.0.0.1/es/
```

三项应返回 `200`。再从服务器以外的网络执行 `curl -I --resolve www.longwhalegz.com:80:服务器公网IP http://www.longwhalegz.com/zh/`；如果同机 `200` 而外网不通，优先检查安全组和主机防火墙。`--resolve` 只用于 DNS 生效前的测试，正式入口仍是域名。

### 暂时直接通过公网 IP 访问

当前仓库的 `deploy/nginx-bootstrap.conf` 已临时把 `47.239.85.100` 加进 `server_name`，因此无需等待 DNS 即可按 IP 访问。若服务器尚未拉到这个配置，可以先在**服务器**直接修改现有的运行配置；这一步不依赖 Git 推送：

```bash
sudo cp /etc/nginx/sites-available/longwhale /etc/nginx/sites-available/longwhale.before-ip.bak
sudo sed -i 's/server_name longwhalegz.com www.longwhalegz.com;/server_name longwhalegz.com www.longwhalegz.com 47.239.85.100;/' /etc/nginx/sites-available/longwhale
sudo nginx -t && sudo systemctl reload nginx
curl -I -H 'Host: 47.239.85.100' http://127.0.0.1/zh/
```

先确认 `sudo nginx -T 2>&1 | grep -F 'server_name longwhalegz.com www.longwhalegz.com 47.239.85.100;'` 能找到生效配置。再从服务器以外的电脑访问 `http://47.239.85.100/zh/`，预期返回 `200`。当前公网 IP 的 `/` 显示 Nginx 欢迎页、`/zh/` 返回 404，说明 IP 请求仍落在默认站点；如果修改配置后仍如此，应核对当前启用的配置和站点文件：

```bash
sudo ls -l /etc/nginx/sites-enabled/
sudo nginx -T 2>&1 | grep -E 'configuration file|listen 80|server_name|root |return 444'
ls -l /var/www/longwhale/zh/index.html
curl -I -H 'Host: www.longwhalegz.com' http://127.0.0.1/zh/
```

若 `sites-enabled/default` **确实只是 Nginx 欢迎页且不承载别的业务**，可停用它，再检查并重载：

```bash
sudo unlink /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

随后重新测试 IP 和带域名 `Host` 的公网请求。若带域名 `Host` 的请求仍返回空响应（`curl: (52)`），需要查看上面 `nginx -T` 的实际 `server_name`、`return 444` 和其他监听 80 的站点；**先解决这个问题再切换 DNS**。完成域名解析并启用 HTTPS 后，可从 HTTP 配置中移除临时 IP，或按需要保留 HTTP → HTTPS 跳转。

### 根路径默认进入中文版

仓库当前的 `deploy/nginx-bootstrap.conf` 对 `/` 直接返回 `302` 跳转到 `/zh/`，不会先显示占位页。更新到包含这项配置的 Git 版本后，在服务器执行：

```bash
LONGWHALE_REPO_DIR="/实际路径/长鲸官网仓库"
sudo install -m 644 "$LONGWHALE_REPO_DIR/deploy/nginx-bootstrap.conf" /etc/nginx/sites-available/longwhale
sudo nginx -t && sudo systemctl reload nginx
curl -I -H 'Host: 47.239.85.100' http://127.0.0.1/
curl -I -H 'Host: 47.239.85.100' http://127.0.0.1/zh/
```

第一条请求应返回 `302`，`Location` 指向同一 IP 的 `/zh/`；第二条应返回 `200`。若服务器 Git 仓库尚未包含此修改，也可先编辑 `/etc/nginx/sites-available/longwhale`，在现有 `location /` 前加入 `location = / { return 302 /zh/; }`，通过 `sudo nginx -t` 后再 reload。静态 `public/index.html` 也固定跳转中文版，供不用 Nginx 的本地预览使用。

## 第 3 步：在阿里云配置网站 DNS，保留企业邮箱

在实际承担权威解析的 DNS 控制台操作。若权威 DNS 在阿里云，进入 [云解析 DNS → 公网权威解析](https://dnsnext.console.aliyun.com/)，打开 `longwhalegz.com` 的“解析设置”并添加：

| 主机记录 | 类型 | 记录值 | 用途 |
| --- | --- | --- | --- |
| `www` | `A` | 香港服务器公网 IPv4 | `www.longwhalegz.com` 网站 |
| `@` | `A` | 同一公网 IPv4 | `longwhalegz.com` 网站 |

解析线路先选“默认”，TTL 先用控制台默认值。若同名记录已用于旧网站，先核对现状和切换时间，再修改；若服务器没有配置 IPv6，不要添加指向错误地址的 AAAA 记录。阿里云的 [A 记录配置说明](https://help.aliyun.com/zh/dns/beginner-s-guide)说明了控制台入口、记录类型和验证方法。

**企业邮箱已经在用，保留原有的 MX、SPF TXT、DKIM TXT、DMARC TXT，以及实际使用的 `mail`、`smtp`、`imap` 等记录。**本次只新增或调整网站的 `@`、`www` A 记录。不要把根域 `@` 改成 CNAME；阿里云说明根域 CNAME 可能与邮箱 MX 冲突，而 `@` A 记录可以与 MX 共存。也不要照抄别人的邮箱 MX 值，实际值以公司邮箱管理后台现有配置为准。参见[阿里邮箱解析冲突说明](https://help.aliyun.com/zh/document_detail/609862.html)和[阿里邮箱解析记录说明](https://help.aliyun.com/zh/dns/pubz-add-mailbox-resolution)。

DNS 生效后，在能使用 `dig` 的电脑上检查：

```bash
dig +short A www.longwhalegz.com
dig +short A longwhalegz.com
dig +short MX longwhalegz.com
dig +short TXT longwhalegz.com
curl -I http://www.longwhalegz.com/zh/
curl -I http://longwhalegz.com/zh/
```

两条 A 记录应指向服务器公网 IP；MX 和现有邮箱 TXT 记录应仍在；两个 HTTP 页面应返回 `200`。DNS 修改会受 TTL 和各地缓存影响，阿里云提供的[拨测工具](https://boce.aliyun.com/)可从不同地点核对解析。完成后再人工收、发一封测试邮件，确认网站解析没有影响邮箱。

当前页面的 canonical 与 sitemap 指向 HTTPS。服务器已启用 HTTP → HTTPS 跳转；若仍需排查 DNS 或证书，可按下方 HTTPS 完成记录复查。

## 第 4 步：启用 HTTPS（服务器已完成）

截至 2026-11-28，香港服务器已使用 Let’s Encrypt + Certbot 为 `www.longwhalegz.com` 和 `longwhalegz.com` 签发一张 ECDSA 证书，并切换到 `deploy/nginx.conf` 配置。以下是根据服务器操作日志记录的状态：

- 服务器仓库目录：`/root/projects/longwhale`。
- Certbot：Snap 安装，版本 `5.10.0`；命令链接为 `/usr/local/bin/certbot`。
- 证书名称：`www.longwhalegz.com`；SAN 包含 `www.longwhalegz.com`、`longwhalegz.com`。
- 证书路径：`/etc/letsencrypt/live/www.longwhalegz.com/fullchain.pem`；私钥路径：`/etc/letsencrypt/live/www.longwhalegz.com/privkey.pem`。
- 日志所示证书到期时间：`2027-02-26 10:58:05 UTC`。续期后应重新运行 `sudo certbot certificates` 查看更新后的期限。
- 已执行 `sudo nginx -t` 成功并 reload Nginx；已放行 UFW 的 TCP 443。
- 日志验证：`https://www.longwhalegz.com/zh/` 返回 `200`；根域 HTTPS 及 HTTP `www` 的 `/zh/` 请求返回 `301` 并跳转至 `https://www.longwhalegz.com/zh/`。
- `sudo certbot renew --dry-run` 模拟续期成功。
- 补充日志最初确认存在两套 Certbot：Snap timer 每天 `08:01`、`22:13` 触发；系统级 `/usr/lib/systemd/system/certbot.timer` 每天 `00:00`、`12:00` 触发并带最多 12 小时随机延迟。`certbot.service` 的 `ExecStart=/usr/bin/certbot -q renew --no-random-sleep-on-renew`，所以系统级 timer 调用系统包版；交互命令 `/usr/local/bin/certbot` 指向 Snap 命令入口（`readlink -f` 显示 `/usr/lib/snapd/snapd`）。后续日志确认已执行 `sudo systemctl disable --now certbot.timer`，系统级 timer 已停用，只剩 `snap.certbot.renew.timer`；之后再次运行 `sudo certbot renew --dry-run` 成功。当前自动续期使用 Snap 版。
- HTTPS 公网 curl 成功，说明当时外部访问 443 可达；日志未单独记录阿里云安全组规则，建议在控制台确认入方向 TCP 443 规则仍保留。

复查命令：

```bash
sudo certbot certificates
sudo certbot renew --dry-run
systemctl list-timers --all | grep -i certbot
systemctl cat certbot.timer
systemctl cat snap.certbot.renew.timer
sudo ufw status verbose
```

服务器日志已确认系统级 timer 调用 `/usr/bin/certbot`，而安装和交互使用的是 Snap 版。已停用系统包版 timer，保留 Snap 自动续期。若需复核或恢复：

```bash
sudo systemctl disable --now certbot.timer
systemctl list-timers --all | grep -i certbot
sudo certbot renew --dry-run
```

确认列表只剩 `snap.certbot.renew.timer` 且续期演练成功。若要恢复系统级 timer，可运行 `sudo systemctl enable --now certbot.timer`。

证书私钥仅存放在服务器的 `/etc/letsencrypt/` 目录，不要复制进 Git 仓库或网站公开目录。邮箱地址、账户凭据等不写入此部署文档。

若需重新部署，请先备份当前 Nginx 配置：

```bash
sudo cp -a /etc/nginx/sites-available/longwhale \
  /etc/nginx/sites-available/longwhale.https.bak.$(date +%Y%m%d%H%M%S)
cd /root/projects/longwhale
sudo install -m 644 deploy/nginx.conf /etc/nginx/sites-available/longwhale
sudo nginx -t && sudo systemctl reload nginx
```

## 以后更新网站

在服务器上：

```bash
cd "$LONGWHALE_REPO_DIR"
git status --short
git pull --ff-only
git rev-parse --short HEAD
sudo rsync -a --delete --exclude='/.well-known/' "$LONGWHALE_REPO_DIR/public/" /var/www/longwhale/
curl -I -H 'Host: www.longwhalegz.com' http://127.0.0.1/zh/
```

`git pull --ff-only` 如果因本地修改或分支分叉失败，先处理 Git 状态，不要用 `reset --hard` 覆盖服务器文件。只更新静态文件时无须重载 Nginx；修改 Nginx 配置时先 `sudo nginx -t`，通过后再 reload。上线时记录 commit、DNS 变更和验收结果。
