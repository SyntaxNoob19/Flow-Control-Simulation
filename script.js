/* script.js - Flow Control Simulation
   - Stop & Wait (unchanged)
   - Sliding Window (flow control only, unchanged)
   - Go-Back-N (correct textbook ARQ + animation)
   - Selective Repeat (correct textbook ARQ + animation)
*/

/* ----------------- CONFIG & UTILS ----------------- */
const TIME = {
  FRAME: 2000,   // data travel time
  ACK: 1400,     // ack travel time
  PROC: 600,     // receiver processing delay
  TIMEOUT: 3600, // timeout interval for ARQ timers
  GAP: 420       // send gap between pipelined frames
};

const protocolSel = document.getElementById("protocol");
const windowInput = document.getElementById("windowSize");

/* Disable window size when Stop & Wait is selected */
function updateControls() {
  if (!protocolSel) return;
  if (protocolSel.value === "sw") {
    windowInput.value = 1;
    windowInput.disabled = true;
    windowInput.classList.add("input-disabled");
  } else {
    windowInput.disabled = false;
    windowInput.classList.remove("input-disabled");
  }
}
if (protocolSel) {
  protocolSel.addEventListener("change", updateControls);
  updateControls();
}

const simArea = document.getElementById("simArea");
const startBtn = document.getElementById("startBtn");
const resetBtn = document.getElementById("resetBtn");
let svg, layout;
let running = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ----------------- SVG / DOM helpers ----------------- */
function makeCanvas() {
  if (!simArea) return;
  simArea.innerHTML = "";
  svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 1000 820");
  svg.style.width = "100%";
  svg.style.height = "100%";
  simArea.appendChild(svg);

  // defs markers
  const defs = document.createElementNS(svg.namespaceURI,"defs");
  function mkMarker(id, color) {
    const m = document.createElementNS(svg.namespaceURI,"marker");
    m.setAttribute("id", id);
    m.setAttribute("markerWidth", 6);
    m.setAttribute("markerHeight", 6);
    m.setAttribute("refX", 6);
    m.setAttribute("refY", 3);
    m.setAttribute("orient", "auto");
    const p = document.createElementNS(svg.namespaceURI,"path");
    p.setAttribute("d","M0 0 L6 3 L0 6 Z");
    p.setAttribute("fill", color);
    m.appendChild(p);
    defs.appendChild(m);
  }
  mkMarker("arrowData","#1e73d8");
  mkMarker("arrowAck","#2aa745");
  svg.appendChild(defs);

  // draw vertical lines & labels
  drawLine(210,80,210,760,"senderLine");
  drawLine(790,80,790,760,"receiverLine");
  drawText("Sender", 210, 60);
  drawText("Receiver", 790, 60);

  layout = { yStart: 130, gap: 95 };
}

function drawLine(x1,y1,x2,y2,cls) {
  const l = document.createElementNS(svg.namespaceURI,"line");
  l.setAttribute("x1", x1); l.setAttribute("y1", y1);
  l.setAttribute("x2", x2); l.setAttribute("y2", y2);
  l.setAttribute("class", cls);
  svg.appendChild(l);
}
function drawText(txt,x,y,cls="label") {
  const t = document.createElementNS(svg.namespaceURI,"text");
  t.setAttribute("x", x); t.setAttribute("y", y);
  t.setAttribute("text-anchor","middle");
  t.setAttribute("class", cls);
  t.textContent = txt;
  svg.appendChild(t);
}

function dataPath(i) {
  const sy = layout.yStart + i*layout.gap;
  const ry = sy + 40;
  return `M 210 ${sy} L 790 ${ry}`;
}
function ackPath(i) {
  const sy = layout.yStart + i*layout.gap;
  return `M 790 ${sy+50} L 210 ${sy+95}`;
}

function addPath(d, cls) {
  const p = document.createElementNS(svg.namespaceURI,"path");
  p.setAttribute("d", d);
  p.setAttribute("class", cls);
  svg.appendChild(p);
  return p;
}

