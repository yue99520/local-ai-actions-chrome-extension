import { BaseTextAction } from '../core/BaseTextAction';
import { ActionContext, ActionResult, ActionCategory } from '../types';
import { IApiService } from '../types';

export class SummarizeAction extends BaseTextAction {
  constructor(
    private setting: {
      model: string;
      targetLanguage: string;
    },
    private apiService: IApiService,) {
    super({
      id: 'summarize',
      name: 'Summarize Text',
      description: 'Generate a concise summary of the selected text',
      category: ActionCategory.SUMMARIZE,
      enabled: true,
      icon: '📝'
    });
  }

  async execute(context: ActionContext): Promise<ActionResult> {
    if (!this.validate(context)) {
      return this.createErrorResult('No valid text selected');
    }

    try {
      const prompt = this.buildSummaryPrompt(context.selection.text);
      
      const response = await this.apiService.request('/api/generate', {
        model: this.setting.model,
        prompt,
        stream: false,
        options: {
          temperature: 0.3,
          top_p: 0.9,
          max_tokens: 200
        }
      });

      const summary = this.extractSummary(response.response);
      
      return this.createSuccessResult({
        originalText: context.selection.text,
        summary,
        wordCount: {
          original: context.selection.text.split(/\s+/).length,
          summary: summary.split(/\s+/).length
        },
        timestamp: context.timestamp
      });
    } catch (error) {
      return this.createErrorResult(`Summarization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  override validate(context: ActionContext): boolean {
    const text = context.selection.text.trim();
    return text.length > 50 && text.length <= 10000; // Minimum 50 chars, max 10k chars
  }

  private buildSummaryPrompt(text: string): string {
    return `You are an expert at creating clear, concise summaries. Summarize the following text.

Requirements:
- Return ONLY the summary text
- Focus on the main points and key information
- Use bullet points if there are multiple key points
- Keep it concise but comprehensive
- Do not include phrases like "This text discusses" or "The summary is"
- Respond in ${this.setting.targetLanguage}

Text to summarize:
${text}

Summary:`;
  }

  private extractSummary(response: string): string {
    let cleaned = response.trim();
    
    // Remove thinking tags if present
    cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '');
    
    // Remove common prefixes
    cleaned = cleaned.replace(/^(Summary:|Here is the summary:|The summary is:|This text discusses:)\s*/i, '');
    
    // Remove quotes if the entire response is wrapped in them
    if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
      cleaned = cleaned.slice(1, -1);
    }
    
    return cleaned.trim();
  }
}