import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const version = pkg.version || '1.0.0';
const distDir = resolve(root, 'dist');
const releaseRoot = resolve(root, 'release');
const bundleDirName = `weiguang-assistant-v${version}`;
const zipFileName = `微光跨店助手-v${version}.zip`;
const stagingDir = resolve(releaseRoot, bundleDirName);
const zipPath = resolve(releaseRoot, zipFileName);

if (!existsSync(distDir)) {
  console.error('dist/ not found. Please run `npm run build` first.');
  process.exit(1);
}

function buildHtmlManual(ver) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>微光跨店助手 v${ver} 团队使用说明</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
      background: #f8fafc;
      color: #0f172a;
      line-height: 1.7;
      padding: 28px 18px 60px;
    }
    .wrap { max-width: 840px; margin: 0 auto; }
    .hero {
      background: linear-gradient(135deg, #1e3a8a, #0284c7);
      color: #fff;
      padding: 28px 30px;
      border-radius: 16px;
      margin-bottom: 22px;
      box-shadow: 0 10px 26px rgba(30, 58, 138, 0.22);
    }
    .hero h1 { font-size: 24px; margin-bottom: 6px; }
    .hero p { font-size: 14px; opacity: 0.92; }
    .card {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 22px 24px;
      margin-bottom: 16px;
    }
    h2 {
      font-size: 17px;
      color: #1e3a8a;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f1f5f9;
    }
    h3 { font-size: 14.5px; color: #0f172a; margin: 14px 0 6px; }
    ol, ul { padding-left: 20px; font-size: 14px; color: #334155; }
    li { margin-bottom: 6px; }
    code {
      background: #eff6ff;
      color: #1d4ed8;
      padding: 2px 6px;
      border-radius: 5px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12.5px;
    }
    .step-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #2563eb;
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: 10px;
    }
    .step-title {
      font-size: 14px;
      font-weight: 700;
      color: #1e3a8a;
      margin-bottom: 4px;
    }
    .tip {
      margin-top: 10px;
      padding: 10px 14px;
      border-radius: 10px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      font-size: 13px;
    }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13.5px; }
    th, td {
      text-align: left;
      padding: 10px 12px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    th { background: #f8fafc; color: #334155; width: 34%; }
    a { color: #2563eb; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <h1>微光跨店助手 v${ver} · 团队使用说明</h1>
      <p>零后端纯前端 Chrome/Edge 插件：支持阿里国际站 / 1688 / Amazon / Shopee / Temu 等网页文字翻译与商品图片文字识别翻译。</p>
    </header>

    <section class="card">
      <h2>一、30 秒快速安装</h2>
      <ol>
        <li>将本压缩包<strong>完整解压到一个固定文件夹</strong>（例如文档目录；安装后请勿删除该文件夹）。</li>
        <li>在 Chrome 地址栏输入 <code>chrome://extensions/</code> 并回车（Edge 浏览器输入 <code>edge://extensions/</code>）。</li>
        <li>开启页面右上角的 <strong>「开发者模式」</strong>。</li>
        <li>点击左上角 <strong>「加载已解压的扩展程序」</strong>，选择解压目录下的 <code>extension</code> 文件夹即可！</li>
        <li>建议点浏览器右上角拼图图标，将 <strong>微光跨店助手</strong> 固定在工具栏上。</li>
      </ol>
      <div class="tip">升级新版本时：用新版压缩包里的 <code>extension</code> 覆盖旧文件夹，再到 <code>chrome://extensions/</code> 点「微光跨店助手」右下角的刷新按钮即可，个人配置与密钥会自动保留。</div>
    </section>

    <section class="card">
      <h2>二、日常怎么用</h2>
      <h3>1. 整页文字翻译 &amp; 划词翻译</h3>
      <ul>
        <li>点右上角插件图标 → 选择目标语言 → 点 <strong>「翻译当前网页文字」</strong>（支持双语对照 / 直接替换原文，可一键还原）。</li>
        <li>选中网页任意英文标题、规格或评论，点弹出的蓝色 <strong>「译」</strong> 按钮即可划词翻译并复制。</li>
      </ul>
      <h3>2. 商品图片文字识别与翻译（3 种方式）</h3>
      <ul>
        <li><strong>悬停译图</strong>：鼠标移到商品图右上角，点击出现的 <strong>「译图」</strong> 按钮。</li>
        <li><strong>右键译图</strong>：右键任意图片 → <strong>「微光跨店助手: 识别并翻译此图片」</strong>。</li>
        <li><strong>批量识图</strong>：点插件图标 → <strong>「识别并翻译当前屏幕商品图」</strong>。</li>
        <li>右侧对照清单支持<strong>一键复制全部译文 / 中英对照 / 换引擎重译</strong>；使用百度图片翻译时还会直接返回<strong>去字重绘后的整张翻译图</strong>并支持一键下载。</li>
      </ul>
    </section>

    <section class="card">
      <h2>三、引擎说明</h2>
      <ul>
        <li><strong>文字翻译引擎（3 种）</strong>：
          <br/>① <strong>Chrome 本地离线翻译（免外网/零配置）</strong>：Chrome 138+ 内置本地离线模型，不联网不限流；首次在设置页点测试自动下载语言包（如提示未开启，访问 <code>chrome://flags/#translation-api</code> 设为 Enabled 重启即可）。
          <br/>② <strong>Google 免费翻译</strong>：适合有外网环境的电脑，无需密钥。
          <br/>③ <strong>百度翻译开放平台（国内直连/月免 100 万字）</strong>：纯国内秒翻，配置步骤见下方第四节。
        </li>
        <li style="margin-top:8px;"><strong>识图翻译引擎（2 种）</strong>：
          <br/>① <strong>OCR.space 免费</strong>：内置公共测试 Key，建议免费申请个人 Key（每月 25,000 次）：<a href="https://ocr.space/ocrapi/freekey" target="_blank">https://ocr.space/ocrapi/freekey</a>（识别中文详情图请在设置页将 OCR 语言切为「简体中文」）。
          <br/>② <strong>百度图片翻译（国内直连/复用百度 Key）</strong>：与百度文字翻译共用一套密钥，直接返回重绘译图，配置步骤见下方第四节。
        </li>
      </ul>
    </section>

    <section class="card">
      <h2>四、百度翻译与百度图片翻译密钥配置步骤（国内免翻墙推荐）</h2>
      <p style="font-size:13.5px;color:#475569;margin-bottom:12px;">
        只需申请 <strong>1 套百度密钥</strong>，即可同时开启「百度文字翻译」和「百度图片翻译」，无需重复注册：
      </p>

      <div class="step-box">
        <div class="step-title">第 1 步：登录并实名认证</div>
        <ol>
          <li>打开百度翻译开放平台：<a href="https://fanyi-api.baidu.com/" target="_blank">https://fanyi-api.baidu.com/</a>，使用百度账号登录。</li>
          <li>按提示完成 <strong>个人实名认证</strong>（或企业认证），认证后通用文本翻译享有 <strong>每月 100 万字符免费额度</strong>。</li>
        </ol>
      </div>

      <div class="step-box">
        <div class="step-title">第 2 步：开通服务（文字 + 图片）</div>
        <ol>
          <li>进入控制台：<a href="https://fanyi-api.baidu.com/manage/developer" target="_blank">https://fanyi-api.baidu.com/manage/developer</a>。</li>
          <li>开通 <strong>「通用文本翻译」</strong>（网页整页与划词翻译使用）。</li>
          <li>如需百度图片翻译，在同一个账号下再开通 <strong>「图片翻译」</strong> 服务（共用同一套 APP ID 与密钥）。</li>
        </ol>
      </div>

      <div class="step-box">
        <div class="step-title">第 3 步：复制 APP ID 与密钥</div>
        <ol>
          <li>在「开发者信息」页面最下方找到并复制 <code>APP ID</code>（纯数字）与 <code>密钥 (Secret Key)</code>。</li>
          <li><strong>注意</strong>：控制台里的「IP 白名单」请保持留空（不要开启限制），避免换网络时报 <code>58000</code> 错误。</li>
        </ol>
      </div>

      <div class="step-box">
        <div class="step-title">第 4 步：填入插件并验证保存</div>
        <ol>
          <li>点浏览器右上角 <strong>微光跨店助手</strong> → 点右上角 <strong>「设置」</strong>。</li>
          <li>文字翻译引擎选 <strong>「百度翻译开放平台」</strong> → 粘贴 <code>APP ID</code> 和 <code>密钥</code> → 点 <strong>「测试文字翻译连接」</strong> 确认绿色通过。</li>
          <li>（如需百度图片翻译）下方识图引擎选 <strong>「百度图片翻译」</strong>（会自动复用上方已填的百度密钥，无需重填）→ 点 <strong>「生成测试图并验证识图翻译」</strong>。</li>
          <li>点击页面最底部蓝色 <strong>「保存配置」</strong> 按钮即刻生效！</li>
        </ol>
      </div>
    </section>

    <section class="card">
      <h2>五、常见问题</h2>
      <table>
        <tr><th>Chrome 本地离线翻译提示未开启</th><td>请升级 Chrome 至 138+，或在地址栏输入 <code>chrome://flags/#translation-api</code> 设为 <strong>Enabled</strong> 后重启浏览器。</td></tr>
        <tr><th>百度报 54001 / 52003</th><td>请检查设置页中的 <code>APP ID</code> 和 <code>密钥</code> 是否完整、前后不要有多余空格。</td></tr>
        <tr><th>百度图片翻译报 58002</th><td>表示仅开通了文字翻译，请前往百度翻译控制台同一账号下开通 <strong>「图片翻译」</strong> 服务。</td></tr>
        <tr><th>百度报 58000 客户端 IP 非法</th><td>请在百度翻译控制台清空/关闭 IP 白名单限制。</td></tr>
        <tr><th>中文图 OCR.space 识别乱码</th><td>请在插件「设置」中把 OCR.space 语言切换为「简体中文」保存，或改用「百度图片翻译」。</td></tr>
      </table>
    </section>
  </div>
</body>
</html>
`;
}

mkdirSync(releaseRoot, { recursive: true });
if (existsSync(stagingDir)) rmSync(stagingDir, { recursive: true, force: true });
if (existsSync(zipPath)) rmSync(zipPath, { force: true });

mkdirSync(stagingDir, { recursive: true });
cpSync(distDir, resolve(stagingDir, 'extension'), { recursive: true });
cpSync(resolve(root, 'docs/使用说明.md'), resolve(stagingDir, 'README.md'));
writeFileSync(resolve(stagingDir, 'USER_GUIDE.html'), buildHtmlManual(version), 'utf8');

execFileSync('zip', ['-r', '-q', zipPath, bundleDirName], { cwd: releaseRoot });

const sizeKB = (statSync(zipPath).size / 1024).toFixed(1);
console.log(`\nRelease package created: release/${zipFileName} (${sizeKB} KB)`);
console.log(`Unpacked staging folder: release/${bundleDirName}/`);
