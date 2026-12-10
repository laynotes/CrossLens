import { getSettings, SETTINGS_KEY } from '../shared/storage';
import type {
  ExtensionSettings,
  PageStatus,
  RuntimeMessage,
  RuntimeResponse,
} from '../shared/types';
import { PageTranslator } from './pageTranslator';
import { CrossLensUI } from './shadowUI';

declare global {
  interface Window {
    __CROSSLENS_INITIALIZED__?: boolean;
  }
}

interface ContentRuntime {
  ui: CrossLensUI;
  pageTranslator: PageTranslator;
}

if (!window.__CROSSLENS_INITIALIZED__) {
  window.__CROSSLENS_INITIALIZED__ = true;

  const readyPromise: Promise<ContentRuntime> = (async () => {
    const settings = await getSettings();
    const ui = new CrossLensUI(settings);
    const pageTranslator = new PageTranslator(settings, (msg, isError) =>
      ui.showToast(msg, isError)
    );

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes[SETTINGS_KEY]) return;
      const next = changes[SETTINGS_KEY].newValue as ExtensionSettings | undefined;
      if (!next) return;
      ui.updateSettings(next);
      pageTranslator.updateSettings(next);
    });

    return { ui, pageTranslator };
  })();

  // Register listener synchronously so on-demand scripting.executeScript never races
  chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
    if (!message) return false;

    const handledTypes: RuntimeMessage['type'][] = [
      'GET_PAGE_STATUS',
      'TOGGLE_PAGE_TRANSLATION',
      'TRANSLATE_VISIBLE_IMAGES',
      'TRANSLATE_SPECIFIC_IMAGE',
      'TRANSLATE_SELECTION_FROM_MENU',
    ];
    if (!handledTypes.includes(message.type)) return false;

    readyPromise
      .then(async ({ ui, pageTranslator }) => {
        if (message.type === 'GET_PAGE_STATUS') {
          const status = pageTranslator.getStatus();
          sendResponse({
            ok: true,
            data: {
              ...status,
              translatedImageCount: ui.getTranslatedImageCount(),
            },
          } satisfies RuntimeResponse<PageStatus>);
          return;
        }

        if (message.type === 'TOGGLE_PAGE_TRANSLATION') {
          const action = message.action ?? 'toggle';
          if (action === 'translate') {
            await pageTranslator.translatePage();
          } else if (action === 'restore') {
            pageTranslator.restorePage();
          } else {
            await pageTranslator.toggle();
          }
          const status = pageTranslator.getStatus();
          sendResponse({
            ok: true,
            data: {
              ...status,
              translatedImageCount: ui.getTranslatedImageCount(),
            },
          } satisfies RuntimeResponse<PageStatus>);
          return;
        }

        if (message.type === 'TRANSLATE_VISIBLE_IMAGES') {
          await ui.translateVisibleImages();
          sendResponse({ ok: true } satisfies RuntimeResponse);
          return;
        }

        if (message.type === 'TRANSLATE_SPECIFIC_IMAGE') {
          void ui.translateImageByUrl(message.imageUrl);
          sendResponse({ ok: true } satisfies RuntimeResponse);
          return;
        }

        if (message.type === 'TRANSLATE_SELECTION_FROM_MENU') {
          void ui.translateSelection(message.text);
          sendResponse({ ok: true } satisfies RuntimeResponse);
        }
      })
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        } satisfies RuntimeResponse);
      });

    return true;
  });
}
