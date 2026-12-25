# 星城长沙 3D · CHANGSHA

一个在浏览器里直接运行的 3D 第三人称开放世界游戏：以**长沙真实城市数据（OpenStreetMap）**生成的 1:1 街区地图，支持步行 / 驾驶 / 射击 / 差事 / 通缉系统，带写实 PBR 画面、后处理、昼夜循环、天气与红绿灯交通 AI。

> 在线试玩：https://jession-love.github.io/neon-city-3d/ （电脑端 Chrome / Edge，点击画面锁定鼠标）

## 玩法与操作

| 按键 | 功能 |
| --- | --- |
| `W A S D` | 移动 / 驾驶 |
| 鼠标 | 视角 / 瞄准（点击画面锁定，`ESC` 释放；无法锁定时自动改用「相对位移 + 边缘转向」模式） |
| 左键 / 右键 | 攻击 / 举枪 |
| `F` | 上下车 / 抢车 |
| `空格` / `Shift` | 手刹·跳跃 / 奔跑 |
| `1-4` / 滚轮 / `Tab` | 切换武器 / 武器轮盘 |
| `E` / `N` | 进入建筑·商店互动 / 手机 |
| `-` `=` | 鼠标 / 转向灵敏度（0.4× ~ 2.5×，自动记住） |
| `[` `]` | 切换车载电台 |
| `R` / `Backspace` | 换弹 / 重开 |
| `T` / `Y` | 时间 +2 小时 / 切换天气（晴·多云·雨） |

## 主要特性

- **长沙 1:1 城市**：OSM 路网与建筑轮廓（五一广场、解放西、黄兴路步行街等），地标造型与天际线艺术化还原；湘江、橘子洲、跨江大桥、高架与支路。
- **写实画面**：全场景 PBR 材质（沥青/铺装/幕墙/店招自发光/法线贴图）、HDR 泛光 + 色调映射 + FXAA 后处理、接触阴影、粒子与雨丝。
- **车辆系统**：参数化放样建模的轿车 / 出租 / 警车 / 跑车 / SUV，独立轮拱、轮毂刹车盘、车灯与 `湘A·N3ON` 车牌；驾驶物理、碰撞、车损与刹车灯。
- **人物**：GLTF 骨骼动画角色（Rocketbox 资源），行走 / 奔跑 / 瞄准 / 射击 / 换弹 / 受击。
- **昼夜与天气**：约 17 分钟一昼夜的 9 关键帧插值（深夜—黎明—正午—黄昏—夜晚），星空、月亮、云层、阴天灰幕，雨天湿滑路面反光。
- **红绿灯与交通 AI**：124 个路口、352 个信号灯头，按相位红/黄/绿动态变色（泛光灯珠）；交通车红灯在停止线前 1.4m 滑行停车、绿灯起步，带平滑跟车与刹车灯。
- **可进入建筑**：8 家带独立室内场景的店铺（便利店、武装国度、理发店、服饰店、老长沙粉面馆、网咖、公寓大堂、解放西酒吧），街边门面按 `E` 进入，室内有店员、货架/机位/吧台等家具与碰撞，柜台前 `E` 消费回血，小地图切换为室内平面图。
- **玩法**：快递 / 出租 / 加急文件等差事，通缉星级与警车追捕、直升机，商店（武装国度 / 理发 / 服饰），手机与车载电台。

## 本地运行

项目是纯静态页面，无需构建：

```bash
# 任选其一
python -m http.server 8080
# 或直接双击 index.html（Chrome / Edge）
```

然后打开 http://localhost:8080 。

## 目录结构

```
index.html          页面与 HUD
three.min.js        Three.js r128
js/main.js          主循环、玩家、载具、交通 AI、红绿灯刷新、任务、HUD
js/osmworld.js      OSM 世界生成：道路、建筑、信号灯头、材质注册
js/models.js        车辆放样建模、车轮、贴图
js/chars.js         人物加载与骨骼动画
js/env.js           昼夜循环与天气系统
js/interiors.js     可进入建筑：街边入口门面 + 8 种室内场景
js/postfx.js        后处理（Bloom / 色调映射 / SMAA 抗锯齿）
js/props.js         街景道具（路灯、公交站、长椅、花坛等）
js/detail.js        近景 3D 底商与 Interior Mapping 视差橱窗、立体招牌雨棚
js/facade.js        立面 3D 阳台/飘窗/防盗网/空调与屋顶构件实例化
js/assets3d.js      精模车辆/武器/道具资源装配（Draco 解码器内嵌）
js/citylife.js      香樟/银杏植被、实拍街面小件、夜宵外摆与湘江船只
js/groundao.js      建筑墙根接触 AO（单次实例化绘制）
js/lib/             GLTFLoader / DRACOLoader / RGBELoader 与后处理着色器
assets/             人物与道具 GLB / 数据（含 CC0 HDRI 与精模内嵌数据）
```

## 致谢与声明

- 地图数据 © OpenStreetMap contributors（ODbL）。
- 人物模型来自 Rocketbox（MIT）；动作库 Mesh2Motion（CC0）。
- 精模车辆（轿车/SUV/出租/皮卡/巴士/救护车）：Mint.gg / Poly Haven（CC0）。
- 法拉利模型：Three.js 官方示例 `ferrari.glb`（CC-BY / 原作者素材，保留 Ferrari_Yellow 等原厂材质名）。
- 武器模型：kylr 等开源武器资源（Apache-2.0），已完成离线几何与贴图精简。
- 香樟/树叶 alpha 与树皮、配电箱、隔离墩、塑料椅、木凳等 PBR 材质与模型：Poly Haven（CC0）。
- 环境反射 HDRI：`shanghai_riverside`（Poly Haven，CC0，https://polyhaven.com/a/shanghai_riverside）。
- 本项目为原创致敬作品，与 Rockstar Games 及《Grand Theft Auto》系列无关；建筑高度与地标造型为艺术化近似。
