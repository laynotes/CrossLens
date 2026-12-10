import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Languages,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  TestTube2,
} from 'lucide-react';
import {
  checkChromeLocalAvailability,
  translateTextsChromeLocal,
} from '../shared/chromeLocalTranslator';
import { LANGUAGES, OCR_SPACE_LANGUAGES, TARGET_LANGUAGES } from '../shared/languages';
import { DEFAULT_SETTINGS, getSettings, saveSettings } from '../shared/storage';
import type {
  ExtensionSettings,
  ImageDisplayMode,
  ImageEngine,
  RuntimeMessage,
  RuntimeResponse,
  TextDisplayMode,
  TextEngine,
} from '../shared/types';

function createSampleOcrImage(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(16, 16, 388, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('FLASH SALE 50% OFF', 32, 47);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Waterproof Earbuds IPX7', 24, 102);
  return canvas.toDataURL('image/png');
}

export function OptionsApp() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [savedNotice, setSavedNotice] = useState(false);
  const [showBaiduKey, setShowBaiduKey] = useState(false);

  const [chromeLocalStatus, setChromeLocalStatus] = useState<{
    supported: boolean;
    status: string;
    pair: string;
  } | null>(null);

  const [testingText, setTestingText] = useState(false);
  const [textTestMsg, setTextTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [testingImage, setTestingImage] = useState(false);
  const [imageTestMsg, setImageTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void getSettings().then(setSettings);
  }, []);

  useEffect(() => {
    if (settings.textEngine !== 'chrome-local') return;
    void checkChromeLocalAvailability(settings.sourceLang, settings.targetLang).then(
      setChromeLocalStatus
    );
  }, [settings.textEngine, settings.sourceLang, settings.targetLang]);

  async function handleSave() {
    await saveSettings(settings);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  }

  async function handleReset() {
    setSettings({ ...DEFAULT_SETTINGS });
    await saveSettings({ ...DEFAULT_SETTINGS });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  }

  async function handleTestTextEngine() {
    setTestingText(true);
    setTextTestMsg(null);
    try {
      if (settings.textEngine === 'chrome-local') {
        const sample = 'Waterproof Wireless Bluetooth Earbuds - Free Shipping';
        const targetLang = settings.targetLang === 'en' ? 'zh-CN' : settings.targetLang;
        const [translated] = await translateTextsChromeLocal([sample], 'en', targetLang, (pct) =>
          setTextTestMsg({ ok: true, text: `Chrome 正在下载本地离线语言包 (${pct}%)...` })
        );
        setTextTestMsg({
          ok: true,
          text: `Chrome 本地离线翻译就绪！示例：「${sample}」→「${translated}」`,
        });
        const status = await checkChromeLocalAvailability(settings.sourceLang, settings.targetLang);
        setChromeLocalStatus(status);
        return;
      }

      const resp = (await chrome.runtime.sendMessage({
        type: 'TEST_TEXT_ENGINE',
        settingsOverride: settings,
      } satisfies RuntimeMessage)) as RuntimeResponse<{ sample: string; translated: string }>;

      if (resp?.ok && resp.data) {
        setTextTestMsg({
          ok: true,
          text: `连接成功！示例：「${resp.data.sample}」→「${resp.data.translated}」`,
        });
      } else {
        setTextTestMsg({ ok: false, text: resp?.error || '测试失败' });
      }
    } catch (err) {
      setTextTestMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setTestingText(false);
    }
  }

  async function handleTestImageEngine() {
    setTestingImage(true);
    setImageTestMsg(null);
    try {
      const sampleImg = createSampleOcrImage();
      const resp = (await chrome.runtime.sendMessage({
        type: 'TEST_IMAGE_ENGINE',
        settingsOverride: settings,
        testImageDataUrl: sampleImg,
      } satisfies RuntimeMessage)) as RuntimeResponse<{ message: string }>;

      if (resp?.ok && resp.data) {
        setImageTestMsg({ ok: true, text: resp.data.message });
      } else {
        setImageTestMsg({ ok: false, text: resp?.error || '识图接口测试失败' });
      }
    } catch (err) {
      setImageTestMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setTestingImage(false);
    }
  }

  return (
    <div className="options-page">
      <header className="options-hero">
        <div>
          <h1>微光跨店助手 · 插件设置</h1>
          <p>纯前端零后端跨境电商翻译工具：所有配置与密钥仅保存在你的本地浏览器中。</p>
        </div>
        <div className="brand-icon" style={{ width: 42, height: 42 }}>
          <Sparkles size={22} />
        </div>
      </header>

      {/* Section 1: Text Translation */}
      <section className="section-card">
        <div className="section-title">
          <Languages size={18} color="#2563eb" />
          1. 网页文字翻译引擎
        </div>
        <p className="section-sub">
          国内免翻墙推荐 <strong>Chrome 本地离线翻译（零配置/不联网）</strong> 或 <strong>百度翻译开放平台（国内直连/月免 100 万字）</strong>；有外网环境也可使用 Google 免费翻译。
        </p>

        <div className="form-grid">
          <div>
            <label className="field-label">文字翻译引擎</label>
            <select
              className="select"
              value={settings.textEngine}
              onChange={(e) =>
                setSettings({ ...settings, textEngine: e.target.value as TextEngine })
              }
            >
              <option value="chrome-local">Chrome 本地离线翻译（免外网 / 零配置）</option>
              <option value="google-free">Google 免费翻译（需可访问外网）</option>
              <option value="baidu">百度翻译开放平台（国内直连 / 月免 100 万字）</option>
            </select>
          </div>
          <div>
            <label className="field-label">网页文字展示方式</label>
            <select
              className="select"
              value={settings.displayMode}
              onChange={(e) =>
                setSettings({ ...settings, displayMode: e.target.value as TextDisplayMode })
              }
            >
              <option value="bilingual">双语对照（保留原文 + 蓝底译文）</option>
              <option value="replace">直接替换原文（支持一键还原）</option>
            </select>
          </div>
        </div>

        {settings.textEngine === 'chrome-local' && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <div
              className={`status-banner ${
                chromeLocalStatus?.status === 'available'
                  ? 'success'
                  : chromeLocalStatus?.supported
                    ? 'info'
                    : 'warn'
              }`}
              style={{ marginBottom: 10 }}
            >
              {chromeLocalStatus?.status === 'available' && (
                <>✅ 当前浏览器已就绪！语言包（{chromeLocalStatus.pair}）已下载到本地，完全离线秒翻、不限次数。</>
              )}
              {chromeLocalStatus?.status === 'downloadable' && (
                <>📦 当前浏览器支持本地离线翻译（{chromeLocalStatus.pair}）。点击下方「测试文字翻译连接」会自动下载一次语言包，之后永久离线免费使用。</>
              )}
              {chromeLocalStatus?.status === 'downloading' && (
                <>⏳ Chrome 正在后台下载本地语言包（{chromeLocalStatus.pair}），请稍候...</>
              )}
              {chromeLocalStatus?.status === 'unavailable' && (
                <>⚠️ Chrome 本地离线模型暂不支持当前语言对（{chromeLocalStatus.pair}），建议改用百度翻译。</>
              )}
              {(!chromeLocalStatus || chromeLocalStatus.status === 'unsupported') && (
                <>
                  ⚠️ 当前浏览器尚未开启 Chrome 本地翻译 API。
                  <br />
                  开启方法：确保 Chrome 升级到 <strong>138 或以上版本</strong>；或在地址栏输入{' '}
                  <code>chrome://flags/#translation-api</code> 设为 <strong>Enabled</strong> 后重启浏览器。
                </>
              )}
            </div>
          </div>
        )}

        {settings.textEngine === 'baidu' && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <div className="form-grid">
              <div>
                <label className="field-label">
                  百度翻译 APP ID（
                  <a
                    className="link"
                    href="https://fanyi-api.baidu.com/manage/developer"
                    target="_blank"
                    rel="noreferrer"
                  >
                    前往百度翻译开放平台免费申请 →
                  </a>
                  ）
                </label>
                <input
                  className="input"
                  value={settings.baiduConfig.appId}
                  placeholder="例如 202612100021xxxxx"
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      baiduConfig: { ...settings.baiduConfig, appId: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">百度翻译密钥 (Secret Key)</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    type={showBaiduKey ? 'text' : 'password'}
                    value={settings.baiduConfig.secretKey}
                    placeholder="填写控制台中的密钥"
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        baiduConfig: { ...settings.baiduConfig, secretKey: e.target.value },
                      })
                    }
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '0 10px' }}
                    onClick={() => setShowBaiduKey((v) => !v)}
                  >
                    {showBaiduKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
            </div>
            <div className="status-banner info">
              说明：在百度翻译开放平台实名开通「通用文本翻译」后每月免费 100 万字符，纯国内直连、无需翻墙；同一套 APP ID 与密钥可直接复用给下方「百度图片翻译」。
            </div>
          </div>
        )}

        <div className="row-between" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={testingText}
            onClick={() => void handleTestTextEngine()}
          >
            <TestTube2 size={14} />
            {testingText ? '正在测试文字翻译...' : '测试文字翻译连接'}
          </button>
        </div>

        {textTestMsg && (
          <div
            className={`status-banner ${textTestMsg.ok ? 'success' : 'error'}`}
            style={{ marginTop: 10 }}
          >
            {textTestMsg.text}
          </div>
        )}
      </section>

      {/* Section 2: Image OCR & Translation */}
      <section className="section-card">
        <div className="section-title">
          <ImageIcon size={18} color="#0284c7" />
          2. 图片文字识别与翻译引擎
        </div>
        <p className="section-sub">
          支持 <strong>OCR.space 免费识字（自带精确坐标框）</strong> 与 <strong>百度图片翻译（国内直连，直接复用百度文字翻译的 APP ID 与密钥，自动去字重绘整张译图）</strong>。
        </p>

        <div className="form-grid">
          <div>
            <label className="field-label">默认识图引擎</label>
            <select
              className="select"
              value={settings.imageEngine}
              onChange={(e) =>
                setSettings({ ...settings, imageEngine: e.target.value as ImageEngine })
              }
            >
              <option value="ocr-space">OCR.space（免费 API + 精确原图坐标覆盖）</option>
              <option value="baidu-pic">百度图片翻译（国内直连 / 复用百度 Key / 支持重绘译图）</option>
            </select>
          </div>
          <div>
            <label className="field-label">图片译文展示方式</label>
            <select
              className="select"
              value={settings.imageDisplayMode}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  imageDisplayMode: e.target.value as ImageDisplayMode,
                })
              }
            >
              <option value="both">原图覆盖 + 右侧可复制对照清单（推荐）</option>
              <option value="overlay">仅在原图上覆盖译文/译图</option>
              <option value="panel">仅弹出右侧对照清单（适合复制卖点参数）</option>
            </select>
          </div>
        </div>

        {settings.imageEngine === 'ocr-space' ? (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <div className="form-grid">
              <div>
                <label className="field-label">
                  OCR.space API Key（
                  <a
                    className="link"
                    href="https://ocr.space/ocrapi/freekey"
                    target="_blank"
                    rel="noreferrer"
                  >
                    免费申请每月 25,000 次 Key
                  </a>
                  ）
                </label>
                <input
                  className="input"
                  value={settings.ocrSpaceApiKey}
                  placeholder="默认 helloworld（公共测试 Key）"
                  onChange={(e) => setSettings({ ...settings, ocrSpaceApiKey: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">图片中的原文字语种</label>
                <select
                  className="select"
                  value={settings.ocrSpaceLanguage}
                  onChange={(e) => setSettings({ ...settings, ocrSpaceLanguage: e.target.value })}
                >
                  {OCR_SPACE_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="status-banner info">
              小贴士：识别 Amazon / 阿里国际站英文图选「自动识别」或「英语」；识别 1688 / 淘宝中文详情图请务必选「简体中文」，准确率会大幅提升！图片超 1MB 时插件会自动压缩。
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            {settings.baiduConfig.appId.trim() && settings.baiduConfig.secretKey.trim() ? (
              <div className="status-banner success" style={{ marginBottom: 10 }}>
                ✅ 已自动复用上方百度翻译的 APP ID（<code>{settings.baiduConfig.appId.trim()}</code>）与密钥，无需重复配置！
              </div>
            ) : (
              <div className="form-grid">
                <div>
                  <label className="field-label">
                    百度翻译 APP ID（与文字翻译共用，
                    <a
                      className="link"
                      href="https://fanyi-api.baidu.com/manage/developer"
                      target="_blank"
                      rel="noreferrer"
                    >
                      前往控制台开通 →
                    </a>
                    ）
                  </label>
                  <input
                    className="input"
                    value={settings.baiduConfig.appId}
                    placeholder="填写百度翻译开放平台 APP ID"
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        baiduConfig: { ...settings.baiduConfig, appId: e.target.value },
                      })
                    }
                  />
                </div>
                <div>
                  <label className="field-label">百度翻译密钥 (Secret Key)</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input"
                      type={showBaiduKey ? 'text' : 'password'}
                      value={settings.baiduConfig.secretKey}
                      placeholder="填写百度翻译开放平台密钥"
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          baiduConfig: { ...settings.baiduConfig, secretKey: e.target.value },
                        })
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '0 10px' }}
                      onClick={() => setShowBaiduKey((v) => !v)}
                    >
                      {showBaiduKey ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div className="status-banner info">
              提示：百度图片翻译与百度通用文本翻译<strong>共用同一个 APP ID 和密钥</strong>，只需在百度翻译控制台把「图片翻译」服务一起开通即可。开启后可直接返回<strong>去字重绘后的整张商品译图</strong>（支持原图一键切换与下载），同时提供完整文案对照清单。
            </div>
          </div>
        )}

        <div className="row-between" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={testingImage}
            onClick={() => void handleTestImageEngine()}
          >
            <TestTube2 size={14} />
            {testingImage ? '正在发送测试图识别...' : '生成测试图并验证识图翻译'}
          </button>
        </div>

        {imageTestMsg && (
          <div
            className={`status-banner ${imageTestMsg.ok ? 'success' : 'error'}`}
            style={{ marginTop: 10 }}
          >
            {imageTestMsg.text}
          </div>
        )}
      </section>

      {/* Section 3: Preferences */}
      <section className="section-card">
        <div className="section-title">
          <Sliders size={18} color="#475569" />
          3. 默认语言与跨境浏览偏好
        </div>
        <p className="section-sub">针对阿里国际站、1688、Amazon、Shopee、Temu 等瀑布流与详情图页面优化。</p>

        <div className="form-grid">
          <div>
            <label className="field-label">默认源语言</label>
            <select
              className="select"
              value={settings.sourceLang}
              onChange={(e) => setSettings({ ...settings, sourceLang: e.target.value })}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">默认目标语言</label>
            <select
              className="select"
              value={settings.targetLang}
              onChange={(e) => setSettings({ ...settings, targetLang: e.target.value })}
            >
              {TARGET_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">忽略小于此像素的图标（px）</label>
            <input
              className="input"
              type="number"
              min={40}
              max={500}
              value={settings.minImageSize}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  minImageSize: Math.max(40, Number(e.target.value) || 120),
                })
              }
            />
          </div>
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">鼠标悬停图片显示「译图」按钮</div>
            <div className="switch-desc">关闭后仍可通过右键菜单或弹窗按钮进行识图</div>
          </div>
          <input
            type="checkbox"
            checked={settings.showImageHoverButton}
            onChange={(e) => setSettings({ ...settings, showImageHoverButton: e.target.checked })}
          />
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">网页划词快捷翻译</div>
            <div className="switch-desc">鼠标框选标题、参数或买家评论时显示悬浮「译」图标</div>
          </div>
          <input
            type="checkbox"
            checked={settings.showSelectionButton}
            onChange={(e) => setSettings({ ...settings, showSelectionButton: e.target.checked })}
          />
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">自动翻译动态加载的新内容</div>
            <div className="switch-desc">在已开启网页翻译时，自动翻译瀑布流翻页、切换 SKU 后的新文本</div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoTranslateDynamic}
            onChange={(e) => setSettings({ ...settings, autoTranslateDynamic: e.target.checked })}
          />
        </div>
      </section>

      {/* Sticky Save Bar */}
      <div className="save-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          {savedNotice ? (
            <>
              <CheckCircle2 size={16} color="#34d399" />
              <span>配置已保存并立即生效！</span>
            </>
          ) : (
            <span>修改完成后请点击右侧保存按钮</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-outline"
            style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            onClick={() => void handleReset()}
          >
            <RotateCcw size={14} />
            恢复默认
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleSave()}>
            <Save size={14} />
            保存配置
          </button>
        </div>
      </div>
    </div>
  );
}
