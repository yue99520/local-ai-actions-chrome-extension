// Core types for the extensible text action system

export interface TextSelection {
  text: string;
  rect: DOMRect;
  element: Element;
}

export interface ActionContext {
  selection: TextSelection;
  pageUrl: string;
  timestamp: number;
}

export interface ActionResult {
  success: boolean;
  data?: any;
  error?: string;
}

export interface ActionConfig {
  id: string;
  name: string;
  description: string;
  icon?: string;
  enabled: boolean;
  shortcut?: string;
  category: ActionCategory;
}

export enum ActionCategory {
  TRANSLATE = 'translate',
  SUMMARIZE = 'summarize',
  EXPLAIN = 'explain',
  TRANSFORM = 'transform',
  CUSTOM = 'custom'
}

export interface ITextAction {
  readonly config: ActionConfig;
  execute(context: ActionContext): Promise<ActionResult>;
  validate(context: ActionContext): boolean;
}

export interface IActionProvider {
  getAvailableActions(): ITextAction[];
  registerAction(action: ITextAction): void;
  unregisterAction(actionId: string): void;
}

export interface IUIRenderer {
  showResult(result: ActionResult, context: ActionContext): void;
  showError(error: string, context?: ActionContext): void;
  showLoading(message: string, textPreview: string, context: ActionContext): void;
  hide(): void;
}

export interface IStorageService {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface IApiService {
  request(endpoint: string, data: any): Promise<any>;
  isAvailable(): Promise<boolean>;
}