import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Image as ImageIcon,
  Languages,
  RotateCcw,
  Settings,
  Sparkles,
} from 'lucide-react';
import { LANGUAGES, TARGET_LANGUAGES } from '../shared/languages';
import { DEFAULT_SETTINGS, getSettings, saveSettings } from '../shared/storage';
import type {
  ExtensionSettings,
  ImageEngine,
  PageStatus,
  RuntimeMessage,
  RuntimeResponse,
  TextDisplayMode,
  TextEngine,
} from '../shared/types';

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendTabMessageWithAutoInject<T>(
  tab: chrome.tabs.Tab,
  message: RuntimeMessage
): Promise<RuntimeResponse<T>> {
  if (!tab.id) {
    return { ok: false, error: '未找到当前活动标签页' };
  }
  try {
    return (await chrome.tabs.sendMessage(tab.id, message)) as RuntimeResponse<T>;
  } catch {
    // Auto-inject content script if tab was opened before extension install/reload
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js'],
    });
    return (await chrome.tabs.sendMessage(tab.id, message)) as RuntimeResponse<T>;
  }
}

export function PopupApp() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [pageStatus, setPageStatus] = useState<PageStatus | null>(null);
  const [busyText, setBusyText] = useState(false);
  const [busyImg, setBusyImg] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'warn' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    void (async () => {
      const loaded = await getSettings();
      setSettings(loaded);

      const tab = await getActiveTab();
      const url = tab?.url || '';
      if (!tab?.id || (!/^https?:\/\//.test(url) && !/^file:\/\//.test(url))) {
        return;
      }

      try {
        const resp = await sendTabMessageWithAutoInject<PageStatus>(tab, {
          type: 'GET_PAGE_STATUS',
        });
        if (resp?.ok && resp.data) {
          setPageStatus(resp.data);
        }
      } catch {
        if (url.startsWith('file://')) {
          setNotice({
            type: 'warn',
            text: '当前是本地 file:// 文件：请在扩展详情页开启「允许访问文件网址」后再试。',
          });
        } else {
          setNotice({
            type: 'warn',
            text: '页面脚本尚未挂载，请刷新当前标签页后重试。',
          });
        }
      }
    })();
  }, []);

  async function patchSettings(partial: Partial<ExtensionSettings>) {
    const next = await saveSettings(partial);
    setSettings(next);
  }

  async function handleTogglePage() {
    const tab = await getActiveTab();
    if (!tab?.id) return;
    setBusyText(true);
    setNotice(null);
    try {
      const resp = await sendTabMessageWithAutoInject<PageStatus>(tab, {
        type: 'TOGGLE_PAGE_TRANSLATION',
        action: pageStatus?.isTranslated ? 'restore' : 'translate',
      });

      if (!resp?.ok) {
        setNotice({ type: 'error', text: resp?.error || '操作失败，请刷新当前网页后重试' });
      } else if (resp.data) {
        setPageStatus(resp.data);
      }
    } catch {
      if (tab.url?.startsWith('file://')) {
        setNotice({
          type: 'warn',
          text: '当前是本地 file:// 页面，请在扩展详情页开启「允许访问文件网址」后再试。',
        });
      } else if (!/^https?:\/\//.test(tab.url || '')) {
        setNotice({ type: 'warn', text: '当前浏览器内置页不支持此功能，请切换到普通网页后再试。' });
      } else {
        setNotice({ type: 'warn', text: '无法连接到当前页面，请刷新网页后再试。' });
      }
    } finally {
      setBusyText(false);
    }
  }

  async function handleTranslateVisibleImages() {
    const tab = await getActiveTab();
    if (!tab?.id) return;
    setBusyImg(true);
    setNotice(null);
    try {
      const resp = await sendTabMessageWithAutoInject(tab, {
        type: 'TRANSLATE_VISIBLE_IMAGES',
      });
      if (!resp?.ok) {
        setNotice({ type: 'error', text: resp?.error || '批量识图失败' });
      } else {
        setNotice({ type: 'info', text: '已向当前页面发送可视区域识图指令，请查看页面浮层。' });
      }
    } catch {
      if (tab.url?.startsWith('file://')) {
        setNotice({
          type: 'warn',
          text: '当前是本地 file:// 页面，请在扩展详情页开启「允许访问文件网址」后再试。',
        });
      } else if (!/^https?:\/\//.test(tab.url || '')) {
        setNotice({ type: 'warn', text: '当前浏览器内置页不支持此功能，请切换到普通网页后再试。' });
      } else {
        setNotice({ type: 'warn', text: '无法连接到当前页面，请刷新网页后再试。' });
      }
    } finally {
      setBusyImg(false);
    }
  }

  function handleSwapLang() {
    if (settings.sourceLang === 'auto') return;
    void patchSettings({
      sourceLang: settings.targetLang,
      targetLang: settings.sourceLang,
    });
  }

  const needsBaiduKey =
    (settings.textEngine === 'baidu' || settings.imageEngine === 'baidu-pic') &&
    (!settings.baiduConfig.appId.trim() || !settings.baiduConfig.secretKey.trim());

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div className="brand">
          <div className="brand-icon">
            <Sparkles size={16} />
          </div>
          <div>
            <div className="brand-name">微光跨店助手</div>
            <div className="brand-sub">跨境电商文字与图片翻译</div>
          </div>
        </div>
        <button
          className="icon-btn"
          type="button"
          onClick={() => chrome.runtime.openOptionsPage()}
        >
          <Settings size={14} />
          设置
        </button>
      </header>

      <main className="popup-body">
        {notice && <div className={`status-banner ${notice.type}`}>{notice.text}</div>}

        {needsBaiduKey && (
          <div className="status-banner warn">
            当前选择了百度引擎，请点右上角「设置」填写百度 APP ID 和密钥，或切换为免费引擎。
          </div>
        )}

        {/* Language Pair */}
        <section className="card">
          <div className="lang-row">
            <div>
              <label className="field-label">源语言</label>
              <select
                className="select"
                value={settings.sourceLang}
                onChange={(e) => void patchSettings({ sourceLang: e.target.value })}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              className="swap-btn"
              type="button"
              style={{ marginTop: 18 }}
              title="互换语言"
              onClick={handleSwapLang}
            >
              <ArrowLeftRight size={14} />
            </button>
            <div>
              <label className="field-label">目标语言</label>
              <select
                className="select"
                value={settings.targetLang}
                onChange={(e) => void patchSettings({ targetLang: e.target.value })}
              >
                {TARGET_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Primary Actions */}
        <section className="action-stack">
          <button
            type="button"
            className={`btn ${pageStatus?.isTranslated ? 'btn-danger-soft' : 'btn-primary'}`}
            disabled={busyText}
            onClick={() => void handleTogglePage()}
          >
            {pageStatus?.isTranslated ? (
              <>
                <RotateCcw size={15} />
                还原网页原文（已译 {pageStatus.translatedNodeCount} 处）
              </>
            ) : (
              <>
                <Languages size={15} />
                {busyText ? '正在翻译当前网页...' : '翻译当前网页文字'}
              </>
            )}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={busyImg}
            onClick={() => void handleTranslateVisibleImages()}
          >
            <ImageIcon size={15} />
            {busyImg ? '正在识别屏幕商品图...' : '识别并翻译当前屏幕商品图'}
          </button>
        </section>

        {/* Quick Engine Settings */}
        <section className="card">
          <div className="grid-2" style={{ marginBottom: 10 }}>
            <div>
              <label className="field-label">文字翻译引擎</label>
              <select
                className="select"
                value={settings.textEngine}
                onChange={(e) => void patchSettings({ textEngine: e.target.value as TextEngine })}
              >
                <option value="chrome-local">Chrome 本地离线（免外网）</option>
                <option value="google-free">Google 免费</option>
                <option value="baidu">百度翻译（国内直连）</option>
              </select>
            </div>
            <div>
              <label className="field-label">识图翻译引擎</label>
              <select
                className="select"
                value={settings.imageEngine}
                onChange={(e) => void patchSettings({ imageEngine: e.target.value as ImageEngine })}
              >
                <option value="ocr-space">OCR.space 免费</option>
                <option value="baidu-pic">百度图片翻译（国内直连）</option>
              </select>
            </div>
          </div>

          <div style={{ marginBottom: 10 }}>
            <label className="field-label">网页文字展示方式</label>
            <div className="seg-control">
              <button
                type="button"
                className={`seg-btn ${settings.displayMode === 'bilingual' ? 'active' : ''}`}
                onClick={() => void patchSettings({ displayMode: 'bilingual' as TextDisplayMode })}
              >
                双语对照
              </button>
              <button
                type="button"
                className={`seg-btn ${settings.displayMode === 'replace' ? 'active' : ''}`}
                onClick={() => void patchSettings({ displayMode: 'replace' as TextDisplayMode })}
              >
                直接替换原文
              </button>
            </div>
          </div>

          <div className="switch-row">
            <div>
              <div className="switch-title">图片悬浮「译图」按钮</div>
              <div className="switch-desc">鼠标移到商品图右上角一键识图</div>
            </div>
            <input
              type="checkbox"
              checked={settings.showImageHoverButton}
              onChange={(e) => void patchSettings({ showImageHoverButton: e.target.checked })}
            />
          </div>

          <div className="switch-row">
            <div>
              <div className="switch-title">划词快捷翻译</div>
              <div className="switch-desc">选中任意文字弹出「译」按钮</div>
            </div>
            <input
              type="checkbox"
              checked={settings.showSelectionButton}
              onChange={(e) => void patchSettings({ showSelectionButton: e.target.checked })}
            />
          </div>
        </section>
      </main>

      <footer className="popup-footer">
        提示：在任意商品图上点鼠标右键，也可以直接触发「微光跨店助手: 识别并翻译此图片」
      </footer>
    </div>
  );
}
