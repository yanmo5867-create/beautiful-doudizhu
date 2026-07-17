# 📱 Termux 上传到 GitHub 完整指南

## 用户名: yanmo5867-create
## 仓库名: beautiful-doudizhu

---

## ✅ 项目文件说明

```
最美的遇见斗地主/
├── index.html          # 主页面（游戏入口）
├── css/
│   └── style.css       # 横屏样式 + 全部动画特效
├── js/
│   ├── engine.js       # 核心引擎（牌组/洗牌/牌型识别/大小比较）
│   ├── game.js         # 游戏状态机（发牌/叫分/出牌/结算）
│   ├── ai.js           # AI 策略（叫地主评估/出牌/跟牌/炸弹决策）
│   ├── audio.js        # 音效（Web Audio合成 + 中文语音播报）
│   ├── counter.js      # 记牌器（剩余牌统计 + 炸弹预警）
│   └── app.js          # 主应用（UI/交互/计时器/振动/渲染）
├── assets/
│   └── avatar.png      # 玩家头像（你的小奶猫照片）
├── README.md           # 项目说明
└── GITHUB_GUIDE.md     # 本文件
```

---

## 🚀 快速上传步骤（Termux）

### 第一步：安装 Termux 并更新

在手机上打开 Termux，依次执行：

```bash
pkg update && pkg upgrade -y
pkg install git -y
pkg install curl -y
```

### 第二步：配置 Git

```bash
git config --global user.name "yanmo5867-create"
git config --global user.email "你的邮箱地址"
```

### 第三步：生成 SSH 密钥（推荐）

```bash
# 生成密钥（一路回车，不设密码）
ssh-keygen -t ed25519 -C "yanmo5867-create"

# 查看公钥
cat ~/.ssh/id_ed25519.pub
```

复制输出的**全部内容**（以 `ssh-ed25519` 开头），然后：
1. 打开 https://github.com/settings/keys
2. 点击 **New SSH key**
3. Title 填 `Termux`
4. 粘贴进去，点击 **Add SSH key**

### 第四步：在 GitHub 上创建仓库

1. 打开 https://github.com/new
2. Repository name 填 `beautiful-doudizhu`
3. Description 填 `最美的遇见斗地主 - 横屏单机斗地主游戏`
4. 选择 **Public**
5. **不要**勾选任何选项（不勾 README / .gitignore / license）
6. 点击 **Create repository**

### 第五步：上传代码

回到 Termux，执行：

```bash
# 进入项目目录（文件在 Download 文件夹）
cd /storage/shared/Download/最美的遇见斗地主

# 初始化 Git
git init
git branch -M main
git add .
git commit -m "🎉 最美的遇见斗地主 v1.0 首发"

# 添加远程仓库（使用 SSH）
git remote add origin git@github.com:yanmo5867-create/beautiful-doudizhu.git

# 推送到 GitHub
git push -u origin main
```

✅ 看到 `main -> main` 就成功了！

### 第六步：开启 GitHub Pages（免费在线玩）

1. 打开 https://github.com/yanmo5867-create/beautiful-doudizhu/settings/pages
2. **Source** 选择 `main` 分支
3. **Folder** 选择 `/ (root)`
4. 点击 **Save**
5. 等待 1-2 分钟
6. 访问 `https://yanmo5867-create.github.io/beautiful-doudizhu/` 即可在线玩！

---

## 🤖 打包 APK（进阶，在 Termux 中）

如果想要生成安卓 APK 安装包：

```bash
# 安装 Node.js 和 Cordova
pkg install nodejs -y
npm install -g cordova

# 创建 Cordova 项目
cd ~
cordova create Doudizhu com.yanmo.doudizhu "最美的遇见斗地主"

# 将游戏文件复制到 www 目录
cp -r /storage/shared/Download/最美的遇见斗地主/* ~/Doudizhu/www/

# 添加 Android 平台
cd ~/Doudizhu
cordova platform add android

# 构建 APK
cordova build android
```

构建完成后，APK 文件路径：
```
~/Doudizhu/platforms/android/app/build/outputs/apk/debug/app-debug.apk
```

复制到手机安装：
```bash
cp ~/Doudizhu/platforms/android/app/build/outputs/apk/debug/app-debug.apk /storage/shared/Download/
```

> ⚠️ 注意：Termux 中构建 APK 需要较多存储空间和内存，建议手机剩余空间 > 5GB

---

## 🔄 后续更新代码

```bash
cd /storage/shared/Download/最美的遇见斗地主
git add .
git commit -m "更新说明"
git push
```

---

## ❓ 常见问题

**Q: 推送时提示认证失败？**
A: 确认 SSH key 已添加到 GitHub。或用 HTTPS 方式：
```bash
git remote set-url origin https://github.com/yanmo5867-create/beautiful-doudizhu.git
git push -u origin main
# 会弹出浏览器登录 GitHub
```

**Q: 提示 `permission denied`？**
A: Termux 需要存储权限：
```bash
termux-setup-storage
```

**Q: 如何更换头像？**
A: 把新头像重命名为 `avatar.png`，放到 `assets/` 文件夹替换原来的即可。建议 200×200 像素，PNG 格式。

**Q: GitHub Pages 打不开？**
A: 检查仓库设置中 Pages 的 Source 是否选了 `main` 分支。如果还是不行，等 5 分钟再试（GitHub 部署需要时间）。

---

🀄 **祝你部署顺利，把把王炸！**
