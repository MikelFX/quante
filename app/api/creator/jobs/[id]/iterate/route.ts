// POST /api/creator/jobs/[id]/iterate — a new version from this one:
//   { instruction }  a short wish („jiná scéna“, „víc detailní“, „moc AI“, „bez objektu“) → Fable
//                    rewrites the prompt, then render + check ('iterate');
//   { prompt }       the user's own edited prompt → render + check only, no Fable ('rerender').
// Earlier versions stay; the user can go back to any of them.
import { after, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { cleanInstruction } from '@/lib/creator/model'
import { inputsKept, overHourlyCap, ownJob } from '@/lib/creator/api'
import { designOf, settingsOf } from '@/lib/creator/job'
import { advanceJob, createJob } from '@/lib/creator/run'

export const maxDuration = 300

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!rateLimit(`creator-job:${userId}`, 6, 60_000).allowed) return NextResponse.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 })
  const parent = await ownJob(userId, (await params).id)
  if (!parent) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  if (!parent.prompt_parts || !parent.prompt) return NextResponse.json({ error: 'This version has no prompt yet.' }, { status: 409 })
  if (parent.step === 'final') return NextResponse.json({ error: 'Change the draft, not the final.' }, { status: 409 })
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const instruction = cleanInstruction(b.instruction)
  const prompt = typeof b.prompt === 'string' ? b.prompt.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 6000) : ''
  if (!instruction && prompt.length < 20) return NextResponse.json({ error: 'Write what should change.' }, { status: 400 })
  if (!(await inputsKept(parent))) return NextResponse.json({ error: 'The upload behind this piece has been deleted. Start a new one.', code: 'inputs_gone' }, { status: 410 })
  if (await overHourlyCap(userId)) return NextResponse.json({ error: 'You have reached the hourly limit. Try again later.', code: 'rate_limited' }, { status: 429 })

  const step = instruction ? 'iterate' : 'rerender'
  const res = await createJob({
    userId, step, settings: settingsOf(parent), intent: parent.intent, instruction, inputs: parent.inputs, consent: parent.consent,
    design: designOf(parent), language: parent.language,
    parent, promptOverride: step === 'rerender' ? prompt : null,
  })
  if (!res.ok) return NextResponse.json({ error: res.error, code: res.code, balance: res.balance, needed: res.needed }, { status: res.status })
  after(() => advanceJob(res.jobId))
  return NextResponse.json({ jobId: res.jobId, credits: res.credits })
}