function makePacket(label, cls) {
  const g = document.createElementNS(svg.namespaceURI,"g");
  const r = document.createElementNS(svg.namespaceURI,"rect");
  r.setAttribute("x",-50); r.setAttribute("y",-18);
  r.setAttribute("width",100); r.setAttribute("height",36);
  r.setAttribute("class", cls);
  g.appendChild(r);
  const t = document.createElementNS(svg.namespaceURI,"text");
  t.setAttribute("x",0); t.setAttribute("y",6); t.setAttribute("text-anchor","middle");
  t.setAttribute("class","small");
  t.textContent = label;
  g.appendChild(t);
  svg.appendChild(g);
  return g;
}

function animateAlong(pkt, path, dur) {
  const len = path.getTotalLength();
  return new Promise(res => {
    let start = null;
    function step(ts) {
      if (!start) start = ts;
      const t = Math.min(1,(ts-start)/dur);
      const pt = path.getPointAtLength(t*len);
      pkt.setAttribute("transform", `translate(${pt.x},${pt.y})`);
      if (t < 1) requestAnimationFrame(step);
      else res();
    }
    requestAnimationFrame(step);
  });
}

/* ----------------- Visual helpers for errors/discard/buffer ----------------- */
function showLostVisual(i) {
  const sy = layout.yStart + i*layout.gap;
  const midX = (210+790)/2;
  const midY = sy + 20;
  addPath(`M 210 ${sy} L ${midX} ${midY}`, "pathErr");
  drawText("✖", midX, midY-5, "errX");
  drawText("FRAME LOST", midX+18, midY+18, "errLabel");
}
function showDiscarded(i) {
  const y = layout.yStart + i*layout.gap + 12;
  drawText("DISCARDED", 720, y, "small");
}
function showBuffered(i) {
  const y = layout.yStart + i*layout.gap + 12;
  drawText("BUFFERED", 720, y, "small");
}

/* ----------------- STOP & WAIT ----------------- */
async function runSW(N,err) {
  for (let i=0;i<N;i++) {
    if (!running) return;
    const dpath = addPath(dataPath(i),"pathData");
    const pkt = makePacket("Frame "+i,"pktRect");
    await animateAlong(pkt, dpath, TIME.FRAME);

    if (err===i) {
      pkt.remove();
      showLostVisual(i);
      await sleep(TIME.TIMEOUT);

      const rpPath = addPath(dataPath(i),"pathData");
      const rp = makePacket("Re-"+i,"pktRect");
      await animateAlong(rp, rpPath, TIME.FRAME);

      await sleep(TIME.PROC);
      const ackP = addPath(ackPath(i),"pathAck");
      const ack = makePacket("ACK "+i,"pktAck");
      await animateAlong(ack, ackP, TIME.ACK);

      rp.remove(); ack.remove();
      continue;
    }

    await sleep(TIME.PROC);
    const ackP = addPath(ackPath(i),"pathAck");
    const ack = makePacket("ACK "+i,"pktAck");
    await animateAlong(ack, ackP, TIME.ACK);

    pkt.remove(); ack.remove();
  }
}

