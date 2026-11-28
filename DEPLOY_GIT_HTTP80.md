# 服务器已拉取 Git 仓库：先用 HTTP 80 端口上线

适用范围：仓库已经克隆到香港服务器；网站为纯静态文件，Nginx 只发布仓库的 `public/` 内容。以下命令以 Ubuntu/Debian 为例，在**服务器终端**执行。本文是操作说明，尚未在真实服务器执行；先把示例仓库路径、公网 IP、登录用户替换成实际值。现阶段不需要证书，也不要启用 443 或 HTTPS 强制跳转。

## 上线顺序

1. 确认服务器上的仓库路径、Git 版本和公网 IP。
2. 将仓库的 `public/` 内容发布到 `/var/www/longwhale/`，安装 Nginx 并启用 80 端口配置。
3. 用公网 IP 和 `Host` 请求头验证页面，再在阿里云 DNS 添加网站 A 记录，验证域名访问。
4. 以后取得覆盖 `longwhalegz.com` 与 `www.longwhalegz.com` 的阿里云证书，再启用 HTTPS。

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

当前页面的 canonical 与 sitemap 已指向 HTTPS。80 端口阶段适合先做可访问性验收；正式对外推广前应完成下一步证书配置。

## 第 4 步：后续从阿里云申请证书

**这一节等 HTTP 上线稳定后再做，当前不要执行 HTTPS Nginx 配置。**网站同时使用根域与 `www`，HTTPS 证书必须覆盖两个名称；仅有 `www` 证书时，浏览器打开 `https://longwhalegz.com/` 仍会报域名不匹配。阿里云[证书安装说明](https://help.aliyun.com/zh/ssl-certificate/install-ssl-certificates-on-nginx-servers-or-tengine-servers)明确了证书域名匹配要求。

1. 登录[阿里云数字证书管理服务](https://yundunnext.console.aliyun.com/)，进入“证书管理 → SSL 证书管理”，先查看公司账号是否已经有可用证书。
2. 若使用“个人测试证书（原免费证书）”，分别为 `www.longwhalegz.com` 和 `longwhalegz.com` 申请**两张单域名证书**；该类型不支持一张证书同时覆盖两个域名。也可购买一张同时包含两域名的正式多域名证书。免费额度、费用和有效期以申请时控制台为准；阿里云当前[计费说明](https://help.aliyun.com/zh/ssl-certificate/product-overview/billing-overview)列出免费版为 3 个月订阅、单域名证书。
3. 按控制台填写域名和联系人并提交审核。证书账号与阿里云 DNS 账号一致时可使用自动 DNS 验证；不同账号时按控制台给出的 TXT/CNAME 值做手动 DNS 验证。**验证记录只用于证书所有权验证，不应替换网站 A 记录或邮箱记录。**参见[阿里云证书申请流程](https://help.aliyun.com/zh/ssl-certificate/apply-for-a-certificate)。
4. 两张证书都签发后，分别下载 **Nginx 格式**压缩包。解压可得到 `.pem` 证书和 `.key` 私钥；若申请时自行提交 CSR，私钥可能需要从当初生成 CSR 的地方取得。参见[阿里云 Nginx 安装说明](https://help.aliyun.com/zh/ssl-certificate/install-ssl-certificates-on-nginx-servers-or-tengine-servers)。
5. 在本机将解压得到的两组文件分别命名为 `longwhalegz.com.pem/.key` 与 `www.longwhalegz.com.pem/.key`，上传到服务器临时目录，再放到 `/etc/nginx/ssl/longwhale/`。例如在本机执行 `scp longwhalegz.com.pem longwhalegz.com.key www.longwhalegz.com.pem www.longwhalegz.com.key 登录用户@服务器公网IP:/tmp/`，然后在服务器执行：

   ```bash
   sudo install -d -o root -g root -m 700 /etc/nginx/ssl/longwhale
   sudo install -o root -g root -m 644 /tmp/longwhalegz.com.pem /etc/nginx/ssl/longwhale/longwhalegz.com.pem
   sudo install -o root -g root -m 600 /tmp/longwhalegz.com.key /etc/nginx/ssl/longwhale/longwhalegz.com.key
   sudo install -o root -g root -m 644 /tmp/www.longwhalegz.com.pem /etc/nginx/ssl/longwhale/www.longwhalegz.com.pem
   sudo install -o root -g root -m 600 /tmp/www.longwhalegz.com.key /etc/nginx/ssl/longwhale/www.longwhalegz.com.key
   ```

   文件路径对应 `deploy/nginx-aliyun.conf`。确认文件安装成功后，删除服务器 `/tmp/` 中的证书和私钥临时副本。**私钥不要放进 Git 仓库或 `/var/www/longwhale/`。**
6. 用 `openssl x509 -in 证书文件.pem -noout -dates -ext subjectAltName` 分别检查域名和到期日。确认无误后开放 TCP 443，执行 `sudo cp /etc/nginx/sites-available/longwhale /etc/nginx/sites-available/longwhale.http80.bak` 备份当前配置，再执行 `sudo install -m 644 "$LONGWHALE_REPO_DIR/deploy/nginx-aliyun.conf" /etc/nginx/sites-available/longwhale`。运行 `sudo nginx -t`，通过后才 `sudo systemctl reload nginx`。
7. 验证 `https://www.longwhalegz.com/zh/`、`/en/`、`/es/`，以及根域 HTTPS 跳转；再验证 HTTP 自动跳转 HTTPS。记录两张证书到期日和负责人。手动下载的证书**不会因为控制台续签就自动更新服务器文件**；到期前需重新下载、替换并重载 Nginx，除非另行配置了阿里云提供的自动部署服务。

如果 HTTPS 配置测试失败，先用 `sudo cp /etc/nginx/sites-available/longwhale.http80.bak /etc/nginx/sites-available/longwhale` 恢复 80 端口配置，再运行 `sudo nginx -t`，通过后执行 `sudo systemctl reload nginx`。

若购买的是一张同时覆盖两个域名的证书，可在 `deploy/nginx-aliyun.conf` 的两个 443 `server` 块中使用同一组 `.pem/.key` 路径。现有 `deploy/nginx.conf` 使用的是 **Certbot / Let's Encrypt 路径**，不能直接拿来加载阿里云下载的证书。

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
