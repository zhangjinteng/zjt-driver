# 红线漂移 · Redline Drift

[开始游戏](https://driver.irun.top/)

一款支持键盘、标准手柄和多点触控的 3D 赛车游戏。从 6 款车型、5 种车漆和 6 条赛道中自由搭配后，可以与三名本地 AI 车手比赛，也可以进入自由练习。

| 操作 | 键盘 | 手柄 | 触屏 |
| --- | --- | --- | --- |
| 加速 / 刹车 | ↑ / ↓ | ↑ / ↓ | ↑ / ↓ |
| 左转 / 右转 | ← / → | ← / → | ← / → |
| 漂移 | Q | A | 漂移 |
| 喷气 | W | B | 喷气 |
| 暂停 | Esc | Start | 暂停按钮 |

入弯时转向并按住漂移蓄能，出弯时松开漂移，再按喷气加速。触屏方向盘支持斜向滑动。

## 个人详情

点击首页的头盔头像，可查看完赛次数、冠军次数和胜率。输入 1 到 12 个字符的用户名，选择 6 款头盔之一，或从设备选择不超过 15 MB 的图片。拖动照片调整位置，使用滑块缩放。点「保存修改」后，首页、匹配和比赛结算会显示新头像与用户名。

图片在浏览器内裁剪为 256 × 256 的 JPEG 头像，原图不会上传。个人资料只保存在当前浏览器，清除站点数据会重置。修改资料会保留体力、历史对局和各赛道纪录。

## 体力与历史对局

- 初始体力和上限均为 30 点。正式比赛进入发车倒计时扣 5 点，重开按新的一局扣费。取消匹配、暂停后继续和自由练习不扣体力。
- 每 5 分钟恢复 1 点，关闭页面期间也按设备时间累计，满额后停止。点首页体力条可查看恢复时间，体力不足 5 点时仍可自由练习。
- 首页「历史对局」按完赛时间倒序显示正式比赛的车型、赛道、名次、用时和漂移积分，并统计完赛和夺冠次数。中途退出和自由练习不计入历史。
- 体力和对局记录只保存在当前浏览器的本地存储中，无需后端，不跨设备同步。清除站点数据会重置，浏览器禁止存储时只在本次页面中有效。

## 车型和赛道

| 车型 | 车号 | 特点 |
| --- | --- | --- |
| 烈焰 | RD-07 | 均衡型，适合熟悉赛道 |
| 雷霆 | V8-12 | 极速型，适合长直道 |
| 飞隼 | RX-21 | 操控型，适合连续弯道 |
| 流星 | SP-34 | 敞篷跑车，起步加速快 |
| 磐石 | XT-45 | 越野皮卡，抓地力强 |
| 幻影 | GT-68 | 宽体赛车，入漂和喷气蓄能快 |

晴海大桥、枫岭十八弯、霓虹湾区、赤岩峡谷、极光雪峰和风车花田均可用于比赛或自由练习。每条赛道独立保存个人最佳成绩。结算时选择“下一赛道”可继续比赛，第 6 条跑完后回到第 1 条。

## 运行

游戏资源已内嵌在 `index.html`，可用支持 WebGL 2 的浏览器打开。部署时将此文件放到静态站点根目录，使用 HTTPS 访问以支持浏览器手柄接口。

## 自动发布

推送或合并到 `main` 后，服务器每 2 分钟检查一次公开仓库，按最新提交下载并发布到 [driver.irun.top](https://driver.irun.top/)。连续推送时只发布检查时的最新版本。其他分支不发布。

- [GitHub Actions](https://github.com/zhangjinteng/zjt-driver/actions/workflows/verify-production.yml) 会核对[线上版本](https://driver.irun.top/driver-version.json)和 HTTPS 首页内容。发布由服务器独立完成，无需在 GitHub 保存服务器密钥。
- 发布范围为 `index.html` 和 `assets/`、`js/`、`css/`、`images/`、`audio/`、`fonts/` 下的允许类型，见 [sync.py](deploy/sync.py)。先校验下载，再更新资源并原子替换首页。不会删除旧资源或覆盖宝塔配置，新增资源建议使用带版本号的文件名。
- 回滚时将出错的变更用 `git revert` 撤销并推送到 `main`。若仓库改为私有，需先调整服务器的读取授权。

### 服务器维护

发布服务以 `www` 运行。用 `systemctl list-timers driver-irun-top.timer` 检查调度，用 `journalctl -u driver-irun-top.service -n 30 --no-pager` 查看日志。临时暂停和恢复分别使用 `systemctl stop driver-irun-top.timer` 和 `systemctl start driver-irun-top.timer`。

提交到 `deploy/` 的脚本不会自动安装。重装或升级时，在服务器上核对并使用已审阅版本的文件，从仓库根目录运行以下命令。

```sh
install -d -m 755 /opt/driver-irun-top
install -m 644 deploy/sync.py /opt/driver-irun-top/sync.py
install -m 644 deploy/driver-irun-top.service deploy/driver-irun-top.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now driver-irun-top.timer
```
