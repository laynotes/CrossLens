import { getSettings } from '../shared/storage';
import type { ExtensionSettings, RuntimeMessage, RuntimeResponse } from '../shared/types';
import { fetchImageAsDataUrl } from './imageFetcher';
import { translateImage } from './imageTranslator';
import { translateTexts } from './textTranslator';

const MENU_TRANSLATE_IMAGE = 'crosslens-translate-image';
const MENU_TRANSLATE_SELECTION = 'crosslens-translate-selection';
const MENU_TOGGLE_PAGE = 'crosslens-toggle-page';

function setupContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_TRANSLATE_IMAGE,
      title: '微光跨店助手: 识别并翻译此图片',
      contexts: ['image'],
    });
    chrome.contextMenus.create({
      id: MENU_TRANSLATE_SELECTION,
      title: '微光跨店助手: 翻译选中文字',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_TOGGLE_PAGE,
      title: '微光跨店助手: 翻译 / 还原整个网页',
      contexts: ['page'],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
});

async function sendToTabWithAutoInject(tabId: number, message: RuntimeMessage): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
    await chrome.tabs.sendMessage(tabId, message);
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  if (info.menuItemId === MENU_TRANSLATE_IMAGE && info.srcUrl) {
    void sendToTabWithAutoInject(tab.id, {
      type: 'TRANSLATE_SPECIFIC_IMAGE',
      imageUrl: info.srcUrl,
    }).catch(() => {});
  } else if (info.menuItemId === MENU_TRANSLATE_SELECTION && info.selectionText) {
    void sendToTabWithAutoInject(tab.id, {
      type: 'TRANSLATE_SELECTION_FROM_MENU',
      text: info.selectionText,
    }).catch(() => {});
  } else if (info.menuItemId === MENU_TOGGLE_PAGE) {
    void sendToTabWithAutoInject(tab.id, {
      type: 'TOGGLE_PAGE_TRANSLATION',
      action: 'toggle',
    }).catch(() => {});
  }
});

function mergeSettings(
  base: ExtensionSettings,
  override?: Partial<ExtensionSettings>
): ExtensionSettings {
  if (!override) return base;
  return {
    ...base,
    ...override,
    baiduConfig: { ...base.baiduConfig, ...(override.baiduConfig ?? {}) },
  };
}

async function handleMessage(message: RuntimeMessage): Promise<RuntimeResponse> {
  try {
    const settings = await getSettings();

    switch (message.type) {
      case 'TRANSLATE_TEXTS': {
        const translated = await translateTexts(message.texts, settings, {
          sourceLang: message.sourceLang,
          targetLang: message.targetLang,
          engine: message.engine,
        });
        return { ok: true, data: translated };
      }

      case 'FETCH_IMAGE_DATA_URL': {
        const dataUrl = await fetchImageAsDataUrl(message.imageUrl);
        return { ok: true, data: dataUrl };
      }

      case 'TRANSLATE_IMAGE': {
        const result = await translateImage({
          imageUrl: message.imageUrl,
          imageDataUrl: message.imageDataUrl,
          naturalWidth: message.naturalWidth,
          naturalHeight: message.naturalHeight,
          settings,
          targetLang: message.targetLang,
          engine: message.engine,
          forceRefresh: message.forceRefresh,
        });
        return { ok: true, data: result };
      }

      case 'TEST_TEXT_ENGINE': {
        const effective = mergeSettings(settings, message.settingsOverride);
        const sample = ['Waterproof Wireless Bluetooth Earbuds - Free Shipping'];
        const [out] = await translateTexts(sample, effective, {
          sourceLang: 'en',
          targetLang: effective.targetLang === 'en' ? 'zh-CN' : effective.targetLang,
        });
        return { ok: true, data: { sample: sample[0], translated: out } };
      }

      case 'TEST_IMAGE_ENGINE': {
        const effective = mergeSettings(settings, message.settingsOverride);
        const testDataUrl =
          message.testImageDataUrl ||
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
        if (
          effective.imageEngine === 'baidu-pic' &&
          (!effective.baiduConfig.appId.trim() || !effective.baiduConfig.secretKey.trim())
        ) {
          return { ok: false, error: '请先填写百度翻译 APP ID 和密钥' };
        }
        const result = await translateImage({
          imageDataUrl: testDataUrl,
          settings: effective,
          forceRefresh: true,
        });
        const firstBlock = result.blocks[0];
        const preview = firstBlock
          ? `识别示例：「${firstBlock.original}」→「${firstBlock.translated}」${
              result.translatedImageDataUrl ? '（已返回重绘译图）' : ''
            }`
          : result.warning || '接口已正常响应';
        const engineLabel =
          effective.imageEngine === 'baidu-pic' ? '百度图片翻译连接成功' : 'OCR.space 连接成功';
        return {
          ok: true,
          data: {
            message: `${engineLabel} — ${preview}`,
            result,
          },
        };
      }

      case 'OPEN_OPTIONS': {
        await chrome.runtime.openOptionsPage();
        return { ok: true };
      }

      default:
        return { ok: false, error: `未知消息类型` };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  // Only handle background-targeted messages; page-status messages are handled by content scripts
  const bgTypes: RuntimeMessage['type'][] = [
    'TRANSLATE_TEXTS',
    'FETCH_IMAGE_DATA_URL',
    'TRANSLATE_IMAGE',
    'TEST_TEXT_ENGINE',
    'TEST_IMAGE_ENGINE',
    'OPEN_OPTIONS',
  ];
  if (!message || !bgTypes.includes(message.type)) {
    return false;
  }

  handleMessage(message).then(sendResponse);
  return true;
});
