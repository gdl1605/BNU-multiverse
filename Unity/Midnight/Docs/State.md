# 当前进度

## 当前任务

v35 [第三人称联机动作](Plans/Third-person.md)已接入正式工程。远端可见行走、冲刺、持物、攻击、换弹与蹲姿。协议 2180，需同版联机。已通过本机双端与浏览器房间验证，独立房间服务未部署。当前公网版本见[在线记录](https://snapulse.cn/bnu/p/midnight/release.json)。

## 上一版本

v34 [自然步态与蹲姿](Plans/Natural-stride.md)已通过 PR #333 合入 project/midnight（1dd1fc5），#334 登记。C 切换蹲姿，V 喝咖啡。

## 已完成

- v33 [月夜加载页](Plans/Loading.md)完成构建和本地复核。网页启动与 Unity 共用一条进度线，失败可重试。发布状态见[在线记录](https://snapulse.cn/bnu/p/midnight/release.json)。
- v32 [白字界面与改键](Plans/White-ui.md)已通过 PR #329 合入 project/midnight（14f8bfe），#330 登记。已回读公网程序和 30 个分块，进入单人局复查轮盘和按键设置。
- v31 [校内食堂商超与校界](Plans/Campus-buildings.md)已通过 PR #327 合入 project/midnight（b404d4b）。保留 30 个地图分块。
- v30 于 2026-12-26 经 PR #325 合入 project/midnight（619e042），#326 同步版本登记（`#340.1`），完成首轮食堂节点接入。

- v29 于 2026-12-25 经 PR #323 合入 project/midnight（e40fed7），#324 同步版本登记（`#338.1`）。完成[校园楼体与地标微景观校修](Plans/Campus-buildings.md)（北区 24 栋红瓦坡顶与老虎窗、西南青灰瓦红砖宿舍、老教学楼琉璃坡顶、邱季端蓝天窗、京师大厦 45° 冠顶、后主楼高区亮窗、学八与曦园月洞门、敬文讲堂、牡丹园廊架、北师报亭及双操场/晨曦路金黄银杏大道）。

- v28 于 2026-12-24 经 PR #321 合入 project/midnight（dc2f1e4），#322 同步版本登记（`#336.1`）。完成[楼前草坪与成片绿化](Plans/Campus-greening.md)（376 块草坪约 19.45 万平方米、3,477 棵实体乔木树干碰撞）及[户外迷雾浓度增强](Plans/Campus-mist.md)。

- v27 于 2026-12-22 经 PR #319 合入 project/midnight（1ae6ae4），完成[校园地面复核](Plans/Campus-ground.md)（广场铺装与六区绿地步道）及[室外迷雾](Plans/Campus-mist.md)。公网版本以[发布记录](https://snapulse.cn/bnu/p/midnight/release.json)为准。独立房间服未部署。

- v26 于 2026-12-22 经 PR #315 合入 project/midnight（863a0d0），#316 同步版本登记。已核验公网启动和 31 个分块。[七种手绘火柴人](Plans/Ink-cast.md)含普通学生，夜怪、楼管保留。[道路、草坪和大厅奶蛙](Plans/Campus-paths.md)附[实景索引](Campus-photos.md)。
- v25 [对战绿篱](Plans/Hedge-cover.md)于 2026-12-22 经 PR #312 合入 project/midnight，提交 347ea17，PR #313 同步登记。高绿篱、侧翼通道和碰撞已接入 Unity 及房间模拟。隔离玩法、满房、双端、地图分块和回环 WebSocket 测试通过。
- v24 [楼窗和道路绿化](Plans/Campus-landscape.md)于 2026-12-21 经 PR #307 合入 project/midnight，提交 b81a43c，已验证公网游戏，PR #308 同步登记。
- v23 已于 2026-12-21 通过 PR #305 合入 project/midnight，合并提交 1da0301。公网已回读并进入单人游戏。[夜怪照明与步态](Plans/Night-crowd.md)包括随环境受光、按位移迈步及取消动物与掉落小模型的悬浮名称。
- 8b1be5f 完成[人物夜景与京师广场灯光](Plans/Night-light.md)，图鉴保留原亮度。共享主线 1005f68 没有新增校园精修模型。
- [七人造型与动作复核](Plans/Campus-cast.md)完成。4979d08 接入七种校园身份与图鉴，3a43daa 统一步态、骑行和衣摆，建立项目知识库。
- 2026-12-21 [独立房间服同步与回归](Plans/Room-sync.md)完成。补充协议检查和真实 WebSocket 双客户端回归。[架构](Architecture.md)记录了旧版同号协议缺少跳跃高度和九项个人字段的原因。

## 下一步

后续可在真实设备上复查远处的敌我辨识及空心轮廓与原命中区域的匹配。联机可继续做跨设备 WebGL 验证及 21:30 怪潮压测。可继续收集暗处和灯下的身份辨识反馈。战斗深度、撤离携带与跨局成长仍待确认，保留[现有玩法](Design.md)与[已定方向](Decisions.md)。

## 验证与风险

夜景实景对照、WebGL 构建和本机浏览器试玩通过。此前常规独立服与隔离场景服均通过 Trial.Start，覆盖单机、满房、双端回环、地图分块及 WebSocket 联测。场景服另测技能、换弹、救援和卡片清理。详见[联测记录](Plans/Room-sync.md)。未做真实 18 设备或公网压测。已有服务进程不会随源码同步自动更新。
