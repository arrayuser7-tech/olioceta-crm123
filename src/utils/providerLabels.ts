export function formatProviderLabel(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'System Provider';

  const val = trimmed.toLowerCase();
  const hasVoice = val === 'vapi' || val.includes('vapi');
  const hasNumber = val === 'telnyx' || val === 'twilio' || val.includes('telnyx') || val.includes('twilio');

  if (hasVoice && hasNumber) {
    return 'Voice + Number Provider';
  }
  if (hasVoice) {
    return 'Voice Provider';
  }
  if (hasNumber) {
    return 'Number Provider';
  }
  if (val === 'make' || val === 'make.com' || val === 'zapier' || val === 'n8n' || val.includes('make.com')) {
    return 'Workflow Automation';
  }
  if (
    val.includes('openai') ||
    val.includes('gemini') ||
    val.includes('groq') ||
    val.includes('anthropic') ||
    val.includes('claude') ||
    val === 'google'
  ) {
    return 'LLM Provider';
  }
  if (val === 'meta-whatsapp' || val === 'meta whatsapp' || val === 'whatsapp' || val === 'meta') {
    return 'Messaging Provider';
  }
  if (val === 'hostinger' || val === 'vercel' || val === 'render' || val === 'supabase') {
    return 'Cloud & Hosting';
  }

  return trimmed;
}

export function sanitizeProviderText(raw?: string | null): string {
  const text = (raw || '').trim();
  if (!text) return '';
  return text
    .replace(/\b(vapi)\b/gi, 'Voice Provider')
    .replace(/\b(telnyx|twilio)\b/gi, 'Number Provider')
    .replace(/\b(make\.com|zapier|n8n)\b/gi, 'Workflow Automation')
    .replace(/\b(openai|google gemini|gemini|groq|anthropic|claude)\b/gi, 'LLM Provider');
}

