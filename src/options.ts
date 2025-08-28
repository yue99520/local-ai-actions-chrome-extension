interface Settings {
  apiUrl: string;
  model: string;
  targetLanguage: string;
}

class OptionsPage {
  private defaultSettings: Settings = {
    apiUrl: 'http://localhost:11434',
    model: 'llama3.2',
    targetLanguage: 'zh-TW'
  };

  constructor() {
    this.init();
  }

  private async init(): Promise<void> {
    await this.loadSettings();
    this.setupEventListeners();
    await this.loadActions();
  }

  private async loadSettings(): Promise<void> {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
      
      if (response.success) {
        const settings = response.data;
        this.populateForm(settings);
      } else {
        this.populateForm(this.defaultSettings);
      }
    } catch (error) {
      console.error('Failed to load settings:', error);
      this.populateForm(this.defaultSettings);
    }
  }

  private populateForm(settings: Settings): void {
    const apiUrlInput = document.getElementById('apiUrl') as HTMLInputElement;
    const modelInput = document.getElementById('model') as HTMLInputElement;
    const targetLanguageSelect = document.getElementById('targetLanguage') as HTMLSelectElement;

    if (apiUrlInput) apiUrlInput.value = settings.apiUrl;
    if (modelInput) modelInput.value = settings.model;
    if (targetLanguageSelect) targetLanguageSelect.value = settings.targetLanguage;
  }

  private setupEventListeners(): void {
    const saveButton = document.getElementById('saveSettings');
    const resetButton = document.getElementById('resetSettings');
    const testButton = document.getElementById('testConnection');
    const clearHistoryButton = document.getElementById('clearHistory');

    saveButton?.addEventListener('click', () => this.saveSettings());
    resetButton?.addEventListener('click', () => this.resetSettings());
    testButton?.addEventListener('click', () => this.testConnection());
    clearHistoryButton?.addEventListener('click', () => this.clearHistory());
  }

  private async saveSettings(): Promise<void> {
    const statusElement = document.getElementById('saveStatus');
    
    try {
      const settings = this.getFormData();
      
      const response = await chrome.runtime.sendMessage({
        type: 'SAVE_SETTINGS',
        settings
      });

      if (response.success) {
        this.showStatus(statusElement, 'Settings saved successfully!', 'success');
      } else {
        this.showStatus(statusElement, 'Failed to save settings', 'error');
      }
    } catch (error) {
      this.showStatus(statusElement, `Error: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
    }
  }

  private resetSettings(): void {
    this.populateForm(this.defaultSettings);
    const statusElement = document.getElementById('saveStatus');
    this.showStatus(statusElement, 'Settings reset to defaults', 'success');
  }

  private async testConnection(): Promise<void> {
    const statusElement = document.getElementById('connectionStatus');
    const apiUrlInput = document.getElementById('apiUrl') as HTMLInputElement;
    
    if (!apiUrlInput?.value) {
      this.showStatus(statusElement, 'Please enter API URL', 'error');
      return;
    }

    this.showStatus(statusElement, 'Testing connection...', 'loading');

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'CHECK_API_STATUS',
        apiUrl: apiUrlInput.value
      });

      if (response.success && response.data) {
        this.showStatus(statusElement, 'Connection successful!', 'success');
      } else {
        this.showStatus(statusElement, 'Connection failed', 'error');
      }
    } catch (error) {
      this.showStatus(statusElement, 'Connection test failed', 'error');
    }
  }

  private async clearHistory(): Promise<void> {
    if (!confirm('Are you sure you want to clear all history? This action cannot be undone.')) {
      return;
    }

    try {
      await chrome.storage.local.remove('action_history');
      alert('History cleared successfully!');
    } catch (error) {
      alert('Failed to clear history');
    }
  }

  private async loadActions(): Promise<void> {
    const actionsList = document.getElementById('actionsList');
    if (!actionsList) return;

    // For options page, we'll show static action list
    const staticActions = [
      {
        id: 'translate',
        name: 'Translate Text',
        description: 'Translate selected text using local AI',
        enabled: true
      },
      {
        id: 'summarize',
        name: 'Summarize Text',
        description: 'Generate a concise summary of the selected text',
        enabled: true
      },
      {
        id: 'explain',
        name: 'Explain Text',
        description: 'Explain complex text in simple terms',
        enabled: true
      }
    ];

    this.renderActions(staticActions);
  }

  private renderActions(actions: any[]): void {
    const actionsList = document.getElementById('actionsList');
    if (!actionsList) return;

    if (actions.length === 0) {
      actionsList.innerHTML = '<p class="empty-state">No actions configured</p>';
      return;
    }

    actionsList.innerHTML = actions.map(action => `
      <div class="action-item">
        <div class="action-info">
          <h4>${action.name}</h4>
          <p>${action.description}</p>
        </div>
        <div class="action-toggle">
          <input type="checkbox" id="action-${action.id}" ${action.enabled ? 'checked' : ''}>
          <label for="action-${action.id}">Enabled</label>
        </div>
      </div>
    `).join('');
  }

  private getFormData(): Settings {
    const apiUrlInput = document.getElementById('apiUrl') as HTMLInputElement;
    const modelInput = document.getElementById('model') as HTMLInputElement;
    const targetLanguageSelect = document.getElementById('targetLanguage') as HTMLSelectElement;

    return {
      apiUrl: apiUrlInput?.value || this.defaultSettings.apiUrl,
      model: modelInput?.value || this.defaultSettings.model,
      targetLanguage: targetLanguageSelect?.value || this.defaultSettings.targetLanguage
    };
  }

  private showStatus(element: HTMLElement | null, message: string, type: 'success' | 'error' | 'loading'): void {
    if (!element) return;

    element.textContent = message;
    element.className = `status ${type}`;

    if (type !== 'loading') {
      setTimeout(() => {
        element.textContent = '';
        element.className = 'status';
      }, 3000);
    }
  }
}

// Initialize options page
document.addEventListener('DOMContentLoaded', () => {
  new OptionsPage();
});