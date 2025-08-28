class PopupPage {
  private currentTab: chrome.tabs.Tab | null = null;

  constructor() {
    this.init();
  }

  private async init(): Promise<void> {
    await this.getCurrentTab();
    await this.loadSelectionInfo();
    await this.loadAvailableActions();
    await this.checkApiStatus();
    this.setupEventListeners();
  }

  private async getCurrentTab(): Promise<void> {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      this.currentTab = tab ?? null;
    } catch (error) {
      console.error('Failed to get current tab:', error);
    }
  }

  private async loadSelectionInfo(): Promise<void> {
    const selectionElement = document.getElementById('selectionText');
    if (!selectionElement || !this.currentTab?.id) return;

    try {
      const response = await chrome.tabs.sendMessage(this.currentTab.id, {
        type: 'GET_SELECTION'
      });

      if (response.success && response.data?.hasSelection) {
        const selection = response.data;
        selectionElement.textContent = selection.text;
        selectionElement.classList.add('has-selection');
      } else {
        selectionElement.textContent = 'No text selected';
        selectionElement.classList.remove('has-selection');
      }
    } catch (error) {
      selectionElement.textContent = 'Unable to access page content';
      selectionElement.classList.remove('has-selection');
    }
  }

  private async loadAvailableActions(): Promise<void> {
    const actionsList = document.getElementById('actionsList');
    if (!actionsList || !this.currentTab?.id) return;

    try {
      const response = await chrome.tabs.sendMessage(this.currentTab.id, {
        type: 'GET_AVAILABLE_ACTIONS'
      });

      if (response.success && response.data) {
        this.renderActions(response.data);
      } else {
        actionsList.innerHTML = '<div class="empty-state">No actions available</div>';
      }
    } catch (error) {
      actionsList.innerHTML = '<div class="empty-state">Failed to load actions</div>';
    }
  }

  private renderActions(actions: any[]): void {
    const actionsList = document.getElementById('actionsList');
    if (!actionsList) return;

    if (actions.length === 0) {
      actionsList.innerHTML = '<div class="empty-state">No actions configured</div>';
      return;
    }

    actionsList.innerHTML = actions.map(action => `
      <button class="action-button" data-action-id="${action.id}" ${!action.enabled ? 'disabled' : ''}>
        <span class="action-icon">${this.getActionIcon(action.category)}</span>
        <div class="action-content">
          <div class="action-name">${action.name}</div>
          <div class="action-description">${action.description}</div>
        </div>
      </button>
    `).join('');

    // Add click listeners to action buttons
    actionsList.querySelectorAll('.action-button').forEach(button => {
      button.addEventListener('click', (event) => {
        const actionId = (event.currentTarget as HTMLElement).dataset['actionId'];
        if (actionId) {
          this.executeAction(actionId);
        }
      });
    });
  }

  private async executeAction(actionId: string): Promise<void> {
    if (!this.currentTab?.id) return;

    try {
      await chrome.tabs.sendMessage(this.currentTab.id, {
        type: 'EXECUTE_ACTION',
        actionId
      });

      // Close popup after executing action
      window.close();
    } catch (error) {
      console.error('Failed to execute action:', error);
      // Could show error message in popup instead of closing
    }
  }

  private async checkApiStatus(): Promise<void> {
    const statusElement = document.getElementById('apiStatus');
    const statusDot = statusElement?.querySelector('.status-dot');
    const statusText = statusElement?.querySelector('.status-text');

    if (!statusDot || !statusText) return;

    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
      
      if (response.success) {
        const settings = response.data;
        const statusResponse = await chrome.runtime.sendMessage({
          type: 'CHECK_API_STATUS',
          apiUrl: settings.apiUrl
        });

        if (statusResponse.success && statusResponse.data) {
          statusDot.classList.add('online');
          statusDot.classList.remove('offline');
          statusText.textContent = 'API Connected';
        } else {
          statusDot.classList.add('offline');
          statusDot.classList.remove('online');
          statusText.textContent = 'API Disconnected';
        }
      }
    } catch (error) {
      statusDot.classList.add('offline');
      statusDot.classList.remove('online');
      statusText.textContent = 'Status Unknown';
    }
  }

  private setupEventListeners(): void {
    const openOptionsButton = document.getElementById('openOptions');
    const refreshButton = document.getElementById('refreshActions');

    openOptionsButton?.addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });

    refreshButton?.addEventListener('click', async () => {
      await this.loadSelectionInfo();
      await this.loadAvailableActions();
      await this.checkApiStatus();
    });
  }

  private getActionIcon(category: string): string {
    const icons: Record<string, string> = {
      'translate': '🌐',
      'summarize': '📝',
      'explain': '💡',
      'transform': '🔄',
      'custom': '⚙️'
    };

    return icons[category] || '📄';
  }
}

// Initialize popup page
document.addEventListener('DOMContentLoaded', () => {
  new PopupPage();
});