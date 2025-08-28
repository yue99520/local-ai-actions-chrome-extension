import { BaseTextAction } from '../core/BaseTextAction';
import { ActionContext, ActionResult, ActionCategory } from '../types';
import { IApiService } from '../types';

export class ExplainAction extends BaseTextAction {
  constructor(
    private setting: {
      targetLanguage: string;
      model: string;
    }, 
    private apiService: IApiService) {
    super({
      id: 'explain',
      name: 'Explain Text',
      description: 'Explain complex text in simple terms',
      category: ActionCategory.EXPLAIN,
      enabled: true,
      icon: '💡'
    });
  }

  async execute(context: ActionContext): Promise<ActionResult> {
    if (!this.validate(context)) {
      return this.createErrorResult('No valid text selected');
    }

    try {
      const prompt = this.buildExplanationPrompt(context.selection.text);
      
      const response = await this.apiService.request('/api/generate', {
        model: this.setting.model,
        prompt,
        stream: false,
        options: {
          temperature: 0.7,
          top_p: 0.9,
          max_tokens: 300
        }
      });

      const explanation = this.extractExplanation(response.response);
      
      return this.createSuccessResult({
        originalText: context.selection.text,
        explanation,
        timestamp: context.timestamp
      });
    } catch (error) {
      return this.createErrorResult(`Explanation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  override validate(context: ActionContext): boolean {
    return super.validate(context) && context.selection.text.length <= 2000;
  }

  private buildExplanationPrompt(text: string): string {
    return `You are an expert teacher who explains complex topics in simple terms. Explain the following text clearly and concisely.

Requirements:
- Return ONLY the explanation
- Use simple, easy-to-understand language
- Break down complex concepts into digestible parts
- Use examples or analogies if helpful
- Do not include phrases like "This text means" or "The explanation is"
- Respond in ${this.setting.targetLanguage}

Text to explain:
${text}

Explanation:`;
  }

  private extractExplanation(response: string): string {
    let cleaned = response.trim();
    
    // Remove thinking tags if present
    cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '');
    
    // Remove common prefixes
    cleaned = cleaned.replace(/^(Explanation:|Here is the explanation:|This means:|This text means:)\s*/i, '');
    
    // Remove quotes if the entire response is wrapped in them
    if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
      cleaned = cleaned.slice(1, -1);
    }
    
    return cleaned.trim();
  }
}