import { useRef, useState } from "react";
import LIcon from "./icons.jsx";

// Javon sxemasi: 4 qator × 17 o'rin. o/y/r — quti, g/b — shisha, _ — bo'sh joy.
// 65 mahsulot, ulardan 20 tasi «o» (Bliss) — 31%, 3 ta bo'sh joy: natija panelidagi raqamlar shundan.
const ROWS = ["ooooyyyyyyooooorr", "yyy_yyrrrr_ggggbb", "gggbbbbgggoooooyy", "oooyyy_rrrbbbbooo"];
const KIND = { o: "box o", y: "box y", r: "box r", g: "bottle g", b: "bottle b", _: "gap" };

export function Shelf({ rows = ROWS, marked = false, label = false }) {
  return <div className={marked ? "l-shelf marked" : "l-shelf"}>
    {rows.map((row, r) => <div className="l-shelf-row" key={r} style={{ "--slots": row.length }}>
      {[...row].map((kind, i) => <i className={"l-p " + KIND[kind]} key={i}>
        {label && marked && kind === "_" && <em>Bo‘sh joy</em>}
      </i>)}
    </div>)}
  </div>;
}

const clamp = value => Math.min(100, Math.max(0, value));

export default function Compare() {
  const [position, setPosition] = useState(50);
  const frame = useRef(null);
  const dragging = useRef(false);

  function move(event) {
    const box = frame.current.getBoundingClientRect();
    setPosition(clamp(Math.round((event.clientX - box.left) / box.width * 1000) / 10));
  }
  function down(event) {
    if (event.button) return;
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    move(event);
  }
  function key(event) {
    const step = event.shiftKey ? 10 : 2;
    const next = { ArrowLeft: position - step, ArrowRight: position + step, Home: 0, End: 100 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPosition(clamp(next));
  }

  return <div className="l-compare" ref={frame} style={{ "--pos": position + "%" }}
    onPointerDown={down} onPointerMove={event => { if (dragging.current) move(event); }}
    onPointerUp={() => { dragging.current = false; }} onPointerCancel={() => { dragging.current = false; }}>
    <div className="l-compare-layer"><Shelf /></div>
    <div className="l-compare-layer after" aria-hidden="true"><Shelf marked label /></div>

    <div className="l-compare-tag before">
      <strong>Oldin</strong><span>Qo‘lda: 25 daqiqa, xatolar bilan</span>
    </div>
    <div className="l-compare-tag after">
      <strong>Keyin · Rasta AI</strong><span>3 soniya, 97% aniqlik</span>
    </div>
    <dl className="l-compare-result">
      <div><dt>mahsulot</dt><dd>65</dd></div>
      <div className="signal"><dt>Bliss ulushi</dt><dd>31%</dd></div>
      <div className="red"><dt>bo‘sh joy</dt><dd>3</dd></div>
    </dl>

    <div className="l-compare-line" aria-hidden="true" />
    <div className="l-compare-handle" role="slider" tabIndex={0} aria-orientation="horizontal"
      aria-label="Oldin va keyin ko‘rinishini solishtirish" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round(position)} aria-valuetext={`Rasta AI belgilari: javonning ${Math.round(100 - position)} foizi`}
      onKeyDown={key}><LIcon name="drag" /></div>
  </div>;
}
