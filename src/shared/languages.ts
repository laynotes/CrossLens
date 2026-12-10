export interface LanguageOption {
  code: string;
  label: string;
  googleCode: string;
  baiduCode: string;
  chromeCode: string;
  ocrSpaceCode: string;
  englishName: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'auto', label: '自动检测', googleCode: 'auto', baiduCode: 'auto', chromeCode: 'auto', ocrSpaceCode: 'auto', englishName: 'Auto' },
  { code: 'zh-CN', label: '简体中文', googleCode: 'zh-CN', baiduCode: 'zh', chromeCode: 'zh', ocrSpaceCode: 'chs', englishName: 'Simplified Chinese' },
  { code: 'zh-TW', label: '繁体中文', googleCode: 'zh-TW', baiduCode: 'cht', chromeCode: 'zh-Hant', ocrSpaceCode: 'cht', englishName: 'Traditional Chinese' },
  { code: 'en', label: '英语 (English)', googleCode: 'en', baiduCode: 'en', chromeCode: 'en', ocrSpaceCode: 'eng', englishName: 'English' },
  { code: 'ja', label: '日语 (日本語)', googleCode: 'ja', baiduCode: 'jp', chromeCode: 'ja', ocrSpaceCode: 'jpn', englishName: 'Japanese' },
  { code: 'ko', label: '韩语 (한국어)', googleCode: 'ko', baiduCode: 'kor', chromeCode: 'ko', ocrSpaceCode: 'kor', englishName: 'Korean' },
  { code: 'es', label: '西班牙语', googleCode: 'es', baiduCode: 'spa', chromeCode: 'es', ocrSpaceCode: 'spa', englishName: 'Spanish' },
  { code: 'fr', label: '法语', googleCode: 'fr', baiduCode: 'fra', chromeCode: 'fr', ocrSpaceCode: 'fre', englishName: 'French' },
  { code: 'de', label: '德语', googleCode: 'de', baiduCode: 'de', chromeCode: 'de', ocrSpaceCode: 'ger', englishName: 'German' },
  { code: 'pt', label: '葡萄牙语', googleCode: 'pt', baiduCode: 'pt', chromeCode: 'pt', ocrSpaceCode: 'por', englishName: 'Portuguese' },
  { code: 'ru', label: '俄语', googleCode: 'ru', baiduCode: 'ru', chromeCode: 'ru', ocrSpaceCode: 'rus', englishName: 'Russian' },
  { code: 'th', label: '泰语', googleCode: 'th', baiduCode: 'th', chromeCode: 'th', ocrSpaceCode: 'eng', englishName: 'Thai' },
  { code: 'vi', label: '越南语', googleCode: 'vi', baiduCode: 'vie', chromeCode: 'vi', ocrSpaceCode: 'eng', englishName: 'Vietnamese' },
  { code: 'id', label: '印尼语', googleCode: 'id', baiduCode: 'id', chromeCode: 'id', ocrSpaceCode: 'eng', englishName: 'Indonesian' },
  { code: 'ms', label: '马来语', googleCode: 'ms', baiduCode: 'may', chromeCode: 'ms', ocrSpaceCode: 'eng', englishName: 'Malay' },
  { code: 'ar', label: '阿拉伯语', googleCode: 'ar', baiduCode: 'ara', chromeCode: 'ar', ocrSpaceCode: 'ara', englishName: 'Arabic' },
  { code: 'it', label: '意大利语', googleCode: 'it', baiduCode: 'it', chromeCode: 'it', ocrSpaceCode: 'ita', englishName: 'Italian' },
];

export const TARGET_LANGUAGES = LANGUAGES.filter((l) => l.code !== 'auto');

export const OCR_SPACE_LANGUAGES = [
  { code: 'auto', label: '自动识别（英文/拉丁语系最佳）' },
  { code: 'chs', label: '简体中文（1688 / 淘宝详情图推荐）' },
  { code: 'cht', label: '繁体中文' },
  { code: 'eng', label: '英语（Amazon / Temu / Shopify 推荐）' },
  { code: 'jpn', label: '日语（乐天 / 雅虎 / 日亚）' },
  { code: 'kor', label: '韩语（Coupang / Naver）' },
  { code: 'spa', label: '西班牙语' },
  { code: 'fre', label: '法语' },
  { code: 'ger', label: '德语' },
  { code: 'rus', label: '俄语（Ozon / Wildberries）' },
  { code: 'por', label: '葡萄牙语' },
  { code: 'ara', label: '阿拉伯语' },
];

export function getLanguageMeta(code: string): LanguageOption {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[1];
}
