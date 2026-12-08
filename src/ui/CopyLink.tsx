import { useState } from 'react';

// For a device that cannot sign: take this exact screen to a computer.
export default function CopyLink({ url, className }: { url: string; className: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  async function copy() {
    try { await navigator.clipboard.writeText(url); setState('copied'); } catch { setState('failed'); }
  }
  return <>
    <button type="button" className={className} onClick={() => void copy()}>{state === 'copied' ? 'Link copied' : 'Copy the link'}</button>
    <p className="copy-status" role="status">{state === 'failed' ? <>Copying is blocked here. The address is <span className="mono">{url}</span></> : ''}</p>
  </>;
}
