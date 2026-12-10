import { translateTextsChromeLocal } from '../shared/chromeLocalTranslator';
import type { ExtensionSettings, RuntimeMessage, RuntimeResponse } from '../shared/types';
import { shouldSkipElement, shouldTranslateText } from './domFilter';

const STYLE_ID = 'crosslens-page-style';

function ensurePageStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .crosslens-bi-inline {
      display: inline;
      margin-left: 0.35em;
      padding: 0.05em 0.3em;
      border-radius: 4px;
      background: rgba(37, 99, 235, 0.08);
      color: #1d4ed8;
      font-size: 0.94em;
      line-height: 1.45;
      border-bottom: 1px dashed rgba(37, 99, 235, 0.35);
      word-break: break-word;
    }
    @media (prefers-color-scheme: dark) {
      .crosslens-bi-inline {
        background: rgba(56, 189, 248, 0.14);
        color: #7dd3fc;
        border-bottom-color: rgba(125, 211, 252, 0.4);
      }
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

export class PageTranslator {
  private active = false;
  private busy = false;
  private originalTexts = new Map<Text, string>();
  private injectedSpans = new Set<HTMLSpanElement>();
  private processedNodes = new WeakSet<Text>();
  private observer: MutationObserver | null = null;
  private mutationTimer: number | null = null;
  private currentSettings: ExtensionSettings;
  private onToast: (msg: string, isError?: boolean) => void;

  constructor(settings: ExtensionSettings, onToast: (msg: string, isError?: boolean) => void) {
    this.currentSettings = settings;
    this.onToast = onToast;
  }

  public updateSettings(settings: ExtensionSettings): void {
    this.currentSettings = settings;
  }

  public getStatus(): { isTranslated: boolean; translatedNodeCount: number; isBusy: boolean } {
    return {
      isTranslated: this.active,
      translatedNodeCount: this.originalTexts.size + this.injectedSpans.size,
      isBusy: this.busy,
    };
  }

  public async translatePage(): Promise<void> {
    if (this.busy) return;
    ensurePageStyles();
    this.active = true;
    this.busy = true;
    this.onToast('微光跨店助手：正在扫描并翻译网页文字...');

    try {
      const nodes = this.collectTextNodes(document.body);
      if (nodes.length === 0) {
        this.onToast('当前页面没有需要翻译的新文本');
        return;
      }

      // Sort viewport-visible nodes first for snappy UX on long e-commerce pages
      const vh = window.innerHeight || 800;
      nodes.sort((a, b) => {
        const ra = a.parentElement?.getBoundingClientRect();
        const rb = b.parentElement?.getBoundingClientRect();
        const inA = ra && ra.bottom >= 0 && ra.top <= vh * 1.3 ? 0 : 1;
        const inB = rb && rb.bottom >= 0 && rb.top <= vh * 1.3 ? 0 : 1;
        if (inA !== inB) return inA - inB;
        return (ra?.top ?? 0) - (rb?.top ?? 0);
      });

      const count = await this.translateNodeList(nodes);
      this.onToast(`网页翻译完成，共处理 ${count} 处文本`);

      if (this.currentSettings.autoTranslateDynamic) {
        this.startObserver();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.onToast(`翻译失败：${msg}`, true);
    } finally {
      this.busy = false;
    }
  }

  public restorePage(): void {
    this.active = false;
    this.stopObserver();

    for (const [node, orig] of this.originalTexts.entries()) {
      if (node.isConnected) {
        node.nodeValue = orig;
      }
    }
    this.originalTexts.clear();

    for (const span of this.injectedSpans) {
      span.remove();
    }
    this.injectedSpans.clear();
    this.processedNodes = new WeakSet<Text>();
    this.onToast('已还原网页原文');
  }

  public async toggle(): Promise<void> {
    if (this.active) {
      this.restorePage();
    } else {
      await this.translatePage();
    }
  }

  private collectTextNodes(root: Node | null): Text[] {
    if (!root) return [];
    const results: Text[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const textNode = node as Text;
        if (this.processedNodes.has(textNode)) return NodeFilter.FILTER_REJECT;
        const parent = textNode.parentElement;
        if (shouldSkipElement(parent)) return NodeFilter.FILTER_REJECT;
        if (!shouldTranslateText(textNode.nodeValue || '')) {
          return NodeFilter.FILTER_REJECT;
        }
        // Skip hidden elements
        if (parent) {
          const style = window.getComputedStyle(parent);
          if (style.display === 'none' || style.visibility === 'hidden') {
            return NodeFilter.FILTER_REJECT;
          }
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    let current: Node | null;
    while ((current = walker.nextNode())) {
      results.push(current as Text);
    }
    return results;
  }

  private async translateNodeList(nodes: Text[]): Promise<number> {
    const BATCH_SIZE = 30;
    let translatedCount = 0;

    for (let i = 0; i < nodes.length; i += BATCH_SIZE) {
      if (!this.active) break;
      const batch = nodes.slice(i, i + BATCH_SIZE).filter((n) => n.isConnected);
      if (batch.length === 0) continue;

      const rawTexts = batch.map((n) => (n.nodeValue || '').trim());
      let translations: string[];

      if (this.currentSettings.textEngine === 'chrome-local') {
        translations = await translateTextsChromeLocal(
          rawTexts,
          this.currentSettings.sourceLang,
          this.currentSettings.targetLang,
          (pct) => this.onToast(`Chrome 正在下载本地离线语言包 (${pct}%)...`)
        );
      } else {
        const resp = (await chrome.runtime.sendMessage({
          type: 'TRANSLATE_TEXTS',
          texts: rawTexts,
        } satisfies RuntimeMessage)) as RuntimeResponse<string[]>;

        if (!resp?.ok || !resp.data) {
          throw new Error(resp?.error || '翻译服务返回错误');
        }
        translations = resp.data;
      }

      if (!this.active) break;

      for (let j = 0; j < batch.length; j++) {
        const node = batch[j];
        const origRaw = node.nodeValue || '';
        const origTrimmed = rawTexts[j];
        const translated = (translations[j] || '').trim();

        this.processedNodes.add(node);

        if (!translated || translated.toLowerCase() === origTrimmed.toLowerCase()) {
          continue;
        }

        if (this.currentSettings.displayMode === 'replace') {
          if (!this.originalTexts.has(node)) {
            this.originalTexts.set(node, origRaw);
          }
          const leading = origRaw.match(/^\s*/)?.[0] ?? '';
          const trailing = origRaw.match(/\s*$/)?.[0] ?? '';
          node.nodeValue = `${leading}${translated}${trailing}`;
        } else {
          // Bilingual mode: insert styled inline badge right after text node
          const span = document.createElement('span');
          span.className = 'crosslens-bi-inline';
          span.textContent = translated;
          node.parentNode?.insertBefore(span, node.nextSibling);
          this.injectedSpans.add(span);
        }

        translatedCount++;
      }
    }

    return translatedCount;
  }

  private startObserver(): void {
    this.stopObserver();
    this.observer = new MutationObserver((mutations) => {
      if (!this.active || this.busy) return;
      const hasAdded = mutations.some((m) => m.addedNodes.length > 0);
      if (!hasAdded) return;

      if (this.mutationTimer !== null) {
        window.clearTimeout(this.mutationTimer);
      }
      this.mutationTimer = window.setTimeout(async () => {
        if (!this.active || this.busy) return;
        const freshNodes = this.collectTextNodes(document.body);
        if (freshNodes.length === 0) return;
        this.busy = true;
        try {
          await this.translateNodeList(freshNodes);
        } catch {
          // Silent on background dynamic updates
        } finally {
          this.busy = false;
        }
      }, 450);
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  private stopObserver(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.mutationTimer !== null) {
      window.clearTimeout(this.mutationTimer);
      this.mutationTimer = null;
    }
  }
}
