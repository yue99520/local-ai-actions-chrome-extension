import { IActionProvider, ITextAction } from '../types';

export class ActionProvider implements IActionProvider {
  private actions: Map<string, ITextAction> = new Map();

  getAvailableActions(): ITextAction[] {
    return Array.from(this.actions.values()).filter(action => action.config.enabled);
  }

  registerAction(action: ITextAction): void {
    this.actions.set(action.config.id, action);
  }

  unregisterAction(actionId: string): void {
    this.actions.delete(actionId);
  }

  getAction(actionId: string): ITextAction | undefined {
    return this.actions.get(actionId);
  }

  getActionsByCategory(category: string): ITextAction[] {
    return this.getAvailableActions().filter(action => action.config.category === category);
  }
}