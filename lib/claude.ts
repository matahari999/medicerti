import { CLAUDE_MODEL } from './constants'

export function claudeKey() {
  return process.env.ANTHROPIC_API_KEY?.trim() || process.env.CLAUDE_API_KEY?.trim()
}

export async function message(
  system: string,
  content: string | object[],
  max_tokens = 12000,
  tools?: object[],
) {
  const key = claudeKey()
  if (!key) throw Error('Claude API 키를 설정하세요.')
  return fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    signal: AbortSignal.timeout(100000),
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || CLAUDE_MODEL,
      system,
      max_tokens,
      messages: [{ role: 'user', content }],
      ...(tools
        ? { tools, tool_choice: { type: 'tool', name: 'submit_documents', disable_parallel_tool_use: true } }
        : {}),
    }),
  })
}

export async function claudeText(system: string, content: string | object[], limit?: number) {
  const response = await message(system, content, limit)
  if (!response.ok)
    throw Error(response.status === 429 ? 'QUOTA_EXCEEDED' : 'Claude API 오류 ' + response.status)
  const json = await response.json()
  if (json.stop_reason === 'max_tokens') throw Error('TRUNCATED')
  const text = json.content
    ?.filter((x: { type: string }) => x.type === 'text')
    .map((x: { text: string }) => x.text)
    .join('\n')
    .trim()
  if (!text || json.stop_reason !== 'end_turn') throw Error('Claude 응답이 완료되지 않았습니다.')
  return text.replace(/^```(?:json)?\s*\n/i, '').replace(/\n```$/, '')
}
