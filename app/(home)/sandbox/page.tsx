import type { Metadata } from 'next'
import Image from 'next/image'
import { LINKS } from '@/content/home'
import { N, PAGE_META } from '@/content/tools'
import { appHref } from '@/lib/domains'
import { Pill } from '@/components/cream/bits'
import { RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from '../_components/Section'
import { Copy } from '../_components/tools/Copy'
import { Meter } from '../_components/tools/Meter'
import { ToolName, ToolPage } from '../_components/tools/Shared'
import { Terminal } from '../_components/tools/Terminal'
import { homeMetadata } from '../metadata'

export const metadata: Metadata = homeMetadata({ path: '/sandbox', ...PAGE_META['/sandbox'] })

// Where the sandbox answers today; it moves together with the app.
const HOST = 'https://quantecode.com'

export default function SandboxPage() {
  return (
    <ToolPage path="/sandbox" faq="green" bag="yellow">
      <Section id="top" paper="blue" torn={66} className="cm-top cm-bx"
        back={<RibbonSheet id="b1" points={[[-40, 900, 20], [180, 990, 23], [440, 1090, 11], [800, 1080, 9], [1180, 1140, 20], [1560, 1120, 23], [1820, 990, 11], [2060, 860, 20]]} />}>
        <div className="cm-text">
          <ToolName id="sandbox" name="Sandbox" />
          <h1>A spare computer <em>for your agents.</em></h1>
          <p>It starts when an agent needs it and disappears when the job is done. They can install, run and break things there. Yours stays clean.</p>
          <div className="cm-act"><Pill href={LINKS.sandbox}>Open Sandbox</Pill><Pill href="#connect" kind="plain">Connect Claude</Pill></div>
        </div>
        <div className="cm-boxed">
          <Image src="/home/cube.webp" alt="" width={675} height={599} sizes="(max-width: 1080px) 90vw, 560px" priority />
          <Terminal />
        </div>
      </Section>

      <Section id="connect" paper="cream" torn={19} className="cm-bx2">
        <div className="cm-head side">
          <h2>Three plugs, <em>one socket.</em></h2>
          <p>Pick the one your agent has. They all lead to the same machines and the same balance.</p>
        </div>
        <ul className="cm-plugs">
          <li>
            <i aria-hidden="true" />
            <h3>In Claude</h3>
            <p>Settings, Connectors, Add custom connector. Paste this address and sign in. There is no key to copy.</p>
            <Copy text={`${HOST}/qbox/mcp`} />
          </li>
          <li>
            <i aria-hidden="true" />
            <h3>Any MCP client</h3>
            <p>The same server with a key from your account. It can start a machine, run commands, read and write files.</p>
            <Copy text={`${HOST}/api/qbox/v1/mcp`} />
          </li>
          <li>
            <i aria-hidden="true" />
            <h3>Your own code</h3>
            <p>A plain REST API. One request starts the machine, the next one runs a command in it.</p>
            <Copy text={`POST ${HOST}/api/qbox/v1/sandboxes`} />
          </li>
        </ul>
        <p className="cm-fine"><a className="cm-link" href={appHref('/qbox')}>Get a key</a> or read the <a className="cm-link" href={appHref('/qbox/llms.txt')}>instructions written for agents</a>.</p>
      </Section>

      <Section id="cost" paper="yellow" torn={33} className="cm-bx3">
        <div className="cm-text">
          <h2>The meter <em>runs by the minute.</em></h2>
          <p>Like a taxi, only it gives you change. Set up a job and see what it would cost.</p>
          <p className="cm-own">Sandbox takes credits you bought. The {N.free} free ones are for stores and ads.</p>
        </div>
        <Meter />
      </Section>

      <Section id="limits" paper="black" torn={41} className="cm-bx4">
        <svg className="cm-candle" viewBox="0 0 300 560" aria-hidden="true" stroke="#faf6ee" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
          <path className="flame" d="M150 22c30 38 34 58 22 78-10 16-34 16-44 0-12-20-4-40 22-78z" fill="#ff7436" /><path className="flame" d="M150 64c12 16 13 26 7 34-4 6-11 6-15 0-5-8-2-18 8-34z" fill="#fbdc7b" strokeWidth="0" />
          <path d="M150 112v22" /><path d="M96 150c0-22 108-22 108 0v330H96z" fill="#e2ccf2" /><path d="M96 152c14 18 10 44 20 44s4-30 16-34 14 58 26 58 6-54 18-60 12 26 28 8" fill="#fffaf1" />
          <path d="M44 482h212l-22 40H66z" fill="#e0317f" /><path d="M220 216h34M220 296h20M220 376h34M220 456h20" />
        </svg>
        <div className="cm-text">
          <h2>Then it’s gone, <em>every time.</em></h2>
          <p>Nothing from one job leaks into the next. What you want to keep, the agent saves before the machine burns out.</p>
          <dl>
            <div><dt>{N.boxLife} minutes</dt><dd>the longest life of one machine</dd></div>
            <div><dt>{N.boxAtOnce} at once</dt><dd>for one account</dd></div>
            <div><dt>2 GB per vCPU</dt><dd>with one, two or four of them</dd></div>
            <div><dt>Node.js or Python</dt><dd>versions 24 and 22, or 3.13</dd></div>
          </dl>
        </div>
      </Section>
    </ToolPage>
  )
}
