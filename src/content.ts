import { ActionController } from './core/ActionController';
import { TranslateAction } from './actions/TranslateAction';
import { SummarizeAction } from './actions/SummarizeAction';
import { ExplainAction } from './actions/ExplainAction';
import { ProxyApiService } from './services/ProxyApiService';

class ContentScript {
  private controller: ActionController;
  private isInitialized = false;

  constructor() {
    this.controller = new ActionController();
    this.init();
  }

  private async init(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Register default actions
      await this.registerDefaultActions();
      
      // Setup event listeners
      this.setupEventListeners();
      
      // Setup message listener for background script
      this.setupMessageListener();
      
      this.isInitialized = true;
      console.log('Local AI Quick Actions initialized');
    } catch (error) {
      console.error('Failed to initialize content script:', error);
    }
  }

  private async registerDefaultActions(): Promise<void> {
    // Create a proxy API service that communicates through background script
    const proxyApiService = new ProxyApiService();
    
    // Get settings
    const settings: any = await this.controller.getStorageService().get('settings') || {};
    settings.targetLanguage ? settings.targetLanguage : 'zh-TW';
    settings.model ? settings.model : 'qwen3';

    // Register translate action
    const translateAction = new TranslateAction(settings, proxyApiService);
    this.controller.registerAction(translateAction);

    // Register summarize action
    const summarizeAction = new SummarizeAction(settings, proxyApiService);
    this.controller.registerAction(summarizeAction);

    // Register explain action
    const explainAction = new ExplainAction(settings, proxyApiService);
    this.controller.registerAction(explainAction);
  }

  private setupEventListeners(): void {
    // Hide UI when clicking outside
    document.addEventListener('click', (event) => {
      const target = event.target as Element;
      if (!target.closest('#local-ai-actions-container')) {
        this.controller.hideUI();
      }
    });

    // Hide UI when pressing Escape
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.controller.hideUI();
      }
    });

    // Handle text selection
    document.addEventListener('mouseup', () => {
      setTimeout(() => this.handleTextSelection(), 100);
    });

    document.addEventListener('keyup', () => {
      setTimeout(() => this.handleTextSelection(), 100);
    });
  }

  private setupMessageListener(): void {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
      return true; // Keep message channel open for async response
    });
  }

  private async handleMessage(message: any, _sender: any, sendResponse: (response: any) => void): Promise<void> {
    try {
      switch (message.type) {
        case 'EXECUTE_ACTION':
          await this.controller.executeAction(message.actionId);
          sendResponse({ success: true });
          break;

        case 'GET_AVAILABLE_ACTIONS':
          const actions = this.controller.getAvailableActions().map(action => ({
            id: action.config.id,
            name: action.config.name,
            description: action.config.description,
            category: action.config.category,
            enabled: action.config.enabled
          }));
          sendResponse({ success: true, data: actions });
          break;

        case 'GET_SELECTION':
          const selection = this.getSelectionInfo();
          sendResponse({ success: true, data: selection });
          break;

        default:
          sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (error) {
      sendResponse({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  }

  private handleTextSelection(): void {
    const selection = window.getSelection();
    if (selection && selection.toString().trim()) {
      // Text is selected - could show quick action buttons here
      // For now, we'll just wait for context menu or keyboard shortcuts
    }
  }

  private getSelectionInfo(): any {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return null;
    }

    const text = selection.toString().trim();
    if (!text) {
      return null;
    }

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    return {
      text,
      hasSelection: true,
      length: text.length,
      rect: {
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        right: rect.right,
        width: rect.width,
        height: rect.height
      }
    };
  }
}

// Initialize content script
new ContentScript();