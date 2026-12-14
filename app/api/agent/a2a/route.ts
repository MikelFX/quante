// The site A2A agent: POST /api/agent/a2a (JSON-RPC, A2A 1.0 `SendMessage` and 0.3 `message/send`).
// The same free skills as the site MCP server, without a key; its card is
// /.well-known/agent-card.json (lib/agents/a2a.ts). Nothing paid and nothing that runs code here.
import { NextResponse } from 'next/server'
import { A2A_CARD_URL, agentCard, handleA2aRpc } from '@/lib/agents/a2a'
import type { McpDeps } from '@/lib/agents/mcp'
import { agentRuntime, qboxLlms } from '@/lib/agents/runtime'
import { submitInquiry } from '@/lib/agents/inquiry'
import { changelog, shops } from '@/lib/agents/site-deps'
import { getClientIp } from '@/lib/rate-limit'
import { recordAgentVisit } from '@/lib/agents/visits-record'

export const maxDuration = 30

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, A2A-Version, A2A-Extensions',
}

export async function POST(req: Request) {
  recordAgentVisit(req, 'api')
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400, headers: CORS })
  }
  const ip = getClientIp(req)
  const ua = req.headers.get('user-agent') ?? ''
  const deps: McpDeps = {
    rt: agentRuntime(),
    qboxLlms: qboxLlms(),
    changelog,
    shops,
    inquiry: (a) => submitInquiry(a, ip, ua),
    // paid reads are not A2A skills: they stay on the MCP server (x402)
    paidTool: async () => ({ isError: true, content: [{ type: 'text', text: 'Paid reads are on the MCP server https://quantecode.com/api/mcp.' }] }),
  }
  if (Array.isArray(body)) return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Batches are not supported' } }, { status: 400, headers: CORS })
  const r = await handleA2aRpc(body as never, deps)
  return r === null ? new Response(null, { status: 202, headers: CORS }) : NextResponse.json(r, { headers: CORS })
}

/** GET = the agent card, for clients that look at the endpoint itself. */
export function GET() {
  return NextResponse.json(agentCard(), { headers: { ...CORS, Link: `<${A2A_CARD_URL}>; rel="describedby"` } })
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS })
}
