// Runs synchronously while <head> is parsed, so the saved animation choice applies before the first
// paint. data-js lets the CSS hide reveal-on-scroll content only when JS can reveal it.
const SCRIPT =
  "(function(){var d=document.documentElement;d.setAttribute('data-js','');try{" +
  "if(localStorage.getItem('ad-motion')==='off')d.setAttribute('data-motion','off')}catch(e){}})()"

export function MotionScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
}
