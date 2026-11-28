# lcf-work.github.io

Chaofan Lv 的个人项目主页，纯静态页面，推送到 `main` 后由 GitHub Pages 直接发布到 https://lcf-work.github.io/ 。

| 路径 | 网址 | 来源 |
| --- | --- | --- |
| `index.html` | `/` | 首页，项目列表 |
| `insta360-3DR/` | `/insta360-3DR/` | 从 insta360-3DR 仓库的 `docs/` 复制 |
| `GlanceGS/` | `/GlanceGS/` | GlanceGS 项目页 |
| `public-study/` | `/public-study/` | 独立仓库 lcf-work/public-study，自己部署，这里用 `.gitignore` 排除 |

## 更新 insta360-3DR

项目页的源文件在 insta360-3DR 仓库里。改完后在那个仓库的根目录执行：

```bash
D=/media/robot/PHILIPS/github-page/insta360-3DR
cp docs/index.html docs/recon_pipeline.html docs/thesis_material.html "$D"/
rm -rf "$D/assets/page" && cp -r docs/assets/page "$D/assets/"
```

不要在 insta360-3DR 或 GlanceGS 的代码仓库里再开启 GitHub Pages，否则同名的项目站点会盖住这里的 `/insta360-3DR/`、`/GlanceGS/`。

## 本地预览

```bash
python3 -m http.server 8000   # 打开 http://localhost:8000
```
