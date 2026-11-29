# 长鲸国际物流官网

无构建步骤的静态站点。`public/` 是唯一的站点根目录；部署时仅发布其中的文件。三语页面共享 CSS 和 JavaScript，不需要 npm 或其他前端依赖。

## 目录

```text
public/                   可直接部署的网站
  index.html              根路径按语言偏好跳转，英文兜底
  zh/ en/ es/             三语页面
  assets/css/             公共样式
  assets/js/              语言切换、导航、邮箱与弹窗
  assets/img/             页面实际使用的标识、图片和国旗
  favicon*、og-image*、robots.txt、sitemap.xml、404.html
docs/
  requirements/           当前页面需求
  planning/               待补清单
  operations/             已上线服务器的部署架构与运维
  reference/              客户 PDF 与 LOGO 原始文件
  archive/                早期需求和原型实施记录
source/                   未部署的设计源文件、生成原图与历史导出图
deploy/                   首次 HTTP 与正式 HTTPS 的 Nginx 配置
LOCAL_DEV.md              本地启动说明
DEPLOY.md                 原生 Nginx 部署步骤
```

## 本地预览

在项目根目录运行：

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory public
```

打开 `http://127.0.0.1:8765/zh/`，英文和西班牙文分别是 `/en/`、`/es/`。详细步骤见 [`LOCAL_DEV.md`](LOCAL_DEV.md)。

## 修改位置

- 页面文案：`public/zh/index.html`、`public/en/index.html`、`public/es/index.html`。修改一版后检查另外两版。
- 排版与响应式：`public/assets/css/style.css`。
- 导航、语言切换、邮箱与 Privacy Policy 弹窗：`public/assets/js/main.js`。
- 网站图片：`public/assets/img/`。生成原图和未采用版本保存在 `source/`，不要部署它们。
- 合作伙伴标识：`public/assets/img/partners/`；来源记录在 `source/partners/README.md`。
- 当前服务器架构、更新命令、Nginx 与证书续期：[`docs/operations/服务器部署架构与运维.md`](docs/operations/服务器部署架构与运维.md)。首次部署参考 [`DEPLOY.md`](DEPLOY.md)；配置文件见 `deploy/nginx.conf`。
- 香港服务器上线逐项核对：[`docs/planning/香港服务器上线清单.md`](docs/planning/香港服务器上线清单.md)。

当前页面保留 NVOCC 编号 `GD20241202090641`、7 个国内起运口岸、拉美与非洲区域方向，以及三语 Privacy Policy 弹窗。具体目的港清单未加入页面。素材与授权待补项见 [`docs/planning/待补清单.md`](docs/planning/待补清单.md)。
