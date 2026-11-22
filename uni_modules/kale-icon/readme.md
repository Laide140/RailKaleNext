# kale-icon — 应用桌面图标切换（Android UTS 插件）

切换 Android 桌面图标，走 `activity-alias` + `PackageManager.setComponentEnabledSetting`。

**必须重打自定义调试基座才生效**（UTS 是编译型原生代码）。
仅改 Vue 页面不需要重打。

## 目录

```
uni_modules/kale-icon/
├── package.json
└── utssdk/app-android/
    ├── index.uts              # 对外 API
    ├── config.json            # minSdkVersion 21
    ├── AndroidManifest.xml    # 三个 activity-alias
    └── res/
        ├── mipmap-mdpi/       # 三套图标 × 五种密度，缺一不可
        ├── mipmap-hdpi/       #   rg_default.png  NEXT（默认）
        ├── mipmap-xhdpi/      #   rk_kale.png     铁路万花筒
        ├── mipmap-xxhdpi/     #   rk_in_rg.png    铁路万花行（需装 RailGo）
        └── mipmap-xxxhdpi/
```

> 图标必须带 alpha 通道（透明底），不要留白色背景，否则深色壁纸下会露出白方块。
> 新增图标时**五种密度都要补齐**：只放 xxhdpi 的话，中低密度设备取不到资源。

## API

```js
import { switchIcon, getCurrentIcon, getSwitchList, hideMainLauncher } from '@/uni_modules/kale-icon'

switchIcon('IconRkKale').then(() => {}).catch(err => {})   // 失败会 reject
getCurrentIcon().then(name => {})   // 'IconDefault' | 'IconRkKale' | 'IconRkInRg'
getSwitchList().then(list => {})
hideMainLauncher().then(ok => {})   // 关闭主 Activity 的桌面入口
```

## 清单要点

1. **alias 用完整绝对名** `com.railkale.icon.*`
   `android:name` 含点即视为绝对名，不按插件 `package` 展开，
   因此插件包名变化不影响运行时查找。`index.uts` 里 `ALIAS_PREFIX` 必须一致。

2. **主 Activity 入口在运行时关闭，不在清单里删**
   主 Activity（`io.dcloud.PandoraEntry`）的 MAIN/LAUNCHER 由 DCloud 基座声明，
   插件清单里的 `tools:node="remove"` **在云打包合并不生效**，所以改为运行时处理：
   首次切换图标（以及每次启动）时用 `setComponentEnabledSetting` 把主 Activity 设为
   `DISABLED`，桌面只保留当前 alias。主 Activity 本身仍可通过 alias 启动，不影响运行。

3. **图标放插件自己的 `res/`**
   随插件打包进 APK，不依赖主工程资源名。

## 实现注意（踩过的坑）

- `getComponentEnabledSetting()` 有 **4 个返回值**：`0 DEFAULT`、`1 ENABLED`、`2 DISABLED`、
  `3 DISABLED_USER`。清单里 `android:enabled="false"` 的 alias 回读是 **`0`，不是 `2`**，
  用 `== 2` 判断“是否已禁用”会判错（见 `isEnabledState()`）。
- 原生方法要求 `Int` 参数时必须 `.toInt()`，否则 UTS 编译/运行时报类型不匹配。
- `hideMainLauncher()` 在写入后会回读校验，ROM 拒绝时返回 `false`，不会假装成功。

## 已知行为

- 切换后系统会重建桌面快捷方式，**App 可能被系统重启**（Android 默认行为，无法完全避免）
- 部分启动器（小米 / OPPO / vivo）会提示「是否移除快捷方式」，选「保留」
- **全新安装、还没打开过 App 时**，桌面只有基座入口；首次启动后才会变成 alias 图标
- 若运行时禁用失效，会退回「桌面出现两个图标」

## 参考实现

RailGo 的 `uni_modules/ima-icons` 是同类插件（支持切换图标 + 应用名 + 多套图标），
本插件参考了它的 UTS 写法与清单结构。
