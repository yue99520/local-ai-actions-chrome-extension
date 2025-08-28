interface ContextMenuConfig {
  id: string;
  title: string;
  contexts: chrome.contextMenus.ContextType[];
}

class BackgroundScript {
  private apiBaseUrl: string = '';
  
  private readonly contextMenus: ContextMenuConfig[] = [
    {
      id: 'translate',
      title: 'Translate with Local AI',
      contexts: ['selection']
    },
    {
      id: 'summarize',
      title: 'Summarize with Local AI',
      contexts: ['selection']
    },
    {
      id: 'explain',
      title: 'Explain with Local AI',
      contexts: ['selection']
    }
  ];

  constructor() {
    this.init();
  }

  private async init(): Promise<void> {
    // Load settings and set API base URL
    await this.loadApiSettings();
    
    // Setup context menus on install
    chrome.runtime.onInstalled.addListener(() => {
      this.createContextMenus();
    });

    // Handle context menu clicks
    chrome.contextMenus.onClicked.addListener((info, tab) => {
      this.handleContextMenuClick(info, tab);
    });

    // Handle messages from content scripts
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
      return true;
    });

    console.log('Background script initialized');
  }

  private createContextMenus(): void {
    // Remove existing menus
    chrome.contextMenus.removeAll(() => {
      // Create new menus
      this.contextMenus.forEach(menu => {
        chrome.contextMenus.create({
          id: menu.id,
          title: menu.title,
          contexts: menu.contexts
        });
      });
    });
  }

  private async handleContextMenuClick(
    info: chrome.contextMenus.OnClickData, 
    tab?: chrome.tabs.Tab
  ): Promise<void> {
    if (!tab?.id || !info.selectionText) {
      return;
    }

    try {
      // Send message to content script to execute action
      await chrome.tabs.sendMessage(tab.id, {
        type: 'EXECUTE_ACTION',
        actionId: info.menuItemId,
        selectionText: info.selectionText
      });
    } catch (error) {
      console.error('Failed to execute action:', error);
      
      // Try to inject content script if it's not loaded
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js']
        });
        
        // Retry the action
        setTimeout(async () => {
          try {
            await chrome.tabs.sendMessage(tab.id!, {
              type: 'EXECUTE_ACTION',
              actionId: info.menuItemId,
              selectionText: info.selectionText
            });
          } catch (retryError) {
            console.error('Retry failed:', retryError);
          }
        }, 500);
      } catch (injectError) {
        console.error('Failed to inject content script:', injectError);
      }
    }
  }

  private async handleMessage(
    message: any, 
    _sender: chrome.runtime.MessageSender, 
    sendResponse: (response: any) => void
  ): Promise<void> {
    try {
      switch (message.type) {
        case 'GET_SETTINGS':
          const settings = await this.getSettings();
          sendResponse({ success: true, data: settings });
          break;

        case 'SAVE_SETTINGS':
          await this.saveSettings(message.settings);
          sendResponse({ success: true });
          break;

        case 'CHECK_API_STATUS':
          const status = await this.checkApiStatus(message.apiUrl);
          sendResponse({ success: true, data: status });
          break;

        case 'API_REQUEST':
          const apiResult = await this.handleApiRequest(message.endpoint, message.data);
          sendResponse(apiResult);
          break;

        case 'CHECK_API_AVAILABILITY':
          const available = await this.checkApiStatus(this.apiBaseUrl);
          sendResponse({ success: true, data: available });
          break;

        case 'SET_API_BASE_URL':
          this.apiBaseUrl = message.url;
          sendResponse({ success: true });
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

  private async getSettings(): Promise<any> {
    return new Promise((resolve) => {
      chrome.storage.local.get(['settings'], (result: any) => {
        resolve(result.settings || {
          apiUrl: 'http://localhost:11434',
          targetLanguage: 'zh-TW',
          model: 'llama3.2'
        });
      });
    });
  }

  private async loadApiSettings(): Promise<void> {
    try {
      const settings = await this.getSettings();
      this.apiBaseUrl = settings.apiUrl || 'http://localhost:11434';
      console.log('Loaded API settings:', { apiUrl: this.apiBaseUrl, model: settings.model });
    } catch (error) {
      console.error('Failed to load API settings:', error);
      this.apiBaseUrl = 'http://localhost:11434'; // fallback
    }
  }

  private async saveSettings(settings: any): Promise<void> {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set({ settings }, () => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          // Update API base URL when settings are saved
          if (settings.apiUrl) {
            this.apiBaseUrl = settings.apiUrl;
          }
          resolve();
        }
      });
    });
  }

  private async handleApiRequest(endpoint: string, data: any): Promise<any> {
    try {
      // Ensure we have the latest settings
      await this.loadApiSettings();
      
      const url = `${this.apiBaseUrl}${endpoint}`;
      console.log('Making API request:', { url, data });
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(data),
        mode: 'cors',
      });

      console.log('API response status:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('API error response:', errorText);
        throw new Error(`API request failed: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const result = await response.json();
      console.log('API request successful');
      return { success: true, data: result };
    } catch (error) {
      console.error('Background API request error:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  private async checkApiStatus(apiUrl: string): Promise<boolean> {
    try {
      const response = await fetch(`${apiUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000)
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

// Initialize background script
new BackgroundScript();