/* ----------------- GO-BACK-N (textbook ARQ + reliable animation) ----------------- */
async function runGBN(N, W, err) {
  let base = 0;
  let next = 0;
  let expected = 0;
  let timer = null;
  const lostOnce = new Set();

  // sendRound tags transmissions to prevent duplicate processing
  let sendRound = 0;
  const handledRounds = new Array(N).fill(-1);
  let inRetransmit = false;

  function clearTimer() {
    if (timer) { clearTimeout(timer); timer = null; }
  }

  function startTimer() {
    clearTimer();
    timer = setTimeout(async () => {
      if (!running) return;

      // show timeout flash
      const y = layout.yStart + base * layout.gap + 40;
      const tl = document.createElementNS(svg.namespaceURI, "text");
      tl.setAttribute("x", 500);
      tl.setAttribute("y", y);
      tl.setAttribute("class", "small");
      tl.setAttribute("fill", "#b33");
      tl.textContent = "TIMEOUT";
      svg.appendChild(tl);
      await sleep(450);
      tl.remove();

      // begin retransmit round
      sendRound++;
      inRetransmit = true;

      const to = Math.min(N, base + W);
      for (let i = base; i < to; i++) {
        if (!running) break;
        const p = addPath(dataPath(i), "pathData");
        const pkt = makePacket("Re-" + i, "pktRect");
        await animateAlong(pkt, p, TIME.FRAME);
        pkt.remove();

        // process retransmitted arrival (tagged with current round)
        await receiverArrival(i, true, sendRound);
      }

      inRetransmit = false;
      if (base < next) startTimer();
    }, TIME.TIMEOUT);
  }

  async function receiverArrival(i, isRetransmit=false, round=0) {
    // ignore already-handled (seq,round)
    if (handledRounds[i] >= round) return;
    handledRounds[i] = round;

    // simulate loss only on original send (round 0), only once
    if (!isRetransmit && i === err && !lostOnce.has(i)) {
      lostOnce.add(i);
      showLostVisual(i);
      return;
    }

    // expected check: GBN discards out-of-order
    if (i !== expected) {
      // show discard for original sends only; retransmit that arrives out-of-order should not be discarded
      if (!isRetransmit) showDiscarded(i);
      return;
    }

    // accept in-order
    expected++;
    await sleep(TIME.PROC);

    // cumulative ACK for last in-order (i)
    const ap = addPath(ackPath(i), "pathAck");
    const ack = makePacket("ACK " + i, "pktAck");
    await animateAlong(ack, ap, TIME.ACK);
    ack.remove();

    // update base using cumulative ack semantics (ack for i => base = i+1)
    base = Math.max(base, expected);

    // timer management
    if (base === next) clearTimer();
    else {
      // don't start timer while we're retransmitting
      if (!inRetransmit) startTimer();
    }
  }

  // sender main loop
  while (base < N && running) {
    while (next < N && next < base + W && running) {
      const seq = next;
      const myRound = sendRound; // tag with current round
      const p = addPath(dataPath(seq), "pathData");
      const pkt = makePacket("F" + seq, "pktRect");

      animateAlong(pkt, p, TIME.FRAME).then(async () => {
        pkt.remove();
        if (!running) return;
        // deliver arrival tagged with the round captured when sent
        await receiverArrival(seq, false, myRound);
      });

      if (base === next) startTimer();
      next++;
      await sleep(TIME.GAP);
    }

    await sleep(150);
  }

  clearTimer();
}

/* ----------------- SELECTIVE REPEAT (textbook ARQ + buffering + per-frame timers) ----------------- */
async function runSR_final(N, W, err) {
  // Sender state
  let base = 0;
  let next = 0;
  const acked = new Array(N).fill(false);
  const timers = {};       // per-frame timers
  const sendRound = new Array(N).fill(0); // not strictly needed but may help debugging

  // Receiver state
  const buffer = {};       // buffered out-of-order frames
  let expected = 0;
  const lostOnce = new Set();

  function clearTimer(i) { if (timers[i]) { clearTimeout(timers[i]); timers[i] = null; } }

  function startTimer(i) {
    clearTimer(i);
    timers[i] = setTimeout(async () => {
      if (!running) return;
      // retransmit frame i only
      const p = addPath(dataPath(i), "pathData");
      const rp = makePacket("Re-" + i, "pktRect");
      await animateAlong(rp, p, TIME.FRAME);
      rp.remove();
      // when retransmit arrives, receiver processes it (retransmit should not be lost again)
      await srReceiverArrival(i, true);
      // restart timer if still unacked
      if (!acked[i]) startTimer(i);
    }, TIME.TIMEOUT);
  }

  function senderOnAck(i) {
    if (i >= 0 && i < N && !acked[i]) {
      acked[i] = true;
      clearTimer(i);
    }
  }

  async function srReceiverArrival(i, isRetransmit=false) {
    // simulate loss first time only (original send)
    if (!isRetransmit && i === err && !lostOnce.has(i)) {
      lostOnce.add(i);
      showLostVisual(i);
      return;
    }

    // processing delay
    await sleep(TIME.PROC);

    // send individual ACK visually (SR acknowledges each frame)
    const ap = addPath(ackPath(i), "pathAck");
    const ack = makePacket("ACK " + i, "pktAck");
    await animateAlong(ack, ap, TIME.ACK);
    ack.remove();

    // Buffer the frame (SR accepts out-of-order)
    buffer[i] = true;
    showBuffered(i);

    // Deliver contiguous frames from expected
    while (buffer[expected]) {
      delete buffer[expected];
      expected++;
    }

    // Notify sender of ACK (sender side clears timer & marks acked)
    senderOnAck(i);
  }

  // Sender main loop
  while (base < N && running) {
    while (next < N && next < base + W && running) {
      const seq = next;
      const p = addPath(dataPath(seq), "pathData");
      const pkt = makePacket("F" + seq, "pktRect");

      animateAlong(pkt, p, TIME.FRAME).then(async () => {
        pkt.remove();
        if (!running) return;
        await srReceiverArrival(seq, false);
      });

      // start per-frame timer
      startTimer(seq);
      next++;
      await sleep(TIME.GAP);
    }

    // advance base for consecutive acked frames
    while (base < N && acked[base]) {
      clearTimer(base);
      base++;
    }

    await sleep(150);
  }

  // cleanup timers
  for (let i=0;i<N;i++) clearTimer(i);
}

