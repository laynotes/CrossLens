import { translateTextsChromeLocal } from '../shared/chromeLocalTranslator';
import type {
  ExtensionSettings,
  ImageEngine,
  ImageTranslationResult,
  RuntimeMessage,
  RuntimeResponse,
} from '../shared/types';
import { getBestImageUrl, prepareImageForTranslation } from './imageHelper';

interface TrackedImageOverlay {
  img: HTMLImageElement;
  result: ImageTranslationResult;
  container: HTMLDivElement;
  visible: boolean;
}

const SHADOW_STYLES = `
  :host {
    all: initial;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
  }
  * { box-sizing: border-box; }

  .cl-toast {
    position: fixed;
    top: 20px;
    left: 50%;
    z-index: 2147483647;
    max-width: 440px;
    padding: 10px 18px;
    border-radius: 10px;
    background: rgba(15, 23, 42, 0.94);
    color: #f8fafc;
    font-size: 13px;
    line-height: 1.45;
    text-align: center;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(255, 255, 255, 0.14);
    opacity: 0;
    transform: translate(-50%, -10px);
    transition: opacity 0.2s ease, transform 0.2s ease;
    pointer-events: none;
  }
  .cl-toast.show {
    opacity: 1;
    transform: translate(-50%, 0);
  }
  .cl-toast.error {
    background: rgba(153, 27, 27, 0.95);
    border-color: rgba(254, 202, 202, 0.3);
  }

  .cl-hover-btn {
    position: fixed;
    z-index: 2147483645;
    display: none;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.25);
    background: linear-gradient(135deg, #2563eb, #0284c7);
    color: #ffffff;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 4px 14px rgba(37, 99, 235, 0.4);
    transition: transform 0.15s ease, filter 0.15s ease;
    user-select: none;
  }
  .cl-hover-btn:hover {
    transform: scale(1.04);
    filter: brightness(1.08);
  }
  .cl-hover-btn.loading {
    opacity: 0.85;
    cursor: wait;
  }

  .cl-overlay-wrap {
    position: fixed;
    z-index: 2147483640;
    pointer-events: none;
    overflow: hidden;
  }
  .cl-overlay-toolbar {
    position: absolute;
    top: 6px;
    left: 6px;
    display: flex;
    gap: 4px;
    pointer-events: auto;
    z-index: 5;
  }
  .cl-mini-btn {
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(15, 23, 42, 0.85);
    color: #fff;
    font-size: 11px;
    cursor: pointer;
    backdrop-filter: blur(6px);
  }
  .cl-mini-btn:hover {
    background: #2563eb;
  }
  .cl-bbox-label {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2px 5px;
    border-radius: 4px;
    background: rgba(15, 23, 42, 0.88);
    color: #f8fafc;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.25;
    text-align: center;
    border: 1px solid rgba(56, 189, 248, 0.55);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
    pointer-events: auto;
    cursor: pointer;
    overflow: hidden;
    word-break: break-word;
  }
  .cl-bbox-label:hover {
    z-index: 4;
    background: rgba(30, 58, 138, 0.96);
    overflow: visible;
    min-height: max-content;
  }

  .cl-drawer {
    position: fixed;
    top: 16px;
    right: 16px;
    bottom: 16px;
    width: 380px;
    max-width: calc(100vw - 32px);
    z-index: 2147483646;
    display: none;
    flex-direction: column;
    border-radius: 14px;
    background: #ffffff;
    color: #0f172a;
    box-shadow: 0 20px 50px rgba(15, 23, 42, 0.28);
    border: 1px solid #e2e8f0;
    overflow: hidden;
  }
  .cl-drawer.open {
    display: flex;
  }
  .cl-drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    background: linear-gradient(135deg, #1e3a8a, #0369a1);
    color: #fff;
  }
  .cl-drawer-title {
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .cl-badge {
    font-size: 11px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.2);
  }
  .cl-close-btn {
    background: transparent;
    border: none;
    color: #fff;
    font-size: 18px;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 6px;
  }
  .cl-close-btn:hover {
    background: rgba(255, 255, 255, 0.16);
  }
  .cl-drawer-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 10px 14px;
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
  }
  .cl-action-btn {
    padding: 5px 10px;
    border-radius: 7px;
    border: 1px solid #cbd5e1;
    background: #fff;
    color: #1e293b;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }
  .cl-action-btn:hover {
    border-color: #2563eb;
    color: #2563eb;
    background: #eff6ff;
  }
  .cl-action-btn.primary {
    background: #2563eb;
    color: #fff;
    border-color: #2563eb;
  }
  .cl-action-btn.primary:hover {
    background: #1d4ed8;
    color: #fff;
  }
  .cl-drawer-body {
    flex: 1;
    overflow-y: auto;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .cl-thumb-wrap {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px;
    background: #f8fafc;
    border-radius: 10px;
    border: 1px solid #e2e8f0;
  }
  .cl-thumb {
    width: 64px;
    height: 64px;
    object-fit: contain;
    border-radius: 6px;
    background: #fff;
    border: 1px solid #e2e8f0;
    flex-shrink: 0;
  }
  .cl-summary {
    font-size: 12px;
    color: #334155;
    line-height: 1.5;
  }
  .cl-warn {
    padding: 8px 10px;
    border-radius: 8px;
    background: #fffbeb;
    border: 1px solid #fde68a;
    color: #92400e;
    font-size: 12px;
    line-height: 1.45;
  }
  .cl-block-card {
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid #e2e8f0;
    background: #fff;
    transition: border-color 0.15s ease;
  }
  .cl-block-card:hover {
    border-color: #93c5fd;
  }
  .cl-block-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 5px;
  }
  .cl-cat-tag {
    font-size: 11px;
    padding: 1px 6px;
    border-radius: 4px;
    background: #eff6ff;
    color: #1d4ed8;
    font-weight: 600;
  }
  .cl-copy-small {
    border: none;
    background: transparent;
    color: #64748b;
    font-size: 11px;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 4px;
  }
  .cl-copy-small:hover {
    background: #f1f5f9;
    color: #2563eb;
  }
  .cl-translated {
    font-size: 13.5px;
    font-weight: 600;
    color: #0f172a;
    line-height: 1.5;
    margin-bottom: 4px;
    word-break: break-word;
  }
  .cl-original {
    font-size: 12px;
    color: #64748b;
    line-height: 1.45;
    word-break: break-word;
  }
  .cl-loading-box {
    padding: 36px 16px;
    text-align: center;
    color: #475569;
    font-size: 13px;
  }

  .cl-sel-trigger {
    position: fixed;
    z-index: 2147483646;
    display: none;
    padding: 4px 9px;
    border-radius: 999px;
    border: none;
    background: #2563eb;
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(37, 99, 235, 0.4);
  }
  .cl-sel-card {
    position: fixed;
    z-index: 2147483647;
    display: none;
    width: 320px;
    max-width: calc(100vw - 24px);
    padding: 12px 14px;
    border-radius: 12px;
    background: #ffffff;
    color: #0f172a;
    border: 1px solid #cbd5e1;
    box-shadow: 0 14px 36px rgba(15, 23, 42, 0.22);
  }
  .cl-sel-card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
    font-size: 12px;
    font-weight: 700;
    color: #1d4ed8;
  }
  .cl-sel-card-body {
    font-size: 13.5px;
    line-height: 1.55;
    color: #0f172a;
    margin-bottom: 8px;
    word-break: break-word;
  }
  .cl-sel-card-orig {
    font-size: 11.5px;
    color: #64748b;
    border-top: 1px solid #f1f5f9;
    padding-top: 6px;
    margin-bottom: 8px;
    max-height: 70px;
    overflow-y: auto;
  }
`;

