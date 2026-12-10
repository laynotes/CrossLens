export type TextEngine = 'chrome-local' | 'google-free' | 'baidu';
export type ImageEngine = 'ocr-space' | 'baidu-pic';
export type TextDisplayMode = 'bilingual' | 'replace';
export type ImageDisplayMode = 'both' | 'overlay' | 'panel';

export interface BaiduTranslateConfig {
  appId: string;
  secretKey: string;
}

export interface ExtensionSettings {
  sourceLang: string;
  targetLang: string;
  textEngine: TextEngine;
  displayMode: TextDisplayMode;
  baiduConfig: BaiduTranslateConfig;
  imageEngine: ImageEngine;
  ocrSpaceApiKey: string;
  ocrSpaceLanguage: string; // 'auto' or OCR.space code like 'chs', 'eng', 'jpn'
  imageDisplayMode: ImageDisplayMode;
  showImageHoverButton: boolean;
  showSelectionButton: boolean;
  minImageSize: number;
  autoTranslateDynamic: boolean;
}

export interface BoundingBox {
  /** Normalized 0..1 coordinates relative to image width/height */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ImageTextBlock {
  original: string;
  translated: string;
  category?: string;
  bbox?: BoundingBox;
}

export interface ImageTranslationResult {
  engine: ImageEngine;
  imageUrl?: string;
  translatedImageDataUrl?: string;
  summary?: string;
  blocks: ImageTextBlock[];
  fromCache?: boolean;
  warning?: string;
  pendingLocalTranslate?: boolean;
}

export type RuntimeMessage =
  | {
      type: 'TRANSLATE_TEXTS';
      texts: string[];
      sourceLang?: string;
      targetLang?: string;
      engine?: TextEngine;
    }
  | {
      type: 'TRANSLATE_IMAGE';
      imageUrl?: string;
      imageDataUrl?: string;
      naturalWidth?: number;
      naturalHeight?: number;
      targetLang?: string;
      engine?: ImageEngine;
      forceRefresh?: boolean;
    }
  | {
      type: 'FETCH_IMAGE_DATA_URL';
      imageUrl: string;
    }
  | {
      type: 'TEST_TEXT_ENGINE';
      settingsOverride?: Partial<ExtensionSettings>;
    }
  | {
      type: 'TEST_IMAGE_ENGINE';
      settingsOverride?: Partial<ExtensionSettings>;
      testImageDataUrl?: string;
    }
  | {
      type: 'GET_PAGE_STATUS';
    }
  | {
      type: 'TOGGLE_PAGE_TRANSLATION';
      action?: 'translate' | 'restore' | 'toggle';
    }
  | {
      type: 'TRANSLATE_VISIBLE_IMAGES';
    }
  | {
      type: 'TRANSLATE_SPECIFIC_IMAGE';
      imageUrl: string;
    }
  | {
      type: 'TRANSLATE_SELECTION_FROM_MENU';
      text: string;
    }
  | {
      type: 'OPEN_OPTIONS';
    };

export interface RuntimeResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface PageStatus {
  isTranslated: boolean;
  translatedNodeCount: number;
  translatedImageCount: number;
  isBusy: boolean;
}
