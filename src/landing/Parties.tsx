import { useEffect, useRef, useState } from 'react';
import { GLASS, cubePaths, order } from '../brand/BrandMark';
import type { Cell } from '../brand/mark';

// One glass cube (or a small cluster) drawn with the mark's own geometry.
function Cubes({ cells, glass, x, y, scale }: { cells: Cell[]; glass: keyof typeof GLASS | ((cell: Cell) => keyof typeof GLASS); x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {order(cells).flatMap((cell, i) => cubePaths(cell, GLASS[typeof glass === 'function' ? glass(cell) : glass], scale < 2).map((path, j) => <path key={`${i}-${j}`} d={path.d} fill={path.fill} />))}
    </g>
  );
}

// Who does what around the realm, drawn as flows of light between glass
// blocks. Each flow is a real action; the flows play once each time the
// section comes into view, and never with reduced motion.
function Diagram() {
  return (
    <svg className="parties-diagram" viewBox="0 0 640 420" role="img" aria-labelledby="parties-diagram-title">
      <title id="parties-diagram-title">The operator publishes quotes, the oracle reports outcomes, and users buy and claim through the 67 contract.</title>
      <g className="flow-tracks">
        <path id="f-source-operator" d="M92 164 V 288" />
        <path id="f-source-oracle" d="M150 92 H 490" />
        <path id="f-operator-realm" d="M150 336 C 220 336 240 262 270 240" />
        <path id="f-oracle-realm" d="M548 164 C 548 196 420 174 372 188" />
        <path id="f-you-realm" d="M490 336 C 420 336 400 262 372 240" />
      </g>
      <g className="flow-pulses">
        <path className="pulse pulse-quote" d="M92 164 V 288" />
        <path className="pulse pulse-result" d="M150 92 H 490" />
        <path className="pulse pulse-quote slow" d="M150 336 C 220 336 240 262 270 240" />
        <path className="pulse pulse-result slow" d="M548 164 C 548 196 420 174 372 188" />
        <path className="pulse pulse-yes" d="M490 336 C 420 336 400 262 372 240" />
        <path className="pulse pulse-claim" d="M372 240 C 400 262 420 336 490 336" />
      </g>
      <g className="flow-labels">
        <text x="104" y="214">midpoint</text>
        <text x="320" y="80" textAnchor="middle">result, once closed</text>
        <text x="160" y="300">quotes</text>
        <text x="470" y="168" textAnchor="end">reports the result</text>
        <text x="476" y="300" textAnchor="end">buys and claims</text>
      </g>
      <Cubes cells={[[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]]} glass={([c]) => (c === 0 ? 'yes' : c === 2 ? 'no' : 'clear')} x={268} y={176} scale={3.4} />
      <text className="node-label strong" x="320" y="270" textAnchor="middle">67 contract</text>
      <Cubes cells={[[0, 0]]} glass="clear" x={70} y={74} scale={4} />
      <text className="node-label" x="92" y="148" textAnchor="middle" dy="0">Polymarket</text>
      <Cubes cells={[[0, 0]]} glass="clear" x={70} y={300} scale={4} />
      <text className="node-label" x="92" y="374" textAnchor="middle">Operator</text>
      <Cubes cells={[[0, 0]]} glass="clear" x={526} y={74} scale={4} />
      <text className="node-label" x="548" y="148" textAnchor="middle">Oracle</text>
      <Cubes cells={[[0, 0], [1, 0]]} glass={([c]) => (c === 0 ? 'yes' : 'no')} x={504} y={300} scale={4} />
      <text className="node-label" x="548" y="374" textAnchor="middle">You</text>
    </svg>
  );
}

// The diagram is the dominant and names every party; the copy says what it
// cannot: who holds the money. Addresses and live state are on Status.
export default function Parties() {
  const section = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = section.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={section} className={`parties${inView ? ' is-live' : ''}`} aria-labelledby="parties-title">
      <div className="parties-copy">
        <h2 id="parties-title" className="section-title">Who does what</h2>
        <p>The contract holds the money. Winners claim it from there.</p>
      </div>
      <Diagram />
    </section>
  );
}
