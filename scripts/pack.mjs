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
    .wrap { max-width: 820px; margin: 0 auto; }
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
    th { background: #f8fafc; color: #334155; width: 32%; }
    a { color: #2563eb; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <h1>微光跨店助手 v${ver} · 团队使用说明</h1>
      <p>零后端纯前端 Chrome/Edge 插件：支持 1688 / Amazon / Shopee / Temu 等网页文字翻译与商品图片文字识别翻译。</p>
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
      <div class="tip">升级新版本时：用新版压缩包里的 <code>extension</code> 覆盖旧文件夹，再到 <code>chrome://extensions/</code> 点「微光跨店助手」右下角的刷新按钮即可，个人配置与 API Key 会自动保留。</div>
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
        <li>译文会直接覆盖在原图文字位置，同时右侧弹出对照清单，支持<strong>一键复制全部译文 / 中英对照 / 换引擎重译</strong>。</li>
      </ul>
    </section>

    <section class="card">
      <h2>三、免费引擎与 API Key 配置（点插件右上角「设置」）</h2>
      <ul>
        <li><strong>文字翻译</strong>：默认 <strong>Google 免费翻译</strong>（无需 Key）；也可切换为 <strong>自定义大模型 API</strong>（内置硅基流动、Gemini、阿里云百炼、智谱、DeepSeek、OpenAI 预设）。</li>
        <li><strong>识图方案 A：OCR.space 免费引擎（默认）</strong>：内置公共测试 Key，建议免费申请个人 Key（每月 25,000 次免费）：<a href="https://ocr.space/ocrapi/freekey" target="_blank">https://ocr.space/ocrapi/freekey</a>。<br/>提示：识别英文图选「自动识别/英语」，识别 1688/淘宝中文详情图请把 OCR 语言改为 <strong>简体中文</strong>。</li>
        <li><strong>识图方案 B：视觉大模型 VLM（复杂电商海报推荐）</strong>：推荐在设置页选择 <strong>硅基流动 Qwen2.5-VL</strong>、<strong>智谱 glm-4v-flash（免费）</strong> 或 <strong>Google Gemini 2.5 Flash（免费层）</strong>，对艺术字、斜体海报识别极强。</li>
      </ul>
    </section>

    <section class="card">
      <h2>四、常见问题</h2>
      <table>
        <tr><th>提示 Google 限流 (429)</th><td>当前代理/VPN 共享出口 IP 请求过多。请切换代理节点、稍等 1 分钟，或在设置页切到自定义大模型 API。</td></tr>
        <tr><th>中文图 OCR 识别乱码</th><td>打开插件「设置」，将 OCR.space 语言切换为「简体中文」保存，或直接使用「视觉大模型 VLM」引擎。</td></tr>
        <tr><th>提示无法连接当前页面</th><td>浏览器内置页（<code>chrome://</code>）和 Chrome 商店不允许插件运行；普通电商页面刷新一下即可正常使用。</td></tr>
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

// Create zip archive using macOS/Linux system zip
execFileSync('zip', ['-r', '-q', zipPath, bundleDirName], { cwd: releaseRoot });

const sizeKB = (statSync(zipPath).size / 1024).toFixed(1);
console.log(`\nRelease package created: release/${zipFileName} (${sizeKB} KB)`);
console.log(`Unpacked staging folder: release/${bundleDirName}/`);
