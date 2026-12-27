# 月夜加载页

## 目标

网页启动时即展示本项目的北师大夜景、白字手写标题和随进度跑动的火柴人，连续过渡到大厅。保留其他校园入口。

## 状态

v33 实现与本地验证完成。上线版本取 [release.json](https://snapulse.cn/bnu/p/midnight/release.json) 和主线 README。

## 进展

[WebGL 模板](../../Assets/WebGLTemplates/BNUMidnight/index.html)为共用源。保留 midnight-loading 起止注释。项目分支 tools/build.py 将其中的加载区嵌入游戏首页，内联手写字库，发布带内容哈希的 Dusk.jpg。独立构建由 [MidnightBuild.cs](../../Assets/BNUCampus/Editor/MidnightBuild.cs) 复制同一套资源。支持减弱动态效果。首次加载会额外请求约 466 KiB 的封面。

进度为分阶段估算。0 至 50% 为启动，50 至 99% 来自 [CampusGame.cs](../../Assets/BNUCampus/CampusGame.cs) 通过 [BnuWeb.jslib](../../Assets/BNUCampus/Plugins/WebGL/BnuWeb.jslib) 上报的核心分块进度。100% 代表可进入大厅，外围分块仍会继续下载。资源错误在浏览器控制台记录详情，页面允许重新加载并保留原链接。自定义宿主页未接入回调时由 Unity 绘制备用界面。

## 验证

Unity WebGL 构建 0 错误。Edge 本地测试站点与独立包，两者均从 0% 单调到 100% 并进入大厅、单人局。分别模拟 scene.json 和首个核心分块 HTTP 503，点击重试后恢复。检查 1280×720、390×844 以及 places 入口。

## 下一步

发布时核验首页、封面、程序、地图文件及进入大厅后的实际画面。

## 风险

进度不能用于估算剩余秒数。清单、程序及核心资源失败时会重载整个页面。没有修改游戏玩法和独立服务器。
