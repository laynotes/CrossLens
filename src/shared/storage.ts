import type { ExtensionSettings } from './types';

export const SETTINGS_KEY = 'crosslens_settings_v1';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  sourceLang: 'auto',
  targetLang: 'zh-CN',
  textEngine: 'google-free',
  displayMode: 'bilingual',
  llmConfig: {
    baseUrl: 'https://api.siliconflow.cn/v1',
    apiKey: '',
    model: 'Qwen/Qwen2.5-7B-Instruct',
  },
  imageEngine: 'ocr-space',
  vlmConfig: {
    baseUrl: 'https://api.siliconflow.cn/v1',
    apiKey: '',
    model: 'Qwen/Qwen2.5-VL-7B-Instruct',
  },
  // OCR.space official public demo key so users can test immediately;
  // free personal keys (25,000 req/month) can be registered at ocr.space/ocrapi/freekey
  ocrSpaceApiKey: 'helloworld',
  ocrSpaceLanguage: 'auto',
  imageDisplayMode: 'both',
  showImageHoverButton: true,
  showSelectionButton: true,
  minImageSize: 120,
  autoTranslateDynamic: true,
};

export interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  textModel: string;
  visionModel: string;
  note: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'siliconflow',
    label: '硅基流动 SiliconFlow（国内直连 / 有免费模型）',
    baseUrl: 'https://api.siliconflow.cn/v1',
    textModel: 'Qwen/Qwen2.5-7B-Instruct',
    visionModel: 'Qwen/Qwen2.5-VL-7B-Instruct',
    note: '国内网络直连速度快，Qwen2.5-7B 等模型提供免费额度或极低单价。',
  },
  {
    id: 'gemini',
    label: 'Google Gemini（免费额度高 / 多语种识图强）',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    textModel: 'gemini-2.5-flash',
    visionModel: 'gemini-2.5-flash',
    note: '使用 Google AI Studio 免费 API Key，OpenAI 兼容接口，图文识别与多语种翻译都很强。',
  },
  {
    id: 'dashscope',
    label: '阿里云百炼 DashScope（Qwen-VL 电商图识别强）',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    textModel: 'qwen-turbo',
    visionModel: 'qwen-vl-plus',
    note: '对 1688/淘宝等中文电商海报和艺术字识别效果优秀。',
  },
  {
    id: 'zhipu',
    label: '智谱 BigModel（GLM-4-Flash / 4V-Flash 免费）',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    textModel: 'glm-4-flash',
    visionModel: 'glm-4v-flash',
    note: '智谱 Flash 系列提供免费调用，国内直连无需代理。',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek（仅文字翻译高性价比）',
    baseUrl: 'https://api.deepseek.com/v1',
    textModel: 'deepseek-chat',
    visionModel: 'deepseek-chat',
    note: '适合网页文字翻译，识图请搭配其他支持视觉的模型或 OCR.space。',
  },
  {
    id: 'openai',
    label: 'OpenAI 官方',
    baseUrl: 'https://api.openai.com/v1',
    textModel: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
    note: '通用稳定，支持文字与视觉识图。',
  },
];

export async function getSettings(): Promise<ExtensionSettings> {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  const stored = result[SETTINGS_KEY] as Partial<ExtensionSettings> | undefined;
  if (!stored) return { ...DEFAULT_SETTINGS };
  const rawEngine = stored.textEngine as string | undefined;
  const textEngine = rawEngine === 'llm' ? 'llm' : 'google-free';
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    textEngine,
    llmConfig: {
      ...DEFAULT_SETTINGS.llmConfig,
      ...(stored.llmConfig ?? {}),
    },
    vlmConfig: {
      ...DEFAULT_SETTINGS.vlmConfig,
      ...(stored.vlmConfig ?? {}),
    },
  };
}

export async function saveSettings(
  partial: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await getSettings();
  const next: ExtensionSettings = {
    ...current,
    ...partial,
    llmConfig: {
      ...current.llmConfig,
      ...(partial.llmConfig ?? {}),
    },
    vlmConfig: {
      ...current.vlmConfig,
      ...(partial.vlmConfig ?? {}),
    },
  };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}
