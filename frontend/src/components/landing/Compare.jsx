import { useRef, useState } from "react";
import LIcon from "./icons.jsx";
import { t } from "../../landingContent.js";

// Javon surati (Unsplash, bepul litsenziya: photo-1744698515004-a02941fd1718) va Rasta AI shu suratda topgan mahsulotlar.
// Ramkalar rasmga nisbatan foizda: chap, yuqori, eni, bo'yi, o'xshash mahsulotlar guruhi (rang; 6 — guruhsiz).
// Tahlil natijasi: 152 mahsulot, 30 guruh, 4 qator.
const BOXES = [[36.1,11.0,2.6,15.4,4],[38.8,11.1,2.4,15.2,1],[41.4,10.9,2.4,15.4,1],[43.9,10.9,2.4,15.3,1],[46.4,10.9,2.5,15.4,1],[48.9,11.3,2.5,14.9,2],[51.5,11.3,2.5,14.8,2],[54.0,11.1,2.5,14.9,4],[56.6,11.3,2.5,14.7,2],[59.3,10.6,2.7,15.6,2],[62.1,10.8,2.6,15.4,3],[64.8,10.9,2.6,15.5,3],
  [67.6,10.7,2.6,15.6,2],[70.2,10.9,2.4,15.4,3],[75.1,11.0,2.6,15.3,2],[77.8,11.1,2.4,15.2,3],[80.3,11.1,2.5,15.2,1],[82.9,11.0,2.6,15.3,5],[85.5,11.0,2.5,15.2,5],[88.1,11.2,2.3,15.1,5],[90.5,11.0,2.6,15.3,5],[93.2,11.0,2.4,15.3,5],[95.7,10.9,2.5,15.3,6],[98.3,10.4,1.7,15.8,6],
  [0.1,13.3,2.2,13.2,2],[2.5,13.5,3.1,13.1,3],[5.8,14.0,3.2,12.5,1],[9.1,13.9,3.0,12.8,1],[12.2,13.8,2.7,12.7,1],[15.1,13.6,3.0,13.0,1],[18.5,11.5,2.4,15.1,0],[20.9,11.5,2.4,15.1,0],[23.5,11.6,2.4,15.0,0],[26.0,11.5,2.6,15.1,0],[28.7,11.4,2.5,15.2,5],[31.3,11.4,2.3,15.0,4],
  [33.7,11.1,2.4,15.4,4],[72.7,11.2,2.4,15.2,3],[0.0,34.3,1.9,13.2,2],[2.1,34.3,3.3,13.2,3],[5.5,34.1,2.9,13.4,1],[8.6,34.2,2.9,13.3,1],[11.6,34.2,2.8,13.2,1],[14.6,34.4,3.1,13.0,1],[17.9,31.3,2.5,16.0,0],[20.6,31.3,2.5,16.1,0],[23.2,31.5,2.3,15.9,0],[25.6,31.7,2.3,15.7,5],
  [28.0,31.6,2.5,15.8,4],[30.6,31.6,2.4,15.8,5],[33.1,31.3,2.5,16.1,4],[35.8,31.1,2.5,16.3,4],[38.4,31.2,2.4,16.2,1],[41.0,31.5,2.4,15.8,1],[43.4,31.3,2.5,16.1,1],[46.1,31.5,2.4,15.8,1],[48.6,31.2,2.5,16.0,0],[51.3,31.1,2.5,16.1,0],[53.9,31.0,2.5,16.2,0],[56.5,30.8,2.6,16.3,0],
  [59.3,30.4,2.6,16.7,2],[62.0,30.4,2.6,16.7,2],[64.7,30.5,2.6,16.7,2],[67.4,30.4,2.7,16.7,3],[70.2,30.5,2.6,16.6,3],[72.9,30.5,2.5,16.5,3],[75.5,30.6,2.6,16.5,3],[78.2,30.6,2.4,16.4,3],[80.7,30.6,2.5,16.5,4],[83.3,30.5,2.6,16.6,1],[86.0,30.4,2.6,16.7,4],[88.7,30.5,2.3,16.5,4],
  [91.1,30.3,2.9,16.7,5],[94.1,30.1,2.4,16.8,4],[96.6,30.0,2.6,16.8,4],[99.3,30.1,0.7,16.7,4],[0.0,54.4,1.9,13.3,2],[2.0,54.2,2.8,13.7,3],[4.9,54.3,3.0,13.6,1],[9.5,54.5,1.9,13.4,1],[11.5,54.2,2.8,13.7,1],[14.4,54.2,3.2,13.7,1],[18.1,51.8,2.2,16.0,0],[20.5,51.7,2.4,16.2,0],
  [23.0,51.7,2.4,16.2,0],[25.5,51.8,2.4,16.1,0],[28.0,51.8,2.4,16.1,4],[30.5,51.8,2.5,16.1,4],[33.1,51.9,2.5,16.0,4],[35.8,51.8,2.6,16.1,4],[38.6,51.6,2.5,16.3,1],[41.3,51.6,2.4,16.4,1],[43.8,51.6,2.5,16.3,1],[46.4,51.5,2.4,16.3,1],[49.0,51.5,2.5,16.2,0],[51.6,51.7,2.4,16.0,0],
  [54.1,51.7,2.5,16.0,0],[56.7,51.5,2.4,16.1,0],[59.6,50.7,2.6,16.9,2],[62.3,50.8,2.5,16.9,2],[64.8,50.8,2.5,16.9,2],[67.5,50.6,2.6,17.1,0],[70.2,50.6,2.5,17.0,3],[72.8,50.7,2.5,16.9,3],[75.4,50.7,2.6,16.9,3],[78.1,50.7,2.4,16.9,0],[80.6,50.7,2.6,17.0,4],[83.2,50.7,2.4,16.9,1],
  [85.7,50.7,2.4,16.8,4],[88.2,50.7,2.5,16.8,1],[90.9,50.7,2.5,16.8,3],[93.5,50.6,2.6,16.8,4],[96.2,50.6,2.3,16.7,3],[98.7,50.2,1.3,16.7,4],[0.0,74.0,1.7,14.0,2],[1.8,74.1,3.0,14.0,3],[11.2,74.2,2.9,13.9,1],[14.2,74.0,3.0,14.1,1],[17.5,73.0,2.3,15.1,5],[19.9,72.4,2.5,15.8,5],
  [22.5,72.1,2.4,16.1,0],[25.0,72.0,2.5,16.2,0],[27.6,71.9,2.3,16.3,5],[30.0,72.2,2.4,16.1,5],[32.5,71.7,2.6,16.6,4],[35.2,71.6,2.6,16.7,4],[38.1,72.0,2.6,16.2,2],[40.9,72.0,2.4,16.3,2],[43.5,71.5,2.4,16.8,1],[46.0,71.4,2.5,16.8,1],[48.7,71.6,2.5,16.4,1],[51.3,72.0,2.4,16.0,1],
  [53.9,71.5,2.5,16.5,0],[56.6,71.1,2.6,16.7,0],[59.8,71.1,2.7,17.0,0],[62.6,71.0,2.5,17.1,2],[65.2,71.0,2.5,17.2,0],[67.8,71.1,2.5,17.1,0],[70.5,71.1,2.6,17.2,1],[73.2,71.3,2.4,17.0,1],[75.8,71.2,2.5,17.2,3],[78.4,71.3,2.5,17.2,3],[81.0,71.4,2.3,17.2,4],[83.4,71.1,2.5,17.4,6],
  [86.1,71.5,2.5,17.2,3],[88.7,71.5,2.5,17.2,6],[91.3,71.4,2.6,17.3,4],[94.0,71.5,2.6,17.3,4],[96.7,71.7,2.3,17.1,3],[99.2,71.5,0.8,17.4,6],[5.0,74.4,3.0,13.8,0],[8.1,74.4,3.0,13.7,0]];

