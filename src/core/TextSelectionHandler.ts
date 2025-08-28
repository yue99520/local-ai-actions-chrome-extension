import { TextSelection } from '../types';

export class TextSelectionHandler {
  getCurrentSelection(): TextSelection | null {
    const selection = window.getSelection();
    
    if (!selection || selection.rangeCount === 0) {
      return null;
    }

    const range = selection.getRangeAt(0);
    const text = selection.toString().trim();
    
    if (!text) {
      return null;
    }

    const rect = range.getBoundingClientRect();
    const element = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentElement!
      : range.commonAncestorContainer as Element;

    return {
      text,
      rect,
      element
    };
  }

  clearSelection(): void {
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
    }
  }

  selectText(element: Element, startOffset: number, endOffset: number): void {
    const range = document.createRange();
    const textNode = this.getTextNode(element);
    
    if (textNode) {
      range.setStart(textNode, startOffset);
      range.setEnd(textNode, endOffset);
      
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  }

  private getTextNode(element: Element): Text | null {
    const walker = document.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
      null
    );

    return walker.nextNode() as Text | null;
  }
}