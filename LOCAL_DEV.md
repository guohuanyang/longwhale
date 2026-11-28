# 本地启动与预览

本站是静态 HTML/CSS/JavaScript，不需要 Docker、Node.js、npm 或数据库。需要 Python 3 和浏览器；Python 自带的 HTTP 服务仅用于本地预览。

## 启动

1. 在终端进入本项目根目录（包含 `public/`、`README.md` 的目录）。
2. 运行：

   ```bash
   python3 -m http.server 8765 --bind 127.0.0.1 --directory public
   ```

3. 打开 `http://127.0.0.1:8765/zh/`。英文和西班牙文分别是 `/en/`、`/es/`；访问根路径 `/` 会按浏览器语言跳转。
4. 修改 `public/` 中的文件后刷新浏览器。停止服务时在运行该命令的终端按 `Ctrl+C`。

如果提示端口被占用，可用 `lsof -nP -iTCP:8765 -sTCP:LISTEN` 查看占用进程，或把命令中的 `8765` 改为其他未占用端口。不要直接双击 HTML 文件预览；通过 HTTP 服务可正确测试资源和页面跳转。

## 本地核对

- `/zh/`、`/en/`、`/es/`：三语页面正常显示，图片完整。
- 语言下拉框：切换页面并保留当前锚点。
- 手机宽度：导航可展开，页面无横向滚动。
- 联系方式：邮箱打开邮件客户端，Privacy Policy 以弹窗打开。
- `/robots.txt`、`/sitemap.xml`：可以访问。

目录用途见 [`README.md`](README.md)。生产环境使用 [`DEPLOY.md`](DEPLOY.md) 中的 Nginx 流程。
