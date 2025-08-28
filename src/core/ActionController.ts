import { ActionProvider } from './ActionProvider';
import { TextSelectionHandler } from './TextSelectionHandler';
import { UIRenderer } from '../ui/UIRenderer';
import { StorageService } from '../services/StorageService';
import { ApiService } from '../services/ApiService';
import { ActionContext, ITextAction } from '../types';

export class ActionController {
  private actionProvider: ActionProvider;
  private selectionHandler: TextSelectionHandler;
  private uiRenderer: UIRenderer;
  private storageService: StorageService;
  private apiService: ApiService;

  constructor() {
    this.actionProvider = new ActionProvider();
    this.selectionHandler = new TextSelectionHandler();
    this.uiRenderer = new UIRenderer();
    this.storageService = new StorageService();
    this.apiService = new ApiService();
  }

  async executeAction(actionId: string): Promise<void> {
    const selection = this.selectionHandler.getCurrentSelection();
    
    if (!selection) {
      this.uiRenderer.showError('No text selected');
      return;
    }

    const action = this.actionProvider.getAction(actionId);
    
    if (!action) {
      this.uiRenderer.showError(`Action not found: ${actionId}`);
      return;
    }

    if (!action.validate(this.createContext(selection))) {
      this.uiRenderer.showError('Selected text is not valid for this action');
      return;
    }

    const context = this.createContext(selection);

    try {
      // Show loading immediately with action name and selected text preview
      const textPreview = selection.text.length > 50 
        ? selection.text.substring(0, 50) + '...' 
        : selection.text;
      
      this.uiRenderer.showLoading(`${action.config.name}`, textPreview, context);
      
      // Add a small delay to ensure UI is rendered before starting API call
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const result = await action.execute(context);
      
      this.uiRenderer.showResult(result, context);
      
      // Save to history
      await this.saveToHistory(actionId, context, result);
    } catch (error) {
      this.uiRenderer.showError(`Execution failed: ${error instanceof Error ? error.message : 'Unknown error'}`, context);
    }
  }

  registerAction(action: ITextAction): void {
    this.actionProvider.registerAction(action);
  }

  getAvailableActions(): ITextAction[] {
    return this.actionProvider.getAvailableActions();
  }

  getActionProvider(): ActionProvider {
    return this.actionProvider;
  }

  getStorageService(): StorageService {
    return this.storageService;
  }

  getApiService(): ApiService {
    return this.apiService;
  }

  hideUI(): void {
    this.uiRenderer.hide();
  }

  private createContext(selection: any): ActionContext {
    return {
      selection,
      pageUrl: window.location.href,
      timestamp: Date.now()
    };
  }

  private async saveToHistory(actionId: string, context: ActionContext, result: any): Promise<void> {
    try {
      const historyKey = 'action_history';
      const history = await this.storageService.get<any[]>(historyKey) || [];
      
      history.unshift({
        actionId,
        context: {
          text: context.selection.text,
          pageUrl: context.pageUrl,
          timestamp: context.timestamp
        },
        result: result.success ? result.data : { error: result.error }
      });

      // Keep only last 100 entries
      if (history.length > 100) {
        history.splice(100);
      }

      await this.storageService.set(historyKey, history);
    } catch (error) {
      console.error('Failed to save to history:', error);
    }
  }
}