/* ----------------- SLIDING WINDOW (REAL FLOW CONTROL - FIXED) -----------------
   - No retransmission
   - Loss freezes the window (sender waits for missing ACK)
   - If no error selected (ERR === null), sender will wait for in-flight ACKs and continue
------------------------------------------------------------------------- */
async function runSlidingWindow(N, W, err) {
  let base = 0;
  let next = 0;
  const acked = new Array(N).fill(false);
  const lostOnce = new Set();

  async function sendFrame(i) {
    const p = addPath(dataPath(i), "pathData");
    const pkt = makePacket("F" + i, "pktRect");
    await animateAlong(pkt, p, TIME.FRAME);

    // LOSS case (only once) — only trigger if err is a number
    if (err !== null && err !== undefined && err === i && !lostOnce.has(i)) {
      lostOnce.add(i);
      pkt.remove();
      showLostVisual(i);
      return; // no ACK, no retransmission
    }

    pkt.remove();

    // Receiver delay
    await sleep(TIME.PROC);

    // Send ACK back
    const ap = addPath(ackPath(i), "pathAck");
    const ack = makePacket("ACK " + i, "pktAck");
    await animateAlong(ack, ap, TIME.ACK);
    ack.remove();

    acked[i] = true;
  }

  while (base < N && running) {
    // send while window allows
    if (next < N && next < base + W && running) {
      // fire-and-forget sending (ack will be set later)
      sendFrame(next);
      next++;
      await sleep(TIME.GAP);
      // continue loop to let ACKs arrive in parallel
      continue;
    }

    // Advance base for consecutive acked frames
    while (base < N && acked[base]) {
      base++;
    }

    // If window is full (next >= base+W) and the base is not acked yet,
    // we must WAIT here until acked[base] becomes true (i.e., ACK arrives).
    // Do NOT return/stop the whole sim — block non-busy until ACK or stop.
    if (next >= base + W && !acked[base]) {
      // Wait until either ACK arrives or simulation stops.
      // Sleep in small intervals to remain responsive.
      while (running && !acked[base]) {
        await sleep(120);
      }
      // after the ACK arrives (or running==false) loop continues and base will advance
      continue;
    }

    // Small idle wait to avoid tight loop
    await sleep(150);
  }
}



/* ----------------- Controller ----------------- */
async function startSim() {
  if (!startBtn || !simArea) return;
  if (running) return;
  running = true;
  startBtn.disabled = true;
  resetBtn.disabled = false;

  try {
    makeCanvas();

    const proto = document.getElementById("protocol").value;
    const N = Math.max(1, Math.min(12, parseInt(document.getElementById("totalFrames").value||"8")));
    const W = Math.max(1, Math.min(6, parseInt(document.getElementById("windowSize").value||"3")));
    const Eraw = document.getElementById("errorFrame").value.trim();
    const ERR = Eraw==="" ? null : parseInt(Eraw);

    if (proto === "sw") {
      await runSW(N, ERR);
    } else if (proto === "gbn") {
      await runGBN(N, W, ERR);
    } else if (proto === "sr") {
      await runSR_final(N, W, ERR);
    } else if (proto === "sld") {
      await runSlidingWindow(N, W, ERR);
    } else {
      alert("Select protocol");
    }
  } catch (e) {
    console.error("Simulation error:", e);
  } finally {
    running = false;
    startBtn.disabled = false;
  }
}

function resetSim() {
  running = false;
  if (simArea) simArea.innerHTML = '<p class="hint">Select protocol and start simulation.</p>';
  if (startBtn) startBtn.disabled = false;
  if (resetBtn) resetBtn.disabled = true;
}

if (startBtn) startBtn.onclick = startSim;
if (resetBtn) resetBtn.onclick = resetSim;
