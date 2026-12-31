"use strict";
const byId = id => document.getElementById(id);
const armLabels = {
  "dense_default": "Dense (default)",
  "dense_default_fast": "Dense (default, optimized)",
  "dense_tf32": "Dense (FP32/TF32)",
  "dense_tf32_fast": "Dense (FP32/TF32, optimized)",
  "original_focus": "Fixed-budget Focus",
  "original_focus_fast": "Fixed-budget Focus (optimized)",
  "latest": "Focus-aViT",
  "uiid1_reset": "U-IID 1 glimpse (reset)",
  "uiid3_reset": "U-IID 3 glimpses (reset)",
  "uiid3_carry": "U-IID 3 glimpses (carry)",
  "obj_tile_mask_proxy": "Object-tile mask proxy",
  "obj_tile_detector": "Object-tile YOLO + tracker",
  "anchor_none": "Anchor, no guard",
  "noanchor_none": "No anchor, no guard",
  "anchor_strict_off": "Anchor, strict, recovery off",
  "anchor_strict_on": "Anchor, strict, recovery on",
  "noanchor_strict_off": "No anchor, strict, recovery off",
  "noanchor_strict_on": "No anchor, strict, recovery on",
  "anchor_partial_off": "Anchor, partial, recovery off",
  "noanchor_partial_off": "No anchor, partial, recovery off",
  "noanchor_partial_on": "No anchor, partial, recovery on",
  "random_membership": "Random membership",
  "periodic_membership": "Periodic membership"
};
const armLabel = key => armLabels[key] || key;