export class CrossLensUI {
  private host: HTMLDivElement;
  private shadow: ShadowRoot;
  private toastEl: HTMLDivElement;
  private toastTimer: number | null = null;

  private hoverBtn: HTMLButtonElement;
  private hoveredImg: HTMLImageElement | null = null;
  private hideHoverTimer: number | null = null;

  private drawerEl: HTMLDivElement;
  private drawerBody: HTMLDivElement;
  private drawerBadge: HTMLSpanElement;
  private activeDrawerImg: HTMLImageElement | null = null;
  private activeDrawerUrl = '';
  private activeDrawerResult: ImageTranslationResult | null = null;

  private selTrigger: HTMLButtonElement;
  private selCard: HTMLDivElement;
  private selectedText = '';

  private overlays = new Map<HTMLImageElement, TrackedImageOverlay>();
  private settings: ExtensionSettings;
  private rafScheduled = false;

  constructor(settings: ExtensionSettings) {
    this.settings = settings;

    this.host = document.createElement('div');
    this.host.id = 'crosslens-shadow-host';
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = SHADOW_STYLES;
    this.shadow.appendChild(styleEl);

    // Toast
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'cl-toast';
    this.shadow.appendChild(this.toastEl);

    // Hover button for images
    this.hoverBtn = document.createElement('button');
    this.hoverBtn.className = 'cl-hover-btn';
    this.hoverBtn.type = 'button';
    this.hoverBtn.textContent = '译图';
    this.hoverBtn.addEventListener('mouseenter', () => {
      if (this.hideHoverTimer) {
        window.clearTimeout(this.hideHoverTimer);
        this.hideHoverTimer = null;
      }
    });
    this.hoverBtn.addEventListener('mouseleave', () => {
      this.scheduleHideHoverBtn();
    });
    this.hoverBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.hoveredImg) {
        void this.translateImageElement(this.hoveredImg);
      }
    });
    this.shadow.appendChild(this.hoverBtn);

    // Image Result Drawer
    this.drawerEl = document.createElement('div');
    this.drawerEl.className = 'cl-drawer';
    this.drawerEl.innerHTML = `
      <div class="cl-drawer-header">
        <div class="cl-drawer-title">
          <span>微光跨店助手 · 识图翻译</span>
          <span class="cl-badge" id="cl-engine-badge">OCR</span>
        </div>
        <button class="cl-close-btn" id="cl-drawer-close" title="关闭">×</button>
      </div>
      <div class="cl-drawer-actions">
        <button class="cl-action-btn primary" id="cl-copy-trans">复制全部译文</button>
        <button class="cl-action-btn" id="cl-copy-bi">复制对照</button>
        <button class="cl-action-btn" id="cl-switch-engine">换引擎重译</button>
        <button class="cl-action-btn" id="cl-retry-btn">刷新识别</button>
      </div>
      <div class="cl-drawer-body" id="cl-drawer-body"></div>
    `;
    this.shadow.appendChild(this.drawerEl);
    this.drawerBody = this.drawerEl.querySelector('#cl-drawer-body') as HTMLDivElement;
    this.drawerBadge = this.drawerEl.querySelector('#cl-engine-badge') as HTMLSpanElement;

    this.drawerEl.querySelector('#cl-drawer-close')?.addEventListener('click', () => {
      this.drawerEl.classList.remove('open');
    });
    this.drawerEl.querySelector('#cl-copy-trans')?.addEventListener('click', () => {
      if (!this.activeDrawerResult) return;
      const text = this.activeDrawerResult.blocks.map((b) => b.translated).join('\n');
      void this.copyToClipboard(text, '已复制全部译文');
    });
    this.drawerEl.querySelector('#cl-copy-bi')?.addEventListener('click', () => {
      if (!this.activeDrawerResult) return;
      const text = this.activeDrawerResult.blocks
        .map((b) => `${b.original}\n→ ${b.translated}`)
        .join('\n\n');
      void this.copyToClipboard(text, '已复制原文与译文对照');
    });
    this.drawerEl.querySelector('#cl-retry-btn')?.addEventListener('click', () => {
      if (this.activeDrawerImg) {
        void this.translateImageElement(this.activeDrawerImg, { forceRefresh: true });
      } else if (this.activeDrawerUrl) {
        void this.translateImageByUrl(this.activeDrawerUrl, { forceRefresh: true });
      }
    });
    this.drawerEl.querySelector('#cl-switch-engine')?.addEventListener('click', () => {
      const current = this.activeDrawerResult?.engine ?? this.settings.imageEngine;
      const nextEngine: ImageEngine = current === 'ocr-space' ? 'baidu-pic' : 'ocr-space';
      if (this.activeDrawerImg) {
        void this.translateImageElement(this.activeDrawerImg, {
          engine: nextEngine,
          forceRefresh: true,
        });
      } else if (this.activeDrawerUrl) {
        void this.translateImageByUrl(this.activeDrawerUrl, {
          engine: nextEngine,
          forceRefresh: true,
        });
      }
    });

    // Selection Trigger & Card
    this.selTrigger = document.createElement('button');
    this.selTrigger.className = 'cl-sel-trigger';
    this.selTrigger.type = 'button';
    this.selTrigger.textContent = '译';
    this.selTrigger.addEventListener('mousedown', (e) => e.preventDefault());
    this.selTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.selectedText) {
        const rect = this.selTrigger.getBoundingClientRect();
        void this.translateSelection(this.selectedText, rect.left, rect.bottom + 8);
      }
    });
    this.shadow.appendChild(this.selTrigger);

    this.selCard = document.createElement('div');
    this.selCard.className = 'cl-sel-card';
    this.shadow.appendChild(this.selCard);

    document.documentElement.appendChild(this.host);
    this.bindGlobalEvents();
  }

  public updateSettings(settings: ExtensionSettings): void {
    this.settings = settings;
    if (!settings.showImageHoverButton) {
      this.hoverBtn.style.display = 'none';
    }
  }

  public getTranslatedImageCount(): number {
    return this.overlays.size;
  }

  public showToast(message: string, isError = false): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle('error', isError);
    this.toastEl.classList.add('show');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, isError ? 4500 : 2800);
  }

  private async copyToClipboard(text: string, successMsg: string): Promise<void> {
    if (!text.trim()) {
      this.showToast('没有可复制的文字', true);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      this.showToast(successMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      this.showToast(successMsg);
    }
  }

  private bindGlobalEvents(): void {
    // Detect hovering over product images
    document.addEventListener(
      'mouseover',
      (e) => {
        if (!this.settings.showImageHoverButton) return;
        const target = e.target as HTMLElement | null;
        if (!target) return;
        const img = target.tagName === 'IMG' ? (target as HTMLImageElement) : null;
        if (!img) return;

        const rect = img.getBoundingClientRect();
        const minSize = this.settings.minImageSize || 120;
        if (rect.width < minSize || rect.height < minSize) return;
        if (!getBestImageUrl(img)) return;

        if (this.hideHoverTimer) {
          window.clearTimeout(this.hideHoverTimer);
          this.hideHoverTimer = null;
        }
        this.hoveredImg = img;
        this.positionHoverBtn(rect);
      },
      true
    );

    document.addEventListener(
      'mouseout',
      (e) => {
        if (!this.hoveredImg) return;
        if (e.target === this.hoveredImg) {
          this.scheduleHideHoverBtn();
        }
      },
      true
    );

    // Selection translation button
    document.addEventListener('mouseup', (e) => {
      const path = e.composedPath();
      if (path.includes(this.host)) return;

      this.selCard.style.display = 'none';
      if (!this.settings.showSelectionButton) {
        this.selTrigger.style.display = 'none';
        return;
      }

      window.setTimeout(() => {
        const sel = window.getSelection();
        const text = sel?.toString().trim() ?? '';
        if (!text || text.length > 2000) {
          this.selTrigger.style.display = 'none';
          return;
        }
        this.selectedText = text;
        const x = Math.min(window.innerWidth - 54, Math.max(8, e.clientX + 8));
        const y = Math.min(window.innerHeight - 36, Math.max(8, e.clientY + 10));
        this.selTrigger.style.left = `${x}px`;
        this.selTrigger.style.top = `${y}px`;
        this.selTrigger.style.display = 'block';
      }, 20);
    });

    document.addEventListener('mousedown', (e) => {
      const path = e.composedPath();
      if (!path.includes(this.host)) {
        this.selTrigger.style.display = 'none';
        this.selCard.style.display = 'none';
      }
    });

    // Reposition overlays on scroll/resize
    const scheduleSync = () => {
      if (this.rafScheduled) return;
      this.rafScheduled = true;
      window.requestAnimationFrame(() => {
        this.rafScheduled = false;
        this.syncOverlayPositions();
        if (this.hoveredImg && this.hoverBtn.style.display === 'flex') {
          const rect = this.hoveredImg.getBoundingClientRect();
          if (rect.width === 0 || rect.bottom < 0 || rect.top > window.innerHeight) {
            this.hoverBtn.style.display = 'none';
          } else {
            this.positionHoverBtn(rect);
          }
        }
      });
    };

    window.addEventListener('scroll', scheduleSync, true);
    window.addEventListener('resize', scheduleSync, true);
  }

  private positionHoverBtn(rect: DOMRect): void {
    const left = Math.min(window.innerWidth - 68, Math.max(8, rect.right - 64));
    const top = Math.min(window.innerHeight - 34, Math.max(8, rect.top + 8));
    this.hoverBtn.style.left = `${left}px`;
    this.hoverBtn.style.top = `${top}px`;
    this.hoverBtn.style.display = 'flex';
  }

  private scheduleHideHoverBtn(): void {
    if (this.hideHoverTimer) window.clearTimeout(this.hideHoverTimer);
    this.hideHoverTimer = window.setTimeout(() => {
      this.hoverBtn.style.display = 'none';
    }, 260);
  }

  public async translateSelection(text: string, x?: number, y?: number): Promise<void> {
    this.selTrigger.style.display = 'none';
    const posX = Math.min(window.innerWidth - 336, Math.max(12, x ?? window.innerWidth / 2 - 160));
    const posY = Math.min(window.innerHeight - 180, Math.max(12, y ?? 90));

    this.selCard.style.left = `${posX}px`;
    this.selCard.style.top = `${posY}px`;
    this.selCard.style.display = 'block';
    this.selCard.innerHTML = `
      <div class="cl-sel-card-head">
        <span>微光跨店助手 · 划词翻译</span>
        <button class="cl-copy-small" id="cl-sel-close">关闭</button>
      </div>
      <div class="cl-sel-card-body">正在翻译...</div>
    `;
    this.selCard.querySelector('#cl-sel-close')?.addEventListener('click', () => {
      this.selCard.style.display = 'none';
    });

    let translated = '';
    try {
      if (this.settings.textEngine === 'chrome-local') {
        const [localOut] = await translateTextsChromeLocal(
          [text],
          this.settings.sourceLang,
          this.settings.targetLang,
          (pct) => this.showToast(`Chrome 正在下载本地离线语言包 (${pct}%)...`)
        );
        translated = localOut || text;
      } else {
        const resp = (await chrome.runtime.sendMessage({
          type: 'TRANSLATE_TEXTS',
          texts: [text],
        } satisfies RuntimeMessage)) as RuntimeResponse<string[]>;

        if (!resp?.ok || !resp.data?.[0]) {
          this.selCard.querySelector('.cl-sel-card-body')!.textContent =
            `翻译失败：${resp?.error || '未知错误'}`;
          return;
        }
        translated = resp.data[0];
      }
    } catch (err) {
      this.selCard.querySelector('.cl-sel-card-body')!.textContent =
        `翻译失败：${err instanceof Error ? err.message : String(err)}`;
      return;
    }
    this.selCard.innerHTML = `
      <div class="cl-sel-card-head">
        <span>微光跨店助手 · 划词翻译</span>
        <div>
          <button class="cl-copy-small" id="cl-sel-copy">复制译文</button>
          <button class="cl-copy-small" id="cl-sel-close">关闭</button>
        </div>
      </div>
      <div class="cl-sel-card-body"></div>
      <div class="cl-sel-card-orig"></div>
    `;
    this.selCard.querySelector('.cl-sel-card-body')!.textContent = translated;
    this.selCard.querySelector('.cl-sel-card-orig')!.textContent = text;
    this.selCard.querySelector('#cl-sel-close')?.addEventListener('click', () => {
      this.selCard.style.display = 'none';
    });
    this.selCard.querySelector('#cl-sel-copy')?.addEventListener('click', () => {
      void this.copyToClipboard(translated, '已复制划词译文');
    });
  }

  public async translateImageByUrl(
    imageUrl: string,
    opts?: { engine?: ImageEngine; forceRefresh?: boolean }
  ): Promise<void> {
    const matchingImg = Array.from(document.images).find(
      (img) => getBestImageUrl(img) === imageUrl || img.src === imageUrl
    );
    if (matchingImg) {
      await this.translateImageElement(matchingImg, opts);
      return;
    }

    this.activeDrawerImg = null;
    this.activeDrawerUrl = imageUrl;
    this.openDrawerLoading(imageUrl, opts?.engine ?? this.settings.imageEngine);

    try {
      const prepared = await prepareImageForTranslation(null, imageUrl);
      const resp = (await chrome.runtime.sendMessage({
        type: 'TRANSLATE_IMAGE',
        imageUrl,
        imageDataUrl: prepared.dataUrl,
        naturalWidth: prepared.width,
        naturalHeight: prepared.height,
        engine: opts?.engine,
        forceRefresh: opts?.forceRefresh,
      } satisfies RuntimeMessage)) as RuntimeResponse<ImageTranslationResult>;

      if (!resp?.ok || !resp.data) {
        throw new Error(resp?.error || '图片识别翻译失败');
      }
      const finalized = await this.finalizeLocalImageTranslation(resp.data);
      this.activeDrawerResult = finalized;
      this.renderDrawerResult(finalized, prepared.dataUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.renderDrawerError(msg);
      this.showToast(msg, true);
    }
  }

  public async translateImageElement(
    img: HTMLImageElement,
    opts?: { engine?: ImageEngine; forceRefresh?: boolean; openPanel?: boolean }
  ): Promise<void> {
    const imageUrl = getBestImageUrl(img);
    if (!imageUrl) {
      this.showToast('未检测到有效图片地址', true);
      return;
    }

    const shouldOpenPanel =
      opts?.openPanel ??
      (this.settings.imageDisplayMode === 'panel' || this.settings.imageDisplayMode === 'both');

    this.activeDrawerImg = img;
    this.activeDrawerUrl = imageUrl;

    if (shouldOpenPanel) {
      this.openDrawerLoading(imageUrl, opts?.engine ?? this.settings.imageEngine);
    } else {
      this.showToast('微光跨店助手：正在识别并翻译图片...');
    }

    try {
      const prepared = await prepareImageForTranslation(img, imageUrl);
      const resp = (await chrome.runtime.sendMessage({
        type: 'TRANSLATE_IMAGE',
        imageUrl,
        imageDataUrl: prepared.dataUrl,
        naturalWidth: prepared.width,
        naturalHeight: prepared.height,
        engine: opts?.engine,
        forceRefresh: opts?.forceRefresh,
      } satisfies RuntimeMessage)) as RuntimeResponse<ImageTranslationResult>;

      if (!resp?.ok || !resp.data) {
        throw new Error(resp?.error || '图片识别翻译失败');
      }

      const result = await this.finalizeLocalImageTranslation(resp.data);
      this.activeDrawerResult = result;

      if (shouldOpenPanel) {
        this.renderDrawerResult(result, prepared.dataUrl);
      }

      const shouldShowOverlay =
        this.settings.imageDisplayMode === 'overlay' || this.settings.imageDisplayMode === 'both';

      if (
        shouldShowOverlay &&
        (result.translatedImageDataUrl || result.blocks.some((b) => b.bbox))
      ) {
        this.attachImageOverlay(img, result);
      }

      if (result.blocks.length > 0) {
        this.showToast(`图片识别完成：提取并翻译 ${result.blocks.length} 条文案`);
      } else {
        this.showToast(result.warning || '未在图片中识别到文字');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (shouldOpenPanel) {
        this.renderDrawerError(msg);
      }
      this.showToast(`识图失败：${msg}`, true);
    }
  }

  public async translateVisibleImages(): Promise<void> {
    const minSize = this.settings.minImageSize || 120;
    const vh = window.innerHeight || 800;

    const candidates = Array.from(document.images).filter((img) => {
      if (!img.complete || img.naturalWidth === 0) return false;
      const rect = img.getBoundingClientRect();
      if (rect.width < minSize || rect.height < minSize) return false;
      if (rect.bottom < 0 || rect.top > vh) return false;
      return Boolean(getBestImageUrl(img));
    });

    if (candidates.length === 0) {
      this.showToast('当前可视区域内未找到符合尺寸的商品图片');
      return;
    }

    const limit = Math.min(candidates.length, 6);
    this.showToast(`开始批量识别当前屏幕 ${limit} 张商品图...`);

    let done = 0;
    for (let i = 0; i < limit; i++) {
      try {
        await this.translateImageElement(candidates[i], {
          openPanel: i === 0 && this.settings.imageDisplayMode === 'panel',
        });
        done++;
      } catch {
        // continue with next image
      }
    }
    this.showToast(`批量识图完成：已处理 ${done}/${limit} 张图片`);
  }

  private attachImageOverlay(img: HTMLImageElement, result: ImageTranslationResult): void {
    const existing = this.overlays.get(img);
    if (existing) {
      existing.container.remove();
      this.overlays.delete(img);
    }

    const container = document.createElement('div');
    container.className = 'cl-overlay-wrap';

    const toolbar = document.createElement('div');
    toolbar.className = 'cl-overlay-toolbar';

    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'cl-mini-btn';
    toggleBtn.textContent = result.translatedImageDataUrl ? '查看原图' : '隐藏译文';

    const panelBtn = document.createElement('button');
    panelBtn.className = 'cl-mini-btn';
    panelBtn.textContent = '对照清单';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'cl-mini-btn';
    closeBtn.textContent = '×';

    toolbar.append(toggleBtn, panelBtn, closeBtn);
    container.appendChild(toolbar);

    const labelsLayer = document.createElement('div');
    labelsLayer.style.position = 'absolute';
    labelsLayer.style.inset = '0';

    if (result.translatedImageDataUrl) {
      const pasted = document.createElement('img');
      pasted.src = result.translatedImageDataUrl;
      pasted.alt = 'Translated product image';
      pasted.style.width = '100%';
      pasted.style.height = '100%';
      pasted.style.objectFit = 'contain';
      pasted.style.display = 'block';
      pasted.style.pointerEvents = 'none';
      labelsLayer.appendChild(pasted);
    } else {
      for (const block of result.blocks) {
        if (!block.bbox) continue;
        const label = document.createElement('div');
        label.className = 'cl-bbox-label';
        label.style.left = `${(block.bbox.x * 100).toFixed(2)}%`;
        label.style.top = `${(block.bbox.y * 100).toFixed(2)}%`;
        label.style.minWidth = `${Math.max(8, block.bbox.w * 100).toFixed(2)}%`;
        label.style.maxWidth = `${Math.min(96, Math.max(24, block.bbox.w * 100 + 14)).toFixed(2)}%`;
        label.style.minHeight = `${Math.max(4, block.bbox.h * 100).toFixed(2)}%`;
        label.textContent = block.translated;
        label.title = `原文：${block.original}\n点击复制译文`;
        label.addEventListener('click', (e) => {
          e.stopPropagation();
          void this.copyToClipboard(block.translated, '已复制该条译文');
        });
        labelsLayer.appendChild(label);
      }
    }

    container.appendChild(labelsLayer);
    this.shadow.appendChild(container);

    const tracked: TrackedImageOverlay = {
      img,
      result,
      container,
      visible: true,
    };
    this.overlays.set(img, tracked);

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tracked.visible = !tracked.visible;
      labelsLayer.style.display = tracked.visible ? 'block' : 'none';
      toggleBtn.textContent = result.translatedImageDataUrl
        ? tracked.visible
          ? '查看原图'
          : '显示译图'
        : tracked.visible
          ? '隐藏译文'
          : '显示译文';
    });

    panelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.activeDrawerImg = img;
      this.activeDrawerUrl = getBestImageUrl(img);
      this.activeDrawerResult = result;
      this.drawerEl.classList.add('open');
      this.renderDrawerResult(result, this.activeDrawerUrl);
    });

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      container.remove();
      this.overlays.delete(img);
    });

    this.syncOverlayPositions();
  }

  private syncOverlayPositions(): void {
    for (const [img, item] of this.overlays.entries()) {
      if (!img.isConnected) {
        item.container.remove();
        this.overlays.delete(img);
        continue;
      }
      const rect = img.getBoundingClientRect();
      const outOfView =
        rect.width < 20 ||
        rect.height < 20 ||
        rect.bottom < 0 ||
        rect.top > window.innerHeight ||
        rect.right < 0 ||
        rect.left > window.innerWidth;

      if (outOfView) {
        item.container.style.display = 'none';
      } else {
        item.container.style.display = 'block';
        item.container.style.left = `${rect.left}px`;
        item.container.style.top = `${rect.top}px`;
        item.container.style.width = `${rect.width}px`;
        item.container.style.height = `${rect.height}px`;
      }
    }
  }

  private formatEngineLabel(engine: ImageEngine): string {
    return engine === 'baidu-pic' ? '百度图片翻译' : 'OCR.space';
  }

  private openDrawerLoading(imageUrl: string, engine: ImageEngine): void {
    this.drawerBadge.textContent = this.formatEngineLabel(engine);
    this.drawerEl.classList.add('open');
    const detail =
      engine === 'baidu-pic'
        ? '百度图片翻译（自动识字 + 重绘译图）'
        : 'OCR.space 识字 + 翻译';
    this.drawerBody.innerHTML = `
      <div class="cl-thumb-wrap">
        <img class="cl-thumb" src="${imageUrl.replace(/"/g, '&quot;')}" alt="" />
        <div class="cl-summary">正在提取图片并识别翻译中，请稍候...</div>
      </div>
      <div class="cl-loading-box">正在调用 ${detail}...</div>
    `;
  }

  private renderDrawerError(errorMsg: string): void {
    this.drawerBody.innerHTML = `
      <div class="cl-warn" style="background:#fef2f2;border-color:#fecaca;color:#991b1b;">
        <strong>识别失败</strong><br/>
        ${this.escapeHtml(errorMsg)}
      </div>
      <div class="cl-summary" style="padding:4px 2px;">
        排查建议：<br/>
        1. 若使用百度图片翻译，请检查插件设置页的 APP ID / 密钥，并确认百度控制台已开通「图片翻译」服务。<br/>
        2. 若使用 OCR.space 识别中文/日文图，请在设置页将 OCR 语言切换为对应语种，或点上方「换引擎重译」。
      </div>
    `;
  }

  private renderDrawerResult(result: ImageTranslationResult, previewUrl: string): void {
    this.drawerBadge.textContent =
      this.formatEngineLabel(result.engine) + (result.fromCache ? ' · 缓存' : '');

    this.drawerBody.innerHTML = '';

    // Preview + Summary
    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'cl-thumb-wrap';
    const thumb = document.createElement('img');
    thumb.className = 'cl-thumb';
    thumb.src = result.translatedImageDataUrl || previewUrl;
    const summaryEl = document.createElement('div');
    summaryEl.className = 'cl-summary';
    summaryEl.textContent =
      result.summary ||
      `共识别到 ${result.blocks.length} 条图片文案，点击任意卡片可复制译文。`;
    thumbWrap.append(thumb, summaryEl);
    this.drawerBody.appendChild(thumbWrap);

    if (result.translatedImageDataUrl) {
      const pastedBox = document.createElement('div');
      pastedBox.className = 'cl-block-card';
      pastedBox.style.textAlign = 'center';

      const pastedImg = document.createElement('img');
      pastedImg.src = result.translatedImageDataUrl;
      pastedImg.alt = '重绘译后图片';
      pastedImg.style.maxWidth = '100%';
      pastedImg.style.maxHeight = '240px';
      pastedImg.style.borderRadius = '8px';
      pastedImg.style.display = 'block';
      pastedImg.style.margin = '0 auto 8px';

      const dlBtn = document.createElement('button');
      dlBtn.className = 'cl-action-btn primary';
      dlBtn.textContent = '下载译后重绘图片';
      dlBtn.addEventListener('click', () => {
        const a = document.createElement('a');
        a.href = result.translatedImageDataUrl!;
        a.download = `weiguang-translated-${Date.now()}.jpg`;
        a.click();
      });

      pastedBox.append(pastedImg, dlBtn);
      this.drawerBody.appendChild(pastedBox);
    }

    if (result.warning) {
      const warn = document.createElement('div');
      warn.className = 'cl-warn';
      warn.textContent = result.warning;
      this.drawerBody.appendChild(warn);
    }

    if (result.blocks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cl-loading-box';
      empty.textContent = '未检测到可读文字，可尝试点击上方「换引擎重译」。';
      this.drawerBody.appendChild(empty);
      return;
    }

    result.blocks.forEach((block, idx) => {
      const card = document.createElement('div');
      card.className = 'cl-block-card';

      const meta = document.createElement('div');
      meta.className = 'cl-block-meta';

      const tag = document.createElement('span');
      tag.className = 'cl-cat-tag';
      tag.textContent = block.category || `文案 #${idx + 1}`;

      const copyBtn = document.createElement('button');
      copyBtn.className = 'cl-copy-small';
      copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', () => {
        void this.copyToClipboard(block.translated, '已复制该条译文');
      });

      meta.append(tag, copyBtn);

      const trans = document.createElement('div');
      trans.className = 'cl-translated';
      trans.textContent = block.translated;

      const orig = document.createElement('div');
      orig.className = 'cl-original';
      orig.textContent = block.original;

      card.append(meta, trans, orig);
      this.drawerBody.appendChild(card);
    });
  }

  private async finalizeLocalImageTranslation(
    result: ImageTranslationResult
  ): Promise<ImageTranslationResult> {
    if (!result.pendingLocalTranslate || result.blocks.length === 0) {
      return result;
    }
    const originals = result.blocks.map((b) => b.original);
    const translated = await translateTextsChromeLocal(
      originals,
      'auto',
      this.settings.targetLang,
      (pct) => this.showToast(`Chrome 正在下载本地离线语言包 (${pct}%)...`)
    );
    return {
      ...result,
      pendingLocalTranslate: false,
      blocks: result.blocks.map((b, i) => ({
        ...b,
        translated: translated[i] ?? b.original,
      })),
    };
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
