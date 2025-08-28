import { BaseTextAction } from '../core/BaseTextAction';
import { ActionContext, ActionResult, ActionCategory } from '../types';
import { IApiService } from '../types';

export class TranslateAction extends BaseTextAction {
  constructor(
    private setting: {
      model: string;
      targetLanguage: string;
    },
    private apiService: IApiService,
  ) {
    super({
      id: 'translate',
      name: 'Translate Text',
      description: 'Translate selected text using local AI',
      category: ActionCategory.TRANSLATE,
      enabled: true,
      icon: '🌐'
    });
  }

  async execute(context: ActionContext): Promise<ActionResult> {
    if (!this.validate(context)) {
      return this.createErrorResult('No valid text selected');
    }

    try {
      const prompt = this.buildTranslationPrompt(context.selection.text, this.setting.targetLanguage);
      
      const response = await this.apiService.request('/api/generate', {
        model: this.setting.model,
        prompt,
        stream: false,
        options: {
          temperature: 0.1,
          top_p: 0.9
        }
      });

      const translatedText = this.extractTranslation(response.response);
      
      return this.createSuccessResult({
        originalText: context.selection.text,
        translatedText,
        targetLanguage: this.setting.targetLanguage,
        timestamp: context.timestamp
      });
    } catch (error) {
      return this.createErrorResult(`Translation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  override validate(context: ActionContext): boolean {
    return super.validate(context) && context.selection.text.length <= 5000;
  }

  setTargetLanguage(language: string): void {
    this.setting.targetLanguage = language;
  }

  private buildTranslationPrompt(text: string, targetLanguage: string): string {
    return `You are a professional translator. Translate the following text to ${targetLanguage}. 

Requirements:
- Return ONLY the translated text
- Do not include any explanations, notes, or additional commentary
- Maintain the original formatting and structure
- Preserve any technical terms appropriately

Text to translate:
${text}

Translation:`;
  }

  private extractTranslation(response: string): string {
    // Remove common AI response patterns
    let cleaned = response.trim();
    
    // Remove thinking tags if present
    cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '');
    
    // Remove common prefixes
    cleaned = cleaned.replace(/^(Translation:|Translated text:|Here is the translation:|The translation is:)\s*/i, '');
    
    // Remove quotes if the entire response is wrapped in them
    if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
      cleaned = cleaned.slice(1, -1);
    }
    
    return cleaned.trim();
  }
}