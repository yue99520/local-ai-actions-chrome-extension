import { ITextAction, ActionConfig, ActionContext, ActionResult } from '../types';

export abstract class BaseTextAction implements ITextAction {
  constructor(public readonly config: ActionConfig) {}

  abstract execute(context: ActionContext): Promise<ActionResult>;

  validate(context: ActionContext): boolean {
    return context.selection.text.trim().length > 0;
  }

  protected createSuccessResult(data: any): ActionResult {
    return { success: true, data };
  }

  protected createErrorResult(error: string): ActionResult {
    return { success: false, error };
  }
}