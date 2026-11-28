import { jsonResponse, handleOptions } from '../_shared/cors.ts'

Deno.serve((req) => {
  const preflight = handleOptions(req)
  if (preflight) return preflight

  return jsonResponse({
    ok: true,
    hasAnthropicKey: Boolean(Deno.env.get('ANTHROPIC_API_KEY')),
    hasPlacesKey: Boolean(Deno.env.get('GOOGLE_PLACES_SERVER_KEY')),
    hasYoutubeKey: Boolean(Deno.env.get('YOUTUBE_API_KEY')),
    hasCustomSearchKey: Boolean(Deno.env.get('GOOGLE_CUSTOM_SEARCH_KEY') && Deno.env.get('GOOGLE_CUSTOM_SEARCH_CX')),
    // The assistant's models: trained on Colab (reader, generator) and the DeepSeek backup.
    hasAssistantModel: Boolean(Deno.env.get('ASSISTANT_MODEL_URL') && Deno.env.get('ASSISTANT_MODEL_TOKEN')),
    hasAssistantGenerator: Boolean(Deno.env.get('ASSISTANT_GENERATOR_URL') && Deno.env.get('ASSISTANT_GENERATOR_TOKEN')),
    hasGeminiKey: Boolean(Deno.env.get('GEMINI_API_KEY')),
    hasDeepseekKey: Boolean(Deno.env.get('DEEPSEEK_API_KEY')),
  })
})