export function ShelfPhoto({ marked = false, eager = false, alt = "" }) {
  return <div className={marked ? "l-photo marked" : "l-photo"}>
    <img src="/static/landing/shelf.webp" srcSet="/static/landing/shelf-800.webp 800w, /static/landing/shelf.webp 1600w"
      sizes="(max-width: 1100px) 100vw, 1040px" width="1600" height="753" alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" />
    {marked && BOXES.map(([x, y, w, h, kind], i) => <i className={"l-box g" + kind} key={i}
      style={{ left: x + "%", top: y + "%", width: w + "%", height: h + "%" }} />)}
  </div>;
}

const clamp = value => Math.min(100, Math.max(0, value));

export default function Compare({ text }) {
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
    <div className="l-compare-layer"><ShelfPhoto eager alt={t("Do‘kon javoni: to‘rt qatorda sharbat qutilari va shishalari")} /></div>
    <div className="l-compare-layer after" aria-hidden="true"><ShelfPhoto marked eager /></div>

    <div className="l-compare-tag before">
      <strong>{text.beforeTitle}</strong><span>{text.beforeNote}</span>
    </div>
    <div className="l-compare-tag after">
      <strong>{text.afterTitle}</strong><span>{text.afterNote}</span>
    </div>
    <dl className="l-compare-result">
      {text.stats.map(({ value, label }, i) => <div className={i === 1 ? "signal" : undefined} key={i}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>

    <div className="l-compare-line" aria-hidden="true" />
    <div className="l-compare-handle" role="slider" tabIndex={0} aria-orientation="horizontal"
      aria-label={t("Oldin va keyin ko‘rinishini solishtirish")} aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round(position)} aria-valuetext={t("Rasta AI belgilari: javonning {n} foizi", { n: Math.round(100 - position) })}
      onKeyDown={key}><LIcon name="drag" /></div>
  </div>;
}
