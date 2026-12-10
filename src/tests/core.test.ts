import { describe, expect, it } from 'vitest';
import {
  normalizeBbox,
  parseOcrSpaceOverlay,
  parseVlmJsonResponse,
} from '../background/imageTranslator';
import {
  chunkTextsByCharLimit,
  extractJsonFromText,
  parseGoogleBatchResponse,
} from '../background/textTranslator';
import { shouldTranslateText } from '../content/domFilter';

describe('extractJsonFromText', () => {
  it('parses fenced markdown JSON from VLM/LLM responses', () => {
    const raw = '```json\n{"translations": ["防水蓝牙耳机", "包邮"]}\n```';
    expect(extractJsonFromText(raw)).toEqual({ translations: ['防水蓝牙耳机', '包邮'] });
  });

  it('extracts JSON embedded in conversational prose', () => {
    const raw = 'Here is the result:\n{"summary":"商品卖点","items":[]}\nDone.';
    expect(extractJsonFromText(raw)).toEqual({ summary: '商品卖点', items: [] });
  });
});

describe('chunkTextsByCharLimit', () => {
  it('splits items respecting both maxChars and maxItems', () => {
    const chunks = chunkTextsByCharLimit(['aaaa', 'bbbb', 'cccc', 'dddd', 'eeee'], 9, 2);
    expect(chunks).toEqual([['aaaa', 'bbbb'], ['cccc', 'dddd'], ['eeee']]);
  });
});

describe('parseGoogleBatchResponse', () => {
  it('parses multi-q auto-detect tuple arrays', () => {
    expect(
      parseGoogleBatchResponse(
        [
          ['你好', 'en'],
          ['防水耳机', 'en'],
        ],
        2
      )
    ).toEqual(['你好', '防水耳机']);
  });

  it('parses multi-q plain string arrays and single-q responses', () => {
    expect(parseGoogleBatchResponse(['你好', '包邮'], 2)).toEqual(['你好', '包邮']);
    expect(parseGoogleBatchResponse(['你好', 'en'], 1)).toEqual(['你好']);
    expect(parseGoogleBatchResponse('你好', 1)).toEqual(['你好']);
  });
});

describe('normalizeBbox & parseVlmJsonResponse', () => {
  it('normalizes [ymin, xmin, ymax, xmax] in 0..1000 scale to {x, y, w, h}', () => {
    const bbox = normalizeBbox([100, 200, 300, 800]);
    expect(bbox).toEqual({ x: 0.2, y: 0.1, w: 0.6, h: 0.2 });
  });

  it('parses VLM response with mixed bbox formats and missing boxes', () => {
    const raw = JSON.stringify({
      summary: '蓝牙耳机防水宣传图',
      items: [
        {
          original: 'IPX7 Waterproof',
          translated: 'IPX7 级防水',
          category: '卖点',
          bbox: [50, 100, 200, 600],
        },
        {
          original: '30H Playtime',
          translated: '30小时续航',
          category: '参数',
        },
      ],
    });
    const parsed = parseVlmJsonResponse(raw);
    expect(parsed.summary).toBe('蓝牙耳机防水宣传图');
    expect(parsed.blocks).toHaveLength(2);
    expect(parsed.blocks[0].bbox).toEqual({ x: 0.1, y: 0.05, w: 0.5, h: 0.15 });
    expect(parsed.blocks[1].bbox).toBeUndefined();
  });
});

describe('parseOcrSpaceOverlay', () => {
  it('computes accurate normalized line bounding boxes from word boxes', () => {
    const blocks = parseOcrSpaceOverlay(
      {
        TextOverlay: {
          HasOverlay: true,
          Lines: [
            {
              LineText: 'FLASH SALE',
              MinTop: 20,
              MaxHeight: 30,
              Words: [
                { WordText: 'FLASH', Left: 40, Top: 20, Width: 100, Height: 30 },
                { WordText: 'SALE', Left: 160, Top: 20, Width: 80, Height: 30 },
              ],
            },
          ],
        },
      },
      400,
      200
    );

    expect(blocks).toHaveLength(1);
    expect(blocks[0].text).toBe('FLASH SALE');
    expect(blocks[0].bbox).toEqual({ x: 0.1, y: 0.1, w: 0.5, h: 0.15 });
  });

  it('falls back to ParsedText when overlay is unavailable', () => {
    const blocks = parseOcrSpaceOverlay({
      ParsedText: 'Line 1\r\nLine 2\r\n',
    });
    expect(blocks).toEqual([{ text: 'Line 1' }, { text: 'Line 2' }]);
  });
});

describe('shouldTranslateText', () => {
  it('skips prices, SKU codes, URLs, and pure numbers', () => {
    expect(shouldTranslateText('$19.99')).toBe(false);
    expect(shouldTranslateText('SKU-12345')).toBe(false);
    expect(shouldTranslateText('300ml')).toBe(false);
    expect(shouldTranslateText('https://example.com')).toBe(false);
    expect(shouldTranslateText('   ')).toBe(false);
  });

  it('accepts meaningful e-commerce text in English and CJK', () => {
    expect(shouldTranslateText('Waterproof Wireless Earbuds')).toBe(true);
    expect(shouldTranslateText('跨境爆款加厚防水收纳袋')).toBe(true);
    expect(shouldTranslateText('送料無料')).toBe(true);
  });
});
