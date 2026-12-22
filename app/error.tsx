'use client'

import { useEffect } from 'react'
import '@ad/ui/styles/cream.css'
import './oops.css'
import { Bag } from '@/components/cream/Bag'

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className="cm oops" lang="en">
      <main>
        <Bag color="pink" size={190} />
        <h1>That didn’t work.</h1>
        <p>Something broke on our side. Try it once more. If it happens again, write to info@assetradigital.agency.</p>
        {error.digest && <small>Error code {error.digest}</small>}
        <div className="oops-act">
          <button type="button" className="cm-pill sm" onClick={reset}>Try again</button>
          {/* A full load on purpose: the page that failed is left behind. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="cm-pill sm plain" href="/">Homepage</a>
        </div>
      </main>
    </div>
  )
}
