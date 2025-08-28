import { IApiService } from '../types';

export class ProxyApiService implements IApiService {
  async request(endpoint: string, data: any): Promise<any> {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'API_REQUEST',
        endpoint,
        data
      });

      if (response.success) {
        return response.data;
      } else {
        throw new Error(response.error || 'API request failed');
      }
    } catch (error) {
      console.error('Proxy API request error:', error);
      throw error;
    }
  }

  async isAvailable(): Promise<boolean> {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'CHECK_API_AVAILABILITY'
      });

      return response.success && response.data;
    } catch {
      return false;
    }
  }

  setBaseUrl(url: string): void {
    // This will be handled by the background script
    chrome.runtime.sendMessage({
      type: 'SET_API_BASE_URL',
      url
    });
  }
}