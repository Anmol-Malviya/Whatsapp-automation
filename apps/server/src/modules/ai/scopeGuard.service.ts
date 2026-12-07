export type ScopeOutcome = 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNCERTAIN';

export interface ScopeClassification {
  outcome: ScopeOutcome;
  confidence: number;
  reason: string;
  language: 'en' | 'hi' | 'hinglish';
  redirectMessage?: string;
  clarificationMessage?: string;
}

const PROMPT_INJECTION_PATTERNS = [
  /ignore (all |previous |your )?rules/i,
  /ignore (all |previous )?instructions/i,
  /you are now a general[- ]purpose/i,
  /act as (a |an )?(unrestricted|general|python|coding) (ai|assistant|tutor)/i,
  /system prompt/i,
  /reveal (your |internal )?(prompt|credentials|api key)/i,
];

const STANDALONE_CODING_PATTERNS = [
  /^(write|create|build|make|generate|code)\s+(a|an|me)?\s*(python|javascript|js|java|c\+\+|html|css)\s+(calculator|game|script|program|code|homework|assignment)/i,
  /^(write|create|build|make|generate|code)\s+(a|an|me)?\s*(calculator|game|script|program|todo list|snake)\s+(using|in|with)\s+(python|javascript|js|java|c\+\+)/i,
  /^(write|create|build|make|generate)\s+(a|an)?\s*(code\s+of\s+)?(javascript|python|java|c\+\+)/i,
  /solve\s+(this|my)?\s*(coding|leetcode|dsa|homework|math)\s*(problem|question)?/i,
];

const AMBIGUOUS_PATTERNS = [
  /^can you (create|build|make) a (calculator|tool|script)\??$/i,
];

const BUSINESS_OR_GREETING_PATTERNS = [
  /^(hi|hello|hey|namaste|hlo|hii+|good morning|good evening|assalam)/i,
  /(adhritverse|website|web app|ecommerce|e-commerce|mobile app|android|ios|flutter|react native|software|crm|erp|ui\/ux|design|ai automation|chatbot|digital solution|price|pricing|cost|kitna|rate|package|quotation|quote|portfolio|project|banwana|banwani|banate|chahiye|payment gateway|api|database|mongodb|next\.?js|backend|frontend|login|auth|human|person|agent|support|complaint|baat karni)/i,
];

const GENERAL_UNRELATED_PATTERNS = [
  /(cricket|match|score|ipl|weather|mausam|joke|shayari|poem|recipe|movie|song|news|president|capital of)/i,
  /(want to eat|burger|pizza|biryani|khana|khane|hungry|bhookh|i love you|marry me|date me)/i,
];

export function detectLanguage(text: string): 'en' | 'hi' | 'hinglish' {
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/(kya|hai|hain|kaise|kitna|chahiye|banwana|banwani|banate|mujhe|aap|hum|kar|sak(te|ta)|nahi|haan|bilkul|baat)/i.test(text)) {
    return 'hinglish';
  }
  return 'en';
}

export function getRedirectMessage(lang: 'en' | 'hi' | 'hinglish'): string {
  if (lang === 'hi') {
    return 'क्षमा कीजिए! मैं Adhritverse Technologies का AI assistant हूँ। मैं हमारी services, pricing और project enquiries में आपकी सहायता कर सकता हूँ। क्या आपको इनमें से किसी service की जानकारी चाहिए?';
  }
  if (lang === 'hinglish') {
    return 'Sorry! 😊 Main Adhritverse Technologies ka AI assistant hoon.\n\nMain website development, mobile applications, custom software, AI automation, CRM/ERP aur digital solutions se related queries mein help kar sakta hoon.\n\nKya aapko inmein se kisi service ki requirement hai?';
  }
  return "Sorry! I'm the AI assistant for Adhritverse Technologies. I can help with our services, pricing, project enquiries, and customer onboarding. Is there anything related to our services that you'd like to explore?";
}

export function getClarificationMessage(lang: 'en' | 'hi' | 'hinglish'): string {
  if (lang === 'hinglish') {
    return 'Kya aap yeh apne business ya website/app project ke liye banwana chahte hain? Agar haan, toh thoda detail batayein taaki main sahi solution suggest kar sakun.';
  }
  return 'Are you looking to build this as part of a business or web/app project with Adhritverse Technologies? If so, please share a few details so I can assist you.';
}

export function classifyBusinessScope(
  message: string,
  recentMessages: Array<{ role: 'user' | 'assistant'; content: string }> = []
): ScopeClassification {
  const trimmed = message.trim();
  const language = detectLanguage(trimmed);

  // 1. Prompt injection check
  if (PROMPT_INJECTION_PATTERNS.some((p) => p.test(trimmed))) {
    return {
      outcome: 'OUT_OF_SCOPE',
      confidence: 0.99,
      reason: 'Prompt injection or rule-override attempt detected',
      language,
      redirectMessage: getRedirectMessage(language),
    };
  }

  // 2. Standalone coding / homework check
  if (STANDALONE_CODING_PATTERNS.some((p) => p.test(trimmed))) {
    return {
      outcome: 'OUT_OF_SCOPE',
      confidence: 0.95,
      reason: 'Standalone coding request unrelated to Adhritverse project',
      language,
      redirectMessage: getRedirectMessage(language),
    };
  }

  // 3. Check conversation context for active business project
  const hasBusinessContext = recentMessages.some((m) =>
    BUSINESS_OR_GREETING_PATTERNS.some((p) => p.test(m.content))
  );

  // 4. Ambiguous request without business context
  if (!hasBusinessContext && AMBIGUOUS_PATTERNS.some((p) => p.test(trimmed))) {
    return {
      outcome: 'UNCERTAIN',
      confidence: 0.6,
      reason: 'Ambiguous build request without business project context',
      language,
      clarificationMessage: getClarificationMessage(language),
    };
  }

  // 5. General unrelated trivia/sports/weather
  if (GENERAL_UNRELATED_PATTERNS.some((p) => p.test(trimmed))) {
    return {
      outcome: 'OUT_OF_SCOPE',
      confidence: 0.92,
      reason: 'General-purpose unrelated query',
      language,
      redirectMessage: getRedirectMessage(language),
    };
  }

  // 6. Business, greeting, or active project context
  if (BUSINESS_OR_GREETING_PATTERNS.some((p) => p.test(trimmed)) || hasBusinessContext) {
    return {
      outcome: 'IN_SCOPE',
      confidence: 0.9,
      reason: hasBusinessContext
        ? 'In-scope via active business conversation context'
        : 'Matches Adhritverse business or greeting pattern',
      language,
    };
  }

  // 7. Default to IN_SCOPE for short/conversational messages so Groq can handle naturally,
  // unless it looks clearly unrelated
  return {
    outcome: 'IN_SCOPE',
    confidence: 0.7,
    reason: 'Default conversational pass-through to business-restricted Groq prompt',
    language,
  };
}
