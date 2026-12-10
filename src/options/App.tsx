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
import { LANGUAGES, OCR_SPACE_LANGUAGES, TARGET_LANGUAGES } from '../shared/languages';
import {
  DEFAULT_SETTINGS,
  getSettings,
  PROVIDER_PRESETS,
  saveSettings,
  type ProviderPreset,
} from '../shared/storage';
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
  const [showLlmKey, setShowLlmKey] = useState(false);
  const [showVlmKey, setShowVlmKey] = useState(false);

  const [testingText, setTestingText] = useState(false);
  const [textTestMsg, setTextTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [testingImage, setTestingImage] = useState(false);
  const [imageTestMsg, setImageTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void getSettings().then(setSettings);
  }, []);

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

  function applyLlmPreset(preset: ProviderPreset) {
    setSettings((prev) => ({
      ...prev,
      textEngine: 'llm',
      llmConfig: {
        ...prev.llmConfig,
        baseUrl: preset.baseUrl,
        model: preset.textModel,
      },
    }));
  }

  function applyVlmPreset(preset: ProviderPreset) {
    setSettings((prev) => ({
      ...prev,
      imageEngine: 'vlm',
      vlmConfig: {
        ...prev.vlmConfig,
        baseUrl: preset.baseUrl,
        model: preset.visionModel,
      },
    }));
  }

  async function handleTestTextEngine() {
    setTestingText(true);
    setTextTestMsg(null);
    try {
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
          <p>纯前端零后端跨境电商翻译工具：所有配置与 API Key 仅保存在你的本地浏览器中。</p>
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
          默认使用「Google 免费翻译（开箱即用无需 Key）」，对跨境电商标题和营销文案追求更地道表达时，也可切换为任意 OpenAI 兼容大模型 API。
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
              <option value="google-free">Google 免费翻译（默认）</option>
              <option value="llm">自定义大模型 API（OpenAI 兼容格式）</option>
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

        {settings.textEngine === 'llm' && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <label className="field-label">一键填入常见免费/高性价比平台配置</label>
            <div className="preset-chips">
              {PROVIDER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="preset-chip"
                  title={preset.note}
                  onClick={() => applyLlmPreset(preset)}
                >
                  {preset.label.split('（')[0]}
                </button>
              ))}
            </div>

            <div className="form-grid">
              <div className="form-full">
                <label className="field-label">API Base URL（OpenAI 兼容地址）</label>
                <input
                  className="input"
                  value={settings.llmConfig.baseUrl}
                  placeholder="例如 https://api.siliconflow.cn/v1"
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      llmConfig: { ...settings.llmConfig, baseUrl: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">API Key</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    type={showLlmKey ? 'text' : 'password'}
                    value={settings.llmConfig.apiKey}
                    placeholder="sk-..."
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        llmConfig: { ...settings.llmConfig, apiKey: e.target.value },
                      })
                    }
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '0 10px' }}
                    onClick={() => setShowLlmKey((v) => !v)}
                  >
                    {showLlmKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="field-label">模型名称 (Model)</label>
                <input
                  className="input"
                  value={settings.llmConfig.model}
                  placeholder="例如 Qwen/Qwen2.5-7B-Instruct"
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      llmConfig: { ...settings.llmConfig, model: e.target.value },
                    })
                  }
                />
              </div>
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
          支持 <strong>OCR.space 免费识字（自带精确坐标框）</strong> 与 <strong>视觉大模型（一步完成识图+翻译，对电商海报/艺术字效果最强）</strong> 随时切换。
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
              <option value="vlm">视觉大模型 VLM（Gemini / Qwen-VL / GLM-4V）</option>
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
              <option value="both">原图坐标覆盖 + 右侧可复制对照清单（推荐）</option>
              <option value="overlay">仅在原图上覆盖译文气泡</option>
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
              小贴士：识别 Amazon / Temu 英文图选「自动识别」或「英语」；识别 1688 / 淘宝中文详情图请务必选「简体中文」，准确率会大幅提升！图片超 1MB 时插件会自动压缩。
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <div className="row-between" style={{ marginBottom: 8 }}>
              <label className="field-label" style={{ marginBottom: 0 }}>
                一键填入视觉大模型预设（支持图片输入）
              </label>
              {settings.llmConfig.apiKey && (
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      vlmConfig: {
                        ...prev.vlmConfig,
                        baseUrl: prev.llmConfig.baseUrl,
                        apiKey: prev.llmConfig.apiKey,
                      },
                    }))
                  }
                >
                  复用文字大模型 Key 与地址
                </button>
              )}
            </div>

            <div className="preset-chips">
              {PROVIDER_PRESETS.filter((p) => p.id !== 'deepseek').map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="preset-chip"
                  title={preset.note}
                  onClick={() => applyVlmPreset(preset)}
                >
                  {preset.label.split('（')[0]} ({preset.visionModel})
                </button>
              ))}
            </div>

            <div className="form-grid">
              <div className="form-full">
                <label className="field-label">视觉模型 API Base URL</label>
                <input
                  className="input"
                  value={settings.vlmConfig.baseUrl}
                  placeholder="例如 https://api.siliconflow.cn/v1"
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      vlmConfig: { ...settings.vlmConfig, baseUrl: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">视觉模型 API Key</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    type={showVlmKey ? 'text' : 'password'}
                    value={settings.vlmConfig.apiKey}
                    placeholder="填写对应平台 API Key"
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        vlmConfig: { ...settings.vlmConfig, apiKey: e.target.value },
                      })
                    }
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '0 10px' }}
                    onClick={() => setShowVlmKey((v) => !v)}
                  >
                    {showVlmKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="field-label">视觉模型名称 (Vision Model)</label>
                <input
                  className="input"
                  value={settings.vlmConfig.model}
                  placeholder="例如 Qwen/Qwen2.5-VL-7B-Instruct 或 gemini-2.5-flash"
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      vlmConfig: { ...settings.vlmConfig, model: e.target.value },
                    })
                  }
                />
              </div>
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
        <p className="section-sub">针对 1688、Amazon、Shopee、Temu 等瀑布流与详情图页面优化。</p>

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