const number = (value, digits = 2) => value === "" || value == null ? "—" : Number(value).toFixed(digits);
async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Could not load " + path);
  return response.json();
}
function draw(canvas, objects, boxes) {
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e9edf1";
  ctx.fillRect(0, 0, 720, 720);
  objects.forEach(([x,y,w,h], i) => {
    ctx.fillStyle = ["#cf7758", "#5884b8"][i];
    ctx.beginPath(); ctx.roundRect(x,y,w,h,18); ctx.fill();
  });
  ctx.strokeStyle = "#233d61";
  ctx.lineWidth = 1.25;
  boxes.forEach(([x,y,s]) => ctx.strokeRect(x+.5,y+.5,s,s));
}
async function demo() {
  const data = await load("assets/planner-demo.json");
  const slider = byId("frame"), play = byId("play");
  let timer = null;
  function render() {
    const frame = data.frames[Number(slider.value)];
    draw(byId("dense-canvas"), frame.objects, data.dense);
    draw(byId("mask-canvas"), frame.objects, frame.mask);
    byId("dense-count").textContent = data.dense.length;
    byId("mask-count").textContent = frame.mask.length;
    byId("frame-number").textContent = Number(slider.value)+1;
    byId("saving").textContent = (100*(1-frame.mask.length/data.dense.length)).toFixed(1) + "% fewer tokens";
  }
  slider.addEventListener("input", render);
  play.addEventListener("click", () => {
    if (timer !== null) { clearInterval(timer); timer=null; play.textContent="Play"; }
    else { timer=setInterval(() => { slider.value=(Number(slider.value)+1)%data.frames.length; render(); }, 500); play.textContent="Pause"; }
  });
  render();
}
function options(element, values) {
  element.replaceChildren(...values.map(([value,label]) => new Option(label,value)));
}
function svg(tag, attrs, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs).forEach(([key,value]) => node.setAttribute(key,value));
  if(text != null) node.textContent=text;
  return node;
}
async function explorer() {
  const groups = await load("assets/results.json");
  const study=byId("study"), dataset=byId("dataset"), gpu=byId("gpu"), axis=byId("axis");
  options(study, groups.map((g,i)=>[i,g.label]));
  const selected = () => groups[Number(study.value)];
  function filter() {
    options(dataset, [...new Set(selected().rows.map(r=>r.dataset))].map(v=>[v,v.toUpperCase()]));
    filterGPU();
  }
  function filterGPU() {
    options(gpu, [...new Set(selected().rows.filter(r=>r.dataset===dataset.value).map(r=>r.gpu || "Local RTX 3050"))].map(v=>[v,v]));
    render();
  }
  function render() {
    const qualityKey = dataset.value==="davis" ? "JF" : "J";
    const rows=selected().rows.filter(r=>r.dataset===dataset.value && (r.gpu||"Local RTX 3050")===gpu.value);
    const table=byId("explorer-table").querySelector("tbody");
    table.replaceChildren();
    for (const row of rows) {
      const tr=document.createElement("tr");
      [armLabel(row.arm), number(row[qualityKey]), number(row.tokens,1), number(row.step_ms), number(row.host_ms)].forEach((value,i)=>{
        const cell=document.createElement(i===0?"th":"td"); if(i===0) { cell.scope="row"; cell.title=row.arm; } cell.textContent=value; tr.append(cell);
      });
      table.append(tr);
    }
    byId("study-caption").textContent=dataset.value.toUpperCase()+" "+(qualityKey === 'JF' ? 'J&F' : 'J')+" (%) · "+gpu.value;
    byId("source").href="https://github.com/theRajeshReddy/focus-avit/blob/main/"+selected().source;
    const points=rows.filter(r=>r[axis.value] && r[qualityKey]).map(r=>({x:+r[axis.value],y:+r[qualityKey],name:r.arm}));
    const chart=byId("chart"); chart.replaceChildren();
    if(!points.length) { chart.textContent="No archived values for this selection."; return; }
    const minX=Math.min(...points.map(p=>p.x)), maxX=Math.max(...points.map(p=>p.x));
    const minY=Math.min(...points.map(p=>p.y)), maxY=Math.max(...points.map(p=>p.y));
    const dx=Math.max(maxX-minX,1), dy=Math.max(maxY-minY,1);
    const x=v=>85+(v-minX+dx*.08)/(dx*1.16)*570;
    const y=v=>270-(v-minY+dy*.12)/(dy*1.24)*210;
    const plot=svg("svg",{viewBox:"0 0 720 330",role:"img","aria-label":qualityKey+" versus "+axis.selectedOptions[0].text});
    for(let i=0;i<=4;i++){
      let yy=60+i*52.5, xx=85+i*142.5;
      plot.append(svg("line",{x1:85,y1:yy,x2:655,y2:yy,stroke:"#dce3ed"}));
      plot.append(svg("text",{x:75,y:yy+4,"text-anchor":"end",class:"tick"},(minY+dy*1.12-i*(dy*1.24)/4).toFixed(1)));
      plot.append(svg("text",{x:xx,y:290,"text-anchor":"middle",class:"tick"},(minX-dx*.08+i*dx*1.16/4).toFixed(dx < 5 ? 1 : 0)));
    }
    plot.append(svg("text",{x:370,y:320,"text-anchor":"middle",class:"tick"},axis.selectedOptions[0].text));
    plot.append(svg("text",{x:10,y:27,class:"tick"},qualityKey+" (%)"));
    // Group identical coordinates without shifting or altering archived values.
    const groups = new Map();
    points.forEach(p => {
      const key = JSON.stringify([p.x,p.y]);
      if (!groups.has(key)) groups.set(key,{...p,names:[]});
      groups.get(key).names.push(p.name);
    });
    groups.forEach(p=>{
      const latest=p.names.includes("latest");
      const names=p.names.map(armLabel).join(", ");
      const c=svg("circle",{cx:x(p.x),cy:y(p.y),r:latest?8:6,fill:latest?"#b45309":"#1e40af",opacity:"0.86",tabindex:"0","aria-label":names});
      c.append(svg("title",{},names+": "+p.x.toFixed(2)+", "+p.y.toFixed(2)));
      const show=()=>byId("point-detail").textContent=names+" · "+p.x.toFixed(2)+" · "+p.y.toFixed(2);
      c.addEventListener("focus",show); c.addEventListener("pointerenter",show); c.addEventListener("click",show);
      plot.append(c);
    });
    chart.append(plot);
    const legend=document.createElement("p");
    legend.className="note";
    legend.textContent="● Orange: Focus-aViT   ·   ● Blue: comparison methods. Coincident points list all methods.";
    chart.append(legend);
    const detail=document.createElement("p"); detail.id="point-detail"; detail.className="note"; detail.textContent="Focus or hover over a point to see the method and values."; chart.append(detail);
  }
  study.addEventListener("change",filter); dataset.addEventListener("change",filterGPU); gpu.addEventListener("change",render); axis.addEventListener("change",render);
  filter();
}
demo().catch(error=>byId("saving").textContent=error.message);
explorer().catch(error=>byId("chart").textContent=error.message);
byId("copy").addEventListener("click",async()=>{
  try { await navigator.clipboard.writeText(byId("bibtex").textContent); byId("copy-status").textContent="Copied."; }
  catch { byId("copy-status").textContent="Select and copy the citation below."; }
});
