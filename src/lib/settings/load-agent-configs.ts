export interface AgentConfig {
  slug: string
  name: string
  model: string | null
  schedule_cron: string
  schedule_enabled: boolean
  active: boolean
  max_actions_per_hour: number
  quiet_hours_start: number
  quiet_hours_end: number
  temperature: number
  system_prompt: string
  telegram_bot_token: string
  telegram_bot_username: string
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`)
  return response.json()
}

export async function loadAgentConfigs(workspaceId: string): Promise<AgentConfig[]> {
  const dashboard = await fetchJson(`/api/dashboard?workspaceId=${workspaceId}`) as {
    agents?: Array<{ slug: string }>
  } | null
  const agents = dashboard?.agents
  if (!Array.isArray(agents)) throw new Error('Agent list missing from response')

  return Promise.all(
    agents.map(({ slug }) => fetchJson(`/api/settings/agents/${slug}`) as Promise<AgentConfig>)
  )
}
