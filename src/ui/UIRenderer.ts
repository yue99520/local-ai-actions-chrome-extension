import { IUIRenderer, ActionResult, ActionContext } from '../types';

export class UIRenderer implements IUIRenderer {
  private container: HTMLElement | null = null;
  private readonly containerId = 'local-ai-actions-container';

  showResult(result: ActionResult, context: ActionContext): void {
    this.createContainer(context);
    
    if (result.success) {
      this.renderSuccess(result.data);
    } else {
      this.renderError(result.error || 'Unknown error');
    }
  }

  showError(error: string, context?: ActionContext): void {
    this.createContainer(context);
    this.renderError(error);
  }

  showLoading(actionName: string, textPreview: string, context: ActionContext): void {
    this.createContainer(context);
    this.renderLoading(actionName, textPreview);
  }

  hide(): void {
    if (this.container) {
      this.container.remove();
      this.container = null;
    }
  }

  private createContainer(context?: ActionContext): void {
    this.hide();
    
    this.container = document.createElement('div');
    this.container.id = this.containerId;
    this.container.className = 'local-ai-actions-popup';
    
    if (context) {
      this.positionContainer(context.selection.rect);
    }
    
    document.body.appendChild(this.container);
  }

  private positionContainer(rect: DOMRect): void {
    if (!this.container) return;

    const scrollX = window.pageXOffset;
    const scrollY = window.pageYOffset;
    
    this.container.style.position = 'absolute';
    this.container.style.left = `${rect.left + scrollX}px`;
    this.container.style.top = `${rect.bottom + scrollY + 5}px`;
    this.container.style.zIndex = '10000';
  }

  private renderSuccess(data: any): void {
    if (!this.container) return;

    const title = this.getResultTitle(data);
    const content = this.formatData(data);

    this.container.innerHTML = `
      <div class="result-content success">
        <div class="result-header">
          <span class="result-title">${title}</span>
          <button class="close-btn" onclick="this.closest('.local-ai-actions-popup').remove()">×</button>
        </div>
        <div class="result-body">
          ${content}
        </div>
      </div>
    `;
  }

  private renderError(error: string): void {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="result-content error">
        <div class="result-header">
          <span class="result-title">Error</span>
          <button class="close-btn" onclick="this.closest('.local-ai-actions-popup').remove()">×</button>
        </div>
        <div class="result-body">
          ${error}
        </div>
      </div>
    `;
  }

  private renderLoading(actionName: string, textPreview?: string): void {
    if (!this.container) return;

    const previewHtml = textPreview ? `
      <div class="loading-preview">
        <div class="preview-label">Selected text:</div>
        <div class="preview-text">"${textPreview}"</div>
      </div>
    ` : '';

    this.container.innerHTML = `
      <div class="result-content loading">
        <div class="result-header">
          <span class="result-title">${actionName}</span>
        </div>
        <div class="result-body">
          <div class="loading-content">
            <div class="loading-spinner"></div>
            <div class="loading-text">Processing with AI...</div>
          </div>
          ${previewHtml}
        </div>
      </div>
    `;
  }

  private getResultTitle(data: any): string {
    if (data.translatedText) return 'Translation';
    if (data.summary) return 'Summary';
    if (data.explanation) return 'Explanation';
    return 'Result';
  }

  private formatData(data: any): string {
    // Handle translation results
    if (data.translatedText) {
      return `
        <div class="translation-result">
          <div class="result-text">${this.formatText(data.translatedText)}</div>
          ${data.targetLanguage ? `<div class="result-meta">Translated to: ${data.targetLanguage}</div>` : ''}
        </div>
      `;
    }
    
    // Handle summary results
    if (data.summary) {
      const wordCount = data.wordCount ? 
        `<div class="result-meta">Original: ${data.wordCount.original} words → Summary: ${data.wordCount.summary} words</div>` : '';
      
      return `
        <div class="summary-result">
          <div class="result-text">${this.formatText(data.summary)}</div>
          ${wordCount}
        </div>
      `;
    }
    
    // Handle explanation results
    if (data.explanation) {
      return `
        <div class="explanation-result">
          <div class="result-text">${this.formatText(data.explanation)}</div>
        </div>
      `;
    }
    
    // Handle simple string responses
    if (typeof data === 'string') {
      return `<div class="result-text">${this.formatText(data)}</div>`;
    }
    
    // Fallback for other data types
    return `<div class="result-text">${this.formatText(String(data))}</div>`;
  }

  private formatText(text: string): string {
    // Convert line breaks to HTML
    let formatted = text.replace(/\n/g, '<br>');
    
    // Convert bullet points to HTML lists
    if (formatted.includes('•') || formatted.includes('-')) {
      const lines = formatted.split('<br>');
      let inList = false;
      const processedLines: string[] = [];
      
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('•') || trimmed.startsWith('-')) {
          if (!inList) {
            processedLines.push('<ul>');
            inList = true;
          }
          const content = trimmed.replace(/^[•-]\s*/, '');
          processedLines.push(`<li>${content}</li>`);
        } else {
          if (inList) {
            processedLines.push('</ul>');
            inList = false;
          }
          if (trimmed) {
            processedLines.push(trimmed);
          }
        }
      }
      
      if (inList) {
        processedLines.push('</ul>');
      }
      
      formatted = processedLines.join('');
    }
    
    return formatted;
  }
}