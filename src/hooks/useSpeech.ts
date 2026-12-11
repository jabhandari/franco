import React from 'react';

/**
 * Speaks a line with the browser's voice (FRA-287: the partner's replies).
 * Returns false when the browser can't speak; speech stops on unmount.
 */
export function useSpeech(): (text: string, language?: 'fr' | 'en') => boolean {
  React.useEffect(() => () => { window.speechSynthesis?.cancel(); }, []);
  return React.useCallback((text: string, language: 'fr' | 'en' = 'fr') => {
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return false;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'fr' ? 'fr-FR' : 'en-US';
    window.speechSynthesis.speak(utterance);
    return true;
  }, []);
}
