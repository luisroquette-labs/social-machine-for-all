import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadAgentConfigs } from './load-agent-configs'

function stubFetch(responses: Record<string, Response>) {
  const fetchMock = vi.fn(async (url: string) => {
    const response = responses[url]
    if (!response) throw new TypeError('fetch failed')
    return response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const LIST_URL = '/api/dashboard?workspaceId=ws-1'
const list = (...slugs: string[]) => Response.json({ agents: slugs.map((slug) => ({ slug })) })

afterEach(() => vi.unstubAllGlobals())

describe('loadAgentConfigs', () => {
  it('returns the configuration of every listed agent, in order', async () => {
    stubFetch({
      [LIST_URL]: list('writer', 'curator'),
      '/api/settings/agents/writer': Response.json({ slug: 'writer', name: 'Writer' }),
      '/api/settings/agents/curator': Response.json({ slug: 'curator', name: 'Curator' }),
    })
    const configs = await loadAgentConfigs('ws-1')
    expect(configs.map((config) => config.name)).toEqual(['Writer', 'Curator'])
  })

  it('returns an empty list only when the server says there are no agents', async () => {
    stubFetch({ [LIST_URL]: list() })
    expect(await loadAgentConfigs('ws-1')).toEqual([])
  })

  it('fails when the list request is refused', async () => {
    const fetchMock = stubFetch({ [LIST_URL]: Response.json({ error: 'Unauthorized' }, { status: 401 }) })
    await expect(loadAgentConfigs('ws-1')).rejects.toThrow('401')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('fails when the response has no agent list', async () => {
    stubFetch({ [LIST_URL]: Response.json({}) })
    await expect(loadAgentConfigs('ws-1')).rejects.toThrow('Agent list missing')
  })

  it('fails when one configuration cannot be loaded', async () => {
    stubFetch({
      [LIST_URL]: list('writer', 'curator'),
      '/api/settings/agents/writer': Response.json({ slug: 'writer' }),
      '/api/settings/agents/curator': Response.json({ error: 'Agent not found' }, { status: 404 }),
    })
    await expect(loadAgentConfigs('ws-1')).rejects.toThrow('404')
  })

  it('fails when the network is down', async () => {
    stubFetch({})
    await expect(loadAgentConfigs('ws-1')).rejects.toThrow('fetch failed')
  })
})

describe('agent settings page', () => {
  const source = readFileSync(join(process.cwd(), 'src/app/(dashboard)/settings/agents/page.tsx'), 'utf-8')

  it('shows the error with a retry before the empty state', () => {
    const failure = source.indexOf('if (finished.failed)')
    expect(failure).toBeGreaterThan(-1)
    expect(source.indexOf('Tentar de novo')).toBeGreaterThan(failure)
    expect(source.indexOf('Nenhum agente encontrado')).toBeGreaterThan(failure)
  })

  it('discards previously loaded agents when loading fails', () => {
    expect(source).toContain('setAgents([])')
  })
})
