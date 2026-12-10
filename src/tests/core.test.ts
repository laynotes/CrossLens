import { describe, expect, it } from 'vitest';
import {
  parseBaiduPictureResponse,
  parseOcrSpaceOverlay,
} from '../background/imageTranslator';
import { md5, md5Bytes } from '../background/md5';
import {
  chunkTextsByCharLimit,
  parseGoogleBatchResponse,
} from '../background/textTranslator';
import { shouldTranslateText } from '../content/domFilter';
import { guessSourceLanguageHeuristic } from '../shared/chromeLocalTranslator';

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

describe('md5 (Baidu Translate signature)', () => {
  it('matches standard RFC 1321 vectors and Baidu official example', () => {
    expect(md5('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5('hello')).toBe('5d41402abc4b2a76b9719d911017c592');
    expect(md5('2015063000000001apple143566028812345678')).toBe('f89f9594663708c1605f3d736d01d2d4');
    expect(md5('苹果')).toBe('e6803e21b9c61f9ab3d04088638cecd2');
    expect(md5Bytes(new TextEncoder().encode('hello'))).toBe('5d41402abc4b2a76b9719d911017c592');
  });
});

describe('parseBaiduPictureResponse', () => {
  it('extracts normalized bounding boxes and pasted translated image dataUrl', () => {
    const parsed = parseBaiduPictureResponse(
      {
        error_code: '0',
        data: {
          content: [
            { src: 'FLASH SALE', dst: '限时抢购', rect: '40 20 200 40' },
            { src: 'IPX7 Waterproof', dst: 'IPX7级防水', rect: '80 100 240 50' },
          ],
          pasteImg: 'AAAA',
        },
      },
      400,
      200
    );

    expect(parsed.blocks).toHaveLength(2);
    expect(parsed.blocks[0].bbox).toEqual({ x: 0.1, y: 0.1, w: 0.5, h: 0.2 });
    expect(parsed.translatedImageDataUrl).toBe('data:image/jpeg;base64,AAAA');
  });
});

describe('guessSourceLanguageHeuristic', () => {
  it('detects script families for Chrome local offline translator', () => {
    expect(guessSourceLanguageHeuristic('Waterproof Earbuds', 'zh')).toBe('en');
    expect(guessSourceLanguageHeuristic('跨境爆款蓝牙耳机', 'en')).toBe('zh');
    expect(guessSourceLanguageHeuristic('送料無料 ワイヤレス', 'zh')).toBe('ja');
    expect(guessSourceLanguageHeuristic('무선 이어폰', 'zh')).toBe('ko');
  });
});
