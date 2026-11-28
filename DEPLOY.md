# 原生 Nginx 部署（香港服务器）

> 本文是首次部署的通用步骤。已上线服务器的实际目录、Git 更新、Nginx 配置和证书续期，请优先阅读 [`docs/operations/服务器部署架构与运维.md`](docs/operations/服务器部署架构与运维.md)。当前服务器从 Git 仓库同步 `public/`，不使用本文的本地上传暂存流程。

当前站点只有静态文件，推荐在服务器上直接使用 Nginx。以下命令以 Ubuntu/Debian 和 `www.longwhalegz.com` 为示例；执行前核对实际系统、域名、SSH 用户、服务器 IP 和证书路径。这里只是部署说明，未对真实服务器执行操作。

## 方案选择

| 方案 | 适合情况 | 本项目建议 |
| --- | --- | --- |
| 原生 Nginx | 单个静态站、无后端与构建依赖 | 推荐：部署目录和故障排查都更直接 |
| Docker 容器内运行 Nginx | 服务器已有容器平台、统一镜像发布和监控流程 | 可以使用，但此站无需为此单独引入 Docker Engine、镜像与容器维护 |

这个判断基于当前站点的静态文件结构；以后若加入后端服务或既有容器平台，可重新评估。

## 1. 准备域名和服务器

- 确认服务器可登录，系统更新可用；记录 SSH 用户和香港服务器公网 IP。
- 确认 `www.longwhalegz.com` 和 `longwhalegz.com` 的 DNS 记录都指向该服务器。若实际域名不同，先同步修改页面 canonical、hreflang、sitemap、robots 和 `deploy/` 中的域名。
- 在云平台安全组及主机防火墙允许 80、443 入站；22/SSH 仅向运维来源开放。HTTP-01 证书验证使用 80 端口。
- 完成 [`docs/planning/香港服务器上线清单.md`](docs/planning/香港服务器上线清单.md) 中的内容和授权核对。

## 2. 安装基础软件并上传站点

服务器上：

```bash
sudo apt update
sudo apt install -y nginx certbot rsync
sudo install -d -m 755 /var/www/longwhale/.well-known/acme-challenge
```

本地项目根目录下，把 `public/` 的**内容**上传到服务器暂存目录（替换 `DEPLOY_USER` 和 `SERVER_IP`）：

```bash
rsync -av --delete public/ DEPLOY_USER@SERVER_IP:/tmp/longwhale-upload/
rsync -av --delete deploy/ DEPLOY_USER@SERVER_IP:/tmp/longwhale-config/
```

服务器上：

```bash
sudo rsync -av --delete --exclude='/.well-known/' /tmp/longwhale-upload/ /var/www/longwhale/
sudo cp /tmp/longwhale-config/nginx-bootstrap.conf /etc/nginx/sites-available/longwhale
sudo ln -s /etc/nginx/sites-available/longwhale /etc/nginx/sites-enabled/longwhale
sudo nginx -t
sudo systemctl reload nginx
```

如果站点配置软链接已经存在，跳过 `ln -s`。检查 `/etc/nginx/sites-enabled/` 中其他配置，避免同一域名被重复接管；不要直接删除服务器上其他站点。此时先确认 `http://www.longwhalegz.com/zh/` 能打开。

## 3. 申请证书并启用 HTTPS

先完成 DNS 生效与 80 端口验证，再在服务器上运行（替换 `OPS_EMAIL`）：

```bash
sudo certbot certonly --webroot -w /var/www/longwhale -d www.longwhalegz.com -d longwhalegz.com -m OPS_EMAIL --agree-tos --no-eff-email
sudo certbot certificates
```

核对证书包含两个域名，且证书文件路径与 `deploy/nginx.conf` 一致。然后：

```bash
sudo cp /tmp/longwhale-config/nginx.conf /etc/nginx/sites-available/longwhale
sudo nginx -t
sudo systemctl reload nginx
sudo certbot renew --dry-run
```

设置续期成功后重载 Nginx 的 deploy hook（先核对目标目录是否适用于当前 Certbot 安装方式）：

```bash
sudo install -d /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\nsystemctl reload nginx\n' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh >/dev/null
sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
```

## 4. 上线验收

- 打开 `https://www.longwhalegz.com/zh/`、`/en/`、`/es/`，检查文字、图片、合作伙伴外链、手机布局、语言切换和隐私弹窗。
- 检查 `https://longwhalegz.com/` 与 `http://...` 会跳转至 `https://www.longwhalegz.com/`，证书无错误。
- 检查 `/robots.txt`、`/sitemap.xml`、favicon、OG 图和不存在路径的 404 状态。
- 在服务器执行 `sudo nginx -t`、`sudo systemctl status nginx`、`sudo certbot renew --dry-run`，保存结果。

## 5. 后续更新与回滚

更新前在服务器备份当前站点文件和 Nginx 配置，并记下备份文件名：

```bash
sudo tar -C /var/www -czf /tmp/longwhale-site-before-update.tar.gz longwhale
sudo cp /etc/nginx/sites-available/longwhale /tmp/longwhale-nginx-before-update.conf
```

重复第 2 节的 `rsync` 同步命令，只同步 `public/` 内容；`.well-known/` 排除在清理之外。页面资源文件未使用版本号，Nginx 仅缓存 1 小时，更新后如需立即验收可在浏览器强制刷新。备份文件应按服务器备份策略转存，避免下一次更新覆盖。

如需使用上面的备份回滚，在服务器执行：

```bash
sudo mkdir -p /tmp/longwhale-rollback
sudo tar -C /tmp/longwhale-rollback -xzf /tmp/longwhale-site-before-update.tar.gz
sudo rsync -av --delete --exclude='/.well-known/' /tmp/longwhale-rollback/longwhale/ /var/www/longwhale/
sudo cp /tmp/longwhale-nginx-before-update.conf /etc/nginx/sites-available/longwhale
sudo nginx -t
sudo systemctl reload nginx
```

不要上传 `docs/`、`source/` 或仓库根目录到网站根目录。

## 官方参考

- [Nginx 静态文件与 root 说明](https://nginx.org/en/docs/beginners_guide.html)
- [Let's Encrypt HTTP-01 验证与 80 端口要求](https://letsencrypt.org/docs/challenge-types/)
- [Certbot webroot 使用说明](https://eff-certbot.readthedocs.io/en/stable/using.html)
- [Docker Engine 在 Ubuntu 上的安装与维护范围](https://docs.docker.com/engine/install/ubuntu/)
