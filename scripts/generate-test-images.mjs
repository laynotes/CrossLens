import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const outDir = resolve(process.cwd(), 'test-page/images');
const tmpDir = resolve(process.cwd(), 'test-page/.tmp-render');

mkdirSync(outDir, { recursive: true });
mkdirSync(tmpDir, { recursive: true });

const posters = [
  {
    name: 'hero-earbuds.png',
    width: 800,
    height: 800,
    html: `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 800px; height: 800px; overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
          background: radial-gradient(circle at 70% 35%, #1e40af 0%, #0f172a 72%);
          color: #ffffff;
          position: relative;
          padding: 46px;
        }
        .badge {
          display: inline-block;
          background: #ef4444;
          color: #fff;
          font-size: 22px;
          font-weight: 800;
          letter-spacing: 1px;
          padding: 10px 22px;
          border-radius: 999px;
          margin-bottom: 22px;
        }
        .title {
          font-size: 54px;
          font-weight: 900;
          line-height: 1.1;
          margin-bottom: 14px;
          letter-spacing: -0.5px;
        }
        .subtitle {
          font-size: 26px;
          font-weight: 600;
          color: #7dd3fc;
          margin-bottom: 34px;
        }
        .art {
          display: flex;
          justify-content: center;
          align-items: center;
          height: 330px;
        }
        .pills {
          position: absolute;
          left: 46px; right: 46px; bottom: 44px;
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 18px;
        }
        .pill {
          background: rgba(255, 255, 255, 0.12);
          border: 2px solid rgba(125, 211, 252, 0.45);
          border-radius: 18px;
          padding: 18px 14px;
          text-align: center;
        }
        .pill-big { font-size: 28px; font-weight: 900; color: #38bdf8; margin-bottom: 6px; }
        .pill-sm { font-size: 17px; font-weight: 700; color: #f8fafc; letter-spacing: 0.5px; }
      </style>
      <div class="badge">FLASH SALE · 40% OFF</div>
      <div class="title">AeroSound Pro X7</div>
      <div class="subtitle">ACTIVE NOISE CANCELLING WIRELESS EARBUDS</div>
      <div class="art">
        <svg width="520" height="300" viewBox="0 0 520 300" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="caseGrad" x1="120" y1="60" x2="360" y2="260" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#334155"/>
              <stop offset="100%" stop-color="#0f172a"/>
            </linearGradient>
            <linearGradient id="budGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#f8fafc"/>
              <stop offset="100%" stop-color="#cbd5e1"/>
            </linearGradient>
          </defs>
          <!-- Charging Case -->
          <rect x="135" y="75" width="250" height="190" rx="54" fill="url(#caseGrad)" stroke="#64748b" stroke-width="4"/>
          <path d="M135 148 H385" stroke="#475569" stroke-width="3"/>
          <circle cx="260" cy="176" r="6" fill="#38bdf8"/>
          <!-- Left Earbud -->
          <g transform="translate(88, 35)">
            <ellipse cx="56" cy="54" rx="42" ry="34" fill="url(#budGrad)"/>
            <rect x="40" y="72" width="24" height="110" rx="12" fill="url(#budGrad)"/>
            <ellipse cx="22" cy="54" rx="16" ry="22" fill="#0ea5e9"/>
            <rect x="47" y="96" width="10" height="44" rx="5" fill="#0284c7"/>
          </g>
          <!-- Right Earbud -->
          <g transform="translate(320, 35)">
            <ellipse cx="56" cy="54" rx="42" ry="34" fill="url(#budGrad)"/>
            <rect x="48" y="72" width="24" height="110" rx="12" fill="url(#budGrad)"/>
            <ellipse cx="90" cy="54" rx="16" ry="22" fill="#0ea5e9"/>
            <rect x="55" y="96" width="10" height="44" rx="5" fill="#0284c7"/>
          </g>
        </svg>
      </div>
      <div class="pills">
        <div class="pill">
          <div class="pill-big">48 HOURS</div>
          <div class="pill-sm">TOTAL PLAYTIME</div>
        </div>
        <div class="pill">
          <div class="pill-big">IPX7</div>
          <div class="pill-sm">WATERPROOF</div>
        </div>
        <div class="pill">
          <div class="pill-big">BT 5.4</div>
          <div class="pill-sm">INSTANT PAIRING</div>
        </div>
      </div>
    `,
  },
  {
    name: 'features-poster.png',
    width: 800,
    height: 820,
    html: `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 800px; height: 820px; overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
          background: linear-gradient(180deg, #f8fafc 0%, #e0f2fe 100%);
          color: #0f172a;
          padding: 44px;
        }
        .kicker {
          font-size: 18px; font-weight: 800; color: #0284c7;
          letter-spacing: 2px; margin-bottom: 10px;
        }
        .h1 {
          font-size: 44px; font-weight: 900; line-height: 1.15;
          margin-bottom: 34px; color: #0f172a;
        }
        .grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
        }
        .card {
          background: #ffffff;
          border: 2px solid #cbd5e1;
          border-radius: 22px;
          padding: 28px 26px;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.06);
        }
        .tag {
          display: inline-block;
          background: #dbeafe; color: #1d4ed8;
          font-size: 16px; font-weight: 800;
          padding: 6px 14px; border-radius: 8px;
          margin-bottom: 14px;
        }
        .card-title {
          font-size: 25px; font-weight: 800;
          margin-bottom: 12px; color: #0f172a;
          line-height: 1.25;
        }
        .card-desc {
          font-size: 19px; color: #475569; line-height: 1.5;
        }
        .footer-bar {
          margin-top: 28px;
          background: #0f172a;
          color: #fff;
          border-radius: 16px;
          padding: 20px 28px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 21px;
          font-weight: 700;
        }
        .highlight { color: #38bdf8; }
      </style>
      <div class="kicker">WHY CHOOSE AEROSOUND PRO X7</div>
      <div class="h1">ENGINEERED FOR IMMERSIVE AUDIO</div>
      <div class="grid">
        <div class="card">
          <div class="tag">HI-RES SOUND</div>
          <div class="card-title">11mm Titanium Dynamic Driver</div>
          <div class="card-desc">Delivers deep punchy bass and crystal clear vocals for music and podcasts.</div>
        </div>
        <div class="card">
          <div class="tag">FAST CHARGE</div>
          <div class="card-title">10 Min Charge = 3 Hours Music</div>
          <div class="card-desc">USB-C rapid charging keeps your earbuds ready for workouts and flights.</div>
        </div>
        <div class="card">
          <div class="tag">CLEAR CALLS</div>
          <div class="card-title">4-Mic AI Wind Noise Reduction</div>
          <div class="card-desc">Blocks up to 92% of background traffic and office noise during phone calls.</div>
        </div>
        <div class="card">
          <div class="tag">GAMING MODE</div>
          <div class="card-title">Ultra-Low 45ms Audio Latency</div>
          <div class="card-desc">Synchronized sound and video for smooth mobile gaming and streaming.</div>
        </div>
      </div>
      <div class="footer-bar">
        <span>COMPATIBLE WITH iOS, ANDROID & WINDOWS</span>
        <span class="highlight">TOUCH CONTROL</span>
      </div>
    `,
  },
  {
    name: 'specs-box.png',
    width: 800,
    height: 680,
    html: `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 800px; height: 680px; overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
          background: #ffffff;
          color: #0f172a;
          padding: 40px;
          border: 12px solid #f1f5f9;
        }
        .header {
          font-size: 34px; font-weight: 900; color: #1e3a8a;
          margin-bottom: 24px;
          padding-bottom: 14px;
          border-bottom: 3px solid #2563eb;
        }
        table {
          width: 100%; border-collapse: collapse; margin-bottom: 30px;
        }
        td {
          padding: 14px 16px;
          font-size: 20px;
          border-bottom: 1px solid #e2e8f0;
        }
        td:first-child {
          font-weight: 800; color: #334155; width: 42%;
          background: #f8fafc;
        }
        td:last-child {
          font-weight: 600; color: #0f172a;
        }
        .box-title {
          font-size: 24px; font-weight: 900; color: #0f172a;
          margin-bottom: 14px;
        }
        .box-list {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px 24px;
          font-size: 19px;
          font-weight: 600;
          color: #1e293b;
        }
        .box-item {
          background: #eff6ff;
          border-left: 5px solid #2563eb;
          padding: 10px 14px;
          border-radius: 6px;
        }
      </style>
      <div class="header">PRODUCT SPECIFICATIONS & DIMENSIONS</div>
      <table>
        <tr><td>Bluetooth Version</td><td>Bluetooth 5.4 (15m Stable Range)</td></tr>
        <tr><td>Waterproof Rating</td><td>IPX7 Sweatproof & Rain Resistant</td></tr>
        <tr><td>Battery Capacity</td><td>8 Hours Single / 48 Hours With Case</td></tr>
        <tr><td>Earbud Weight</td><td>4.5g Ultra-Light Ergonomic Fit</td></tr>
        <tr><td>Charging Interface</td><td>USB Type-C & Wireless Charging</td></tr>
      </table>
      <div class="box-title">WHAT IS INCLUDED IN THE PACKAGE</div>
      <div class="box-list">
        <div class="box-item">1x AeroSound Pro X7 Earbuds</div>
        <div class="box-item">1x Magnetic Charging Case</div>
        <div class="box-item">3 Pairs Silicone Ear Tips (S / M / L)</div>
        <div class="box-item">1x USB-C Cable & Quick Start Guide</div>
      </div>
    `,
  },
  {
    name: 'promo-shipping.png',
    width: 800,
    height: 360,
    html: `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 800px; height: 360px; overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
          background: linear-gradient(135deg, #065f46 0%, #047857 50%, #0f766e 100%);
          color: #ffffff;
          padding: 40px 48px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .top { font-size: 20px; font-weight: 800; color: #a7f3d0; letter-spacing: 1.5px; }
        .main { font-size: 40px; font-weight: 900; line-height: 1.2; }
        .sub { font-size: 22px; font-weight: 600; color: #ecfdf5; }
        .code-row {
          display: flex; gap: 18px; align-items: center;
        }
        .code {
          background: #ffffff; color: #065f46;
          font-size: 22px; font-weight: 900;
          padding: 10px 22px; border-radius: 10px;
        }
        .guarantee { font-size: 19px; font-weight: 700; color: #d1fae5; }
      </style>
      <div class="top">OFFICIAL STORE GUARANTEE</div>
      <div class="main">FREE WORLDWIDE SHIPPING OVER $49</div>
      <div class="sub">30-Day Money Back Guarantee · 2-Year Free Replacement Warranty</div>
      <div class="code-row">
        <div class="code">COUPON CODE: CROSS20</div>
        <div class="guarantee">SAVE EXTRA 20% AT CHECKOUT</div>
      </div>
    `,
  },
  {
    name: 'cn-1688-poster.png',
    width: 800,
    height: 520,
    html: `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 800px; height: 520px; overflow: hidden;
          font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
          background: linear-gradient(135deg, #7c2d12 0%, #c2410c 55%, #ea580c 100%);
          color: #ffffff;
          padding: 44px;
        }
        .tag {
          display: inline-block;
          background: #fef08a; color: #7c2d12;
          font-size: 22px; font-weight: 900;
          padding: 8px 20px; border-radius: 999px;
          margin-bottom: 20px;
        }
        .h1 { font-size: 48px; font-weight: 900; margin-bottom: 16px; }
        .sub { font-size: 26px; color: #ffedd5; margin-bottom: 34px; font-weight: 600; }
        .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
        .c {
          background: rgba(255,255,255,0.16);
          border: 2px solid rgba(255,255,255,0.35);
          border-radius: 14px;
          padding: 20px;
          font-size: 24px;
          font-weight: 800;
        }
      </style>
      <div class="tag">1688 源头工厂 · 跨境专供</div>
      <div class="h1">亚马逊热销爆款蓝牙耳机</div>
      <div class="sub">现货秒发 · 支持 OEM 贴牌定制与中性英文包装</div>
      <div class="cards">
        <div class="c">48小时超长续航</div>
        <div class="c">IPX7级深度防水</div>
        <div class="c">一件代发 · 48小时发货</div>
        <div class="c">CE / FCC / ROHS 认证齐全</div>
      </div>
    `,
  },
];

for (const poster of posters) {
  const htmlPath = resolve(tmpDir, `${poster.name}.html`);
  const outPath = resolve(outDir, poster.name);
  writeFileSync(
    htmlPath,
    `<!doctype html><html><head><meta charset="utf-8"></head><body>${poster.html}</body></html>`
  );

  execFileSync(
    CHROME_BIN,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--window-size=${poster.width},${poster.height}`,
      `--screenshot=${outPath}`,
      `file://${htmlPath}`,
    ],
    { stdio: 'pipe' }
  );
  console.log(`Rendered test-page/images/${poster.name}`);
}

rmSync(tmpDir, { recursive: true, force: true });
