(() => {
'use strict';
const plainMark = { family:'Edge Ilford', browserFamily:'Consolas, monospace', weight:700, x:12.6, y:1.7, size:1.45, max:24 };
const simple = {
  'simple-color': { base:[26, 23, 21], edgeInk:'#d09857', grain:.72, mark:plainMark },
  'simple-bw': { base:[26, 26, 27], edgeInk:'#c1c1bc', grain:.82, monochromeDemo:true, mark:plainMark },
  'simple-ilford': { base:[24, 24, 25], edgeInk:'#d3d1cb', grain:.8, monochromeDemo:true,
    mark:{ ...plainMark, x:5.8, y:1.84, size:1.71, max:29, spacing:.28 } },
  'simple-kodak': { base:[27, 23, 20], edgeInk:'#d79554', grain:.85,
    mark:{ ...plainMark, family:'Edge Grotesk', browserFamily:'Arial, sans-serif', x:9.1, y:1.82, size:1.72, max:26 } },
  'simple-fuji': { base:[24, 24, 22], edgeInk:'#bba47a', grain:.87, stripes:['#aa5354', '#708756'],
    mark:{ ...plainMark, family:'Edge DIN', browserFamily:'Bahnschrift, sans-serif', x:11, y:1.82, size:1.44, max:24 } }
};

function createFilmEdge({ unit:u, columns, createCanvas, families = {} }) {
  const rowHeight = 35 * u;
  const assert = {
    ok(value) { if (!value) throw new RangeError('Invalid film edge payload'); },
    equal(actual, expected) { if (actual !== expected) throw new RangeError('Invalid film edge geometry or payload'); }
  };
  // Kodak Fig. 5: entry, product/generation, frame/half-frame, parity, exit.
  const clock = '111110' + '10'.repeat(10) + '1' + '0111';
  const bits = (value, count) => value.toString(2).padStart(count, '0');
  function dxData([product, variant], frame, half) {
    assert.ok(product >= 0 && product < 128 && variant >= 0 && variant < 16 && frame >= 0 && frame < 64);
    const payload = bits(product, 7) + bits(variant, 4) + bits(frame, 6) + Number(half);
    const parity = [...payload].reduce((sum, bit) => sum ^ Number(bit), 0);
    return '101010' + payload.slice(0, 7) + '0' + payload.slice(7) + '0' + parity + '0101';
  }
  function checkCode(profile, frame, half) {
    const code = dxData(profile.dx, frame, half);
    assert.equal(code.length, 31);
    assert.equal(parseInt(code.slice(6, 13), 2), profile.dx[0]);
    assert.equal(parseInt(code.slice(14, 18), 2), profile.dx[1]);
    assert.equal(parseInt(code.slice(18, 24), 2), frame);
    assert.equal(Number(code[24]), Number(half));
    assert.equal([...code.slice(6, 27)].reduce((sum, bit) => sum + Number(bit), 0) % 2, 0);
  }
  function carrier(profile) {
    const texture = createCanvas(Math.ceil(columns * 38 * u), Math.ceil(rowHeight));
    const ctx = texture.getContext('2d'), pixels = ctx.createImageData(texture.width, texture.height);
    let seed = 0x8922abdc;
    for (let y = 0; y < texture.height; y++) {
      for (let x = 0; x < texture.width; x++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const grain = ((seed >>> 24) - 127.5) / 37 * profile.grain;
        const edge = Math.min(y, texture.height - y) < 2 ? -8 : 0;
        const light = Math.sin(x / 215 + y / 42) * 1.8 + Math.cos(y / texture.height * Math.PI * 2) * 2.8;
        const variation = light + grain + edge;
        const cell = (y * texture.width + x) * 4;
        for (let ch = 0; ch < 3; ch++) pixels.data[cell + ch] = profile.base[ch] + variation;
        pixels.data[cell + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    if (profile.stripes) {
      const [red, green] = profile.stripes;
      if (profile.edgeStyle === 'fuji-200') {
        ctx.fillStyle = green;
        ctx.fillRect(0, 2.81 * u, texture.width, .25 * u);
        ctx.fillStyle = red;
        for (let x = .6; x < columns * 38; x += 9.5) {
          for (const y of [2.47, 3.17]) ctx.fillRect(x * u, y * u, 6.1 * u, .20 * u);
        }
        return texture;
      }
      ctx.fillStyle = red;
      for (const y of [2.44, 32.52]) ctx.fillRect(0, y * u, texture.width, .25 * u);
      ctx.fillStyle = green;
      for (const y of [2.79, 32.13]) {
        for (let x = 1.2; x < columns * 38; x += 9.5) ctx.fillRect(x * u, y * u, 5.4 * u, .28 * u);
      }
    }
    return texture;
  }
  function codeTracks(ctx, data, x, y, height, pitch = .423) {
    const cell = pitch * u, track = height / 2 * u;
    for (const [row, trackBits] of [clock, data].entries()) {
      for (let start = 0; start < trackBits.length;) {
        if (trackBits[start] === '0') { start++; continue; }
        let end = start + 1;
        while (trackBits[end] === '1') end++;
        ctx.fillRect(x + start * cell, y + row * track, (end - start) * cell, track + .1);
        start = end;
      }
    }
  }
  function cutHole(ctx, x, y) {
    ctx.beginPath();
    ctx.roundRect(x, y, 1.981 * u, 2.794 * u, .41 * u);
    ctx.fillStyle = '#050505';
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 130, 122, .16)';
    ctx.lineWidth = .75;
    ctx.stroke();
  }
  function edgeText(ctx, value, x, y, { family, size, weight = 400, width = 1, spacing = 0, max = 38 }) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width, 1);
    ctx.font = `${weight} ${size * u}px "${families[family] || family}"`;
    ctx.letterSpacing = `${spacing}px`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, 0, 0, max * u);
    ctx.restore();
  }
  function drawLeaderMark(ctx, end, profile) {
    if (profile.unmarked || !profile.edgeText) return;
    ctx.save();
    ctx.fillStyle = profile.edgeInk;
    ctx.globalAlpha = .42;
    const family = profile.mark?.family || (profile.monochromeDemo ? 'Edge Ilford' : 'Edge Grotesk');
    edgeText(ctx, profile.edgeText, end - 13.5 * u, 1.86 * u, { family, size:1.40, weight:600, max:12 });
    ctx.restore();
  }
  function arrow(ctx, x, y) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + .76 * u);
    ctx.lineTo(x + 1.04 * u, y + .38 * u);
    ctx.closePath();
    ctx.fill();
  }
  function kodakFrame(profile, frame) {
    const number = (profile.edgeStart ?? 1) + frame - 1;
    return { number, code:number === -1 ? 63 : number, text:number === -1 ? '00' : String(number) };
  }
  function drawConsumerKodak(ctx, x, y, frame, profile, textStyle, numbered) {
    const { number, code, text } = kodakFrame(profile, frame);
    const colorPlus = profile.id === 'colorplus-200';
    const upper = colorPlus
      ? number === -1 ? '200-8 KODAK'
        : profile.edgeStart === -1 && number < 2 ? ''
        : number % 4 === 3 ? 'KODAK FILM' : 'KODAK 200-8'
      : number % 2 ? 'GC 400 KODAK' : 'KODAK GC 400';
    if (numbered) edgeText(ctx, text, x + (colorPlus ? 10.1 : 1.1) * u, y + 1.86 * u, { ...textStyle, size:1.59 });
    if (upper) edgeText(ctx, upper, x + (colorPlus ? 18.5 : 8.7) * u, y + 1.86 * u,
      { ...textStyle, size:1.68, width:colorPlus ? .98 : .90 });

    for (const half of [false, true]) {
      const lowerNumber = (colorPlus ? 8.35 : 1.05) + (half ? 19 : 0);
      if (numbered) {
        if (half) ctx.fillRect(x + (lowerNumber - 1.25) * u, y + 33.59 * u, .81 * u, .15 * u);
        edgeText(ctx, `${text}${half ? 'A' : ''}`, x + lowerNumber * u, y + 34.48 * u,
          { ...textStyle, size:half ? 1.26 : 1.62 });
      }
      if (code < 64) {
        checkCode(profile, code, half);
        codeTracks(ctx, dxData(profile.dx, code, half), x + (lowerNumber + (colorPlus ? 3.25 : 2.85)) * u,
          y + 32.84 * u, 2.02, colorPlus ? .40 : .425);
      }
    }
  }
  function drawEdgePrint(ctx, x, y, frame, profile, omitLabel, numbered = true) {
    if (profile.unmarked) return;
    ctx.save();
    const gold = profile.id === 'gold-200', portra = profile.id === 'portra-400';
    const hp5 = profile.id === 'hp5-plus', fuji = profile.id === 'fuji-400';
    const grotesk = { family: 'Edge Grotesk', size:1.77, weight:700 };
    const din = { family:'Edge DIN', size:1.27, weight:600 };
    const ilford = { family:'Edge Ilford', size:1.92, spacing:.23 };
    ctx.fillStyle = profile.edgeInk;
    ctx.globalAlpha = .88 + (frame % 4) * .021;
    if (profile.edgeStyle === 'consumer-kodak') {
      drawConsumerKodak(ctx, x, y, frame, profile, grotesk, numbered);
      ctx.restore();
      return;
    }
    if (profile.template) {
      const mono = { ...ilford, weight:700, size:1.45, spacing:.30 };
      const mark = profile.mark;
      if (!omitLabel) edgeText(ctx, profile.edgeText, x + mark.x * u, y + mark.y * u, mark);
      if (numbered) {
        arrow(ctx, x + 6.5 * u, y + 33.3 * u);
        edgeText(ctx, `${frame}A`, x + 8 * u, y + 34.21 * u, { ...mono, size:1.05 });
        edgeText(ctx, String(frame), x + 27 * u, y + 34.27 * u, mono);
      }
      ctx.restore();
      return;
    }
    if (gold) {
      if (numbered) edgeText(ctx, String(frame), x + 8.9 * u, y + 1.91 * u, { ...grotesk, size:1.52 });
      edgeText(ctx, profile.edgeText, x + 14.85 * u, y + 1.79 * u, { ...grotesk, size:1.57, width:1.04 });
    } else if (portra) {
      if (numbered) edgeText(ctx, String(frame), x + 5.6 * u, y + 1.91 * u, { ...grotesk, size:1.6 });
      const markX = x + 14.6 * u;
      edgeText(ctx, 'KODAK', markX, y + 1.90 * u, { ...grotesk, size:1.74, spacing:.06 });
      edgeText(ctx, 'PORTRA 400', markX + 7.12 * u, y + 1.90 * u, { ...grotesk, size:1.74, weight:400 });
    } else if (profile.edgeStyle === 'ilford-xp2') {
      edgeText(ctx, profile.edgeText, x + 12.6 * u, y + 1.88 * u, { ...ilford, weight:700, size:1.67 });
    } else if (hp5) {
      edgeText(ctx, profile.edgeText, x + 12.2 * u, y + 2.03 * u, ilford);
    } else if (fuji) {
      if (numbered) edgeText(ctx, String(frame), x + 1.45 * u, y + 2.00 * u, { ...din, size:2.02, weight:700 });
      edgeText(ctx, '400', x + 11.52 * u, y + 1.92 * u, din);
      if (numbered) edgeText(ctx, `${frame}A`, x + 20.42 * u, y + 1.90 * u, { ...din, size:1.48 });
      edgeText(ctx, profile.edgeText, x + 30.15 * u, y + 1.95 * u, din);
    } else if (profile.edgeStyle === 'fuji-200') {
      if (numbered) edgeText(ctx, String(frame), x + 1.45 * u, y + 1.92 * u, { ...din, size:1.72 });
      edgeText(ctx, profile.edgeText, x + 11.52 * u, y + 1.92 * u, { ...din, size:1.36 });
      if (numbered) edgeText(ctx, `${frame}A`, x + 23.8 * u, y + 1.92 * u, { ...din, size:1.31 });
      edgeText(ctx, 'CA24', x + 31 * u, y + 1.92 * u, din);
    }
    for (let half = 0; half < 2; half++) {
      const slot = x + half * 19 * u;
      const xp2 = profile.edgeStyle === 'ilford-xp2';
      const offset = xp2 ? 1.15 : hp5 ? 5.15 : fuji ? 5.5 : 4.8;
      if (frame < 64) {
        checkCode(profile, frame, !!half);
        codeTracks(ctx, dxData(profile.dx, frame, !!half), slot + offset * u, y + 32.83 * u, hp5 ? 2.11 : 1.93);
      }
      if (!numbered) continue;
      const numeral = hp5 ? { ...ilford, size:half ? 1.15 : 2.10, weight:700, spacing:0 }
        : fuji ? { ...din, size:half ? 1.24 : 1.85 } : { ...grotesk, size:half ? 1.20 : 1.63 };
      if (xp2) {
        if (half) arrow(ctx, slot + 14.55 * u, y + 33.29 * u);
        edgeText(ctx, `${frame}${half ? 'A' : ''}`, slot + (half ? 15.7 : 16.55) * u, y + 34.43 * u,
          { ...ilford, size:half ? 1.04 : 1.59, weight:700, max:3.0 });
      } else {
        if (half && !gold) arrow(ctx, slot + .29 * u, y + 33.33 * u);
        edgeText(ctx, `${frame}${half ? 'A' : ''}`, slot + (half && !gold ? 1.5 : .56) * u, y + 34.43 * u, numeral);
      }
    }
    ctx.restore();
  }
  return { carrier, cutHole, drawEdgePrint, drawLeaderMark, dxData, kodakFrame, clock };
}


const families = { 'Edge Grotesk':'Arial', 'Edge DIN':'Bahnschrift', 'Edge Ilford':'Consolas' };
const offsets = [
  [[0, 0, .34], [13, -1, -.38], [-10, 6, .20], [5, 0, -.43]],
  [[7, -2, -.26], [-10, 4, .32], [12, 2, -.35], [-4, 3, .28]],
  [[-9, 3, .20], [6, 1, -.27], [1, 5, -.14], [-13, 0, .38]],
  [[11, 0, -.34], [4, 3, -.19], [-10, -1, .35], [7, 4, -.31]],
  [[-12, 5, .37], [7, 1, .13], [-4, 3, -.43], [14, 3, .24]]
];
const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
const leaderVariants = ['Soft edge', 'Slanted edge', 'Bowed edge', 'Narrow strike', 'Wide wash'];
const leaderProfiles = [
  v => .34 + .028 * Math.sin(v * 8) + .014 * Math.sin(v * 22),
  v => .42 + (v - .5) * .39 + .028 * Math.sin(v * 10),
  v => .26 + .38 * Math.sin(v * Math.PI) + .02 * Math.sin(v * 18),
  v => .19 + .05 * Math.cos(v * 8) + .018 * Math.sin(v * 22),
  v => .62 + .12 * Math.cos(v * 7) + .045 * Math.sin(v * 16)
];

function burnedLeader(slots, bw, variant) {
  const samplesPerFrame = 96;
  const canvas = canvasOf(slots * samplesPerFrame, 88);
  const ctx = canvas.getContext('2d');
  const raster = ctx.createImageData(canvas.width, canvas.height);
  const ramp = bw
    ? [[90, 85, 79, 0], [134, 130, 125, 115], [186, 183, 178, 221], [239, 237, 233, 252], [249, 248, 245, 255]]
    : [[114, 35, 21, 0], [140, 53, 26, 130], [237, 142, 69, 229], [255, 227, 175, 252], [255, 249, 229, 255]];
  for (let y = 0; y < canvas.height; y++) {
    const v = y / (canvas.height - 1);
    const spread = leaderProfiles[variant](v);
    for (let x = 0; x < canvas.width; x++) {
      const fromEnd = (canvas.width - x - 1) / samplesPerFrame;
      const exposure = Math.max(0, Math.min(4, (fromEnd - .065) / spread * 4));
      const lower = Math.min(3, Math.floor(exposure));
      const mix = exposure - lower;
      const index = (y * canvas.width + x) * 4;
      for (let channel = 0; channel < 4; channel++) {
        raster.data[index + channel] = ramp[lower][channel] * (1 - mix) + ramp[lower + 1][channel] * mix;
      }
    }
  }
  ctx.putImageData(raster, 0, 0);
  return canvas;
}

function scanBurnEdges(image, preferredSide, turns) {
  const aspect = image.width / image.height;
  if (aspect < 1.42 || aspect > 1.60) return null;
  const width = 128, height = 88;
  const sample = canvasOf(width,height);
  const ctx = sample.getContext('2d', {willReadFrequently:true});
  if (turns === 2) {
    ctx.translate(width,height);
    ctx.rotate(Math.PI);
  }
  ctx.drawImage(image,0,0,width,height);
  const {data} = ctx.getImageData(0,0,width,height);
  sample.width = sample.height = 0;

  for (const side of [preferredSide, preferredSide === 'left' ? 'right' : 'left']) {
    const edges = findBurnTransition(data,width,height,side === 'left');
    if (edges) return {side,edges};
  }
  return null;
}

function findBurnTransition(data,width,height,fromLeft) {
  // Require a clipped band, a narrow warm fringe, and darker image detail
  // in a consistent position along nearly the full height of the scan.
  const column = distance => fromLeft ? distance : width-1-distance;
  const warmRows = [], abruptRows = [];
  for (let y = 0; y < height; y++) {
    const offset = y*width*4;
    let end = 0;
    while (end < width) {
      const i = offset+column(end)*4;
      if (Math.min(data[i],data[i+1],data[i+2]) < 246) break;
      end++;
    }
    if (end < 10 || end > 96) continue;
    let warm = false, dark = false, abrupt = false;
    for (let x = end; x < end+7; x++) {
      const i = offset+column(x)*4;
      const brightness = data[i]+data[i+1]+data[i+2];
      if (warm && brightness < 550) dark = true;
      if (x < end+4 && brightness < 550) abrupt = true;
      warm ||= x < end+4 && data[i] >= 155 && data[i]-data[i+2] >= 32;
    }
    const fringe = warm && dark;
    if (fringe) warmRows.push({y,end});
    if (abrupt) abruptRows.push({y,end,fringe});
  }
  let edge = alignedBurnRows(warmRows,height,.64,9);
  if (!edge) {
    // A clipped, nearly straight exposure edge can lose most of its colored fringe in a scan.
    // Require an abrupt transition across almost the whole frame and some surviving warm fringe.
    edge = alignedBurnRows(abruptRows,height,.88,2);
    if (!edge || edge.filter(row => row.fringe).length < height*.18) return null;
  }

  return [edge[0],edge.at(-1)].map(({y,end}) => {
    const texture = canvasOf(width,1);
    const context = texture.getContext('2d');
    const row = context.createImageData(width,1);
    row.data.set(data.subarray(y*width*4,(y+1)*width*4));
    for (let x = end; x < width; x++) row.data[column(x)*4+3] = 255*Math.max(0,1-(x-end)/4);
    context.putImageData(row,0,0);
    return texture;
  });
}

function alignedBurnRows(rows,height,coverage,tolerance) {
  if (rows.length < height*coverage) return null;
  const middle = rows.map(({end}) => end).sort((a,b)=>a-b)[Math.floor(rows.length/2)];
  const aligned = rows.filter(({end}) => Math.abs(end-middle) <= tolerance);
  return aligned.length >= height*coverage && aligned[0].y <= 6 && aligned.at(-1).y >= height-7 ? aligned : null;
}

function extendScanBurn(ctx, {side,edges}, image, slotLeft, slotRight, stripHeight, x, y, width, height) {
  const scale = Math.min(width/image.width,height/image.height);
  const photoWidth = image.width*scale, photoHeight = image.height*scale;
  const photoX = x+(width-photoWidth)/2, photoY = y+(height-photoHeight)/2;
  const bottom = photoY+photoHeight;
  const overlap = photoHeight/60;
  const photoRight = photoX+photoWidth;
  ctx.fillStyle = '#fff';
  if (side === 'left') ctx.fillRect(slotLeft,0,photoX-slotLeft+overlap,stripHeight);
  else ctx.fillRect(photoRight-overlap,0,slotRight-photoRight+overlap,stripHeight);
  // Underlap the photograph so anti-aliasing at the join does not leave a dark seam.
  ctx.drawImage(edges[0],photoX,0,photoWidth,photoY+overlap);
  ctx.drawImage(edges[1],photoX,bottom-overlap,photoWidth,stripHeight-bottom+overlap);
}

async function prepareWorkshopPrint(frames, {bw,signal,...geometry}) {
  const ends = new Map();
  const release = () => {
    for (const {bitmap,burn} of ends.values()) {
      bitmap.close();
      for (const edge of burn?.edges || []) edge.width = edge.height = 0;
    }
    ends.clear();
  };
  try {
    if (geometry.format === 'full' && !bw && frames.length) {
      for (const index of new Set([0,frames.length-1])) {
        if (signal?.aborted) break;
        const bitmap = await createImageBitmap(frames[index].blob);
        const end = {bitmap,burn:null};
        ends.set(index,end);
        if (!signal?.aborted) end.burn = scanBurnEdges(bitmap,index === 0 ? 'left' : 'right',frames[index].turns);
      }
    }
    const hasRealBurn = [...ends.values()].some(end => end.burn);
    const layout = workshopPrintLayout({...geometry,count:frames.length,hasRealBurn});
    return {layout,ends,release};
  } catch (error) {
    release();
    throw error;
  }
}

function workshopPrintLayout({ count, format, output, width, height, margin, header, footer, hasRealBurn = false, hideLeader = false }) {
  const half = format === 'half';
  const portrait = output === 'story';
  const pitch = half ? 19 : 38, opening = half ? 18 : 36;
  const max = (portrait ? 4 : 6) * (half ? 2 : 1);
  // Keep the same short leader in both orientations so the first strip shows more scans.
  const leader = !half && !hasRealBurn && !hideLeader && count >= 37 && count <= 39 ? Math.min(2, 40 - count) : 0;
  const slots = count + leader;
  const rows = Math.ceil(slots / max), gap = portrait ? 6 : 12;
  const first = header + 15;
  const gaps = Math.max(0, rows - 1) * gap;
  const maxUnit = (width - margin * 2 - 12) / (max * pitch);
  // The Story JPEG must fill a fixed canvas without cropping or stretching scans.
  const unit = portrait && rows ? Math.min(maxUnit, (height - footer - first - 15 - gaps) / (rows * 35)) : maxUnit;
  if (!(unit > 0)) throw Error('There are too many frames to fit this contact sheet.');
  const stripHeight = 35 * unit, stackHeight = rows * stripHeight + gaps;
  const sheetHeight = portrait ? height : Math.max(height, Math.ceil(first + stackHeight + 15 + footer));
  return { half, pitch, opening, max, leader, slots, rows, gap, unit, stripHeight, height:sheetHeight,
    startY:first + (sheetHeight - footer - first - 15 - stackHeight) / 2 };
}

async function drawWorkshopPrint(ctx, { frames, numbered, filmName, bw, orderNumber, rollIndex,
  width, layout, ends, signal, contain, catalog, rules }) {
  if (!frames.length || signal?.aborted) return;
  const { profile, label } = rules.findProfile(catalog, filmName, bw ? 'bw' : 'color');
  const { half, pitch, opening, max, leader, slots, rows, gap, unit, stripHeight, startY } = layout;
  const left = -max * pitch * unit / 2;
  const variant = rules.layoutForRoll(orderNumber, rollIndex);
  const timing = offsets[variant];
  const cache = new Map();
  const burn = leader ? burnedLeader(leader,bw,variant) : null;
  try {
    const consumerKodak = profile.edgeStyle === 'consumer-kodak';
    const startsAtZero = Boolean(leader || ends?.get(0)?.burn);
    const stock = { ...profile, ...(label && {edgeText:label.toUpperCase()}), ...(startsAtZero && consumerKodak && {edgeStart:0}) };
    const firstEdgeNumber = startsAtZero && !consumerKodak ? 0 : 1;
    for (let row = 0; row < rows; row++) {
      if (signal?.aborted) return;
      const start = row * max, count = Math.min(max, slots - start);
      const columns = half ? Math.ceil(count / 2) : count;
      const stripWidth = count * pitch * unit;
      if (!cache.has(columns)) {
        const painter = createFilmEdge({ unit, columns, createCanvas:canvasOf, families });
        cache.set(columns, { painter, texture:painter.carrier(stock) });
      }
      const { painter, texture } = cache.get(columns);
      const [dx, dy, tilt] = timing[row % timing.length];
      const angle = Math.max(-gap / (stripWidth * 2), Math.min(gap / (stripWidth * 2), tilt * Math.PI / 180));
      const right = left + stripWidth;
      ctx.save();
      try {
        ctx.translate(width / 2 + dx * .37, startY + row * (stripHeight + gap) + dy * .22);
        ctx.rotate(angle);
        ctx.beginPath();
        const cut = 0.15 + (row + variant) % 4 * .16;
        ctx.moveTo(left + cut * unit, 0);
        ctx.lineTo(right, 0);
        ctx.lineTo(right - cut * unit, stripHeight);
        ctx.lineTo(left, stripHeight);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(texture, left, 0, columns * 38 * unit, stripHeight);
        if (row === 0 && burn) {
          const leaderWidth = leader * pitch * unit;
          painter.drawLeaderMark(ctx, left + leaderWidth, stock);
          // Fog covers the emulsion and rebates, not individual camera gates.
          ctx.drawImage(burn, left, 0, leaderWidth, stripHeight);
        }
        // Exposure can wash out the edge print. The physical perforations are painted last.
        for (let col = 0; col < columns; col++) {
          const index = (half ? Math.floor(start / 2) : start - leader) + col;
          if (index >= 0) painter.drawEdgePrint(ctx, left + col * 38 * unit, 0, index + firstEdgeNumber, stock, false, numbered);
        }
        for (let col = 0; col < count; col++) {
          const frameIndex = start + col - leader;
          if (frameIndex < 0) continue;
          const slotLeft = left + col*pitch*unit;
          const x = slotLeft + (half ? .5 : 1)*unit, y = 5.5 * unit;
          const w = opening * unit, h = 24 * unit;
          ctx.fillStyle = '#141315';
          ctx.fillRect(x, y, w, h);
          const frame = frames[frameIndex];
          const turns = frame.turns || 0;
          const quarterTurn = turns % 2 !== 0;
          const end = ends?.get(frameIndex);
          const bitmap = end?.bitmap ?? await createImageBitmap(frame.blob);
          try {
            if (signal?.aborted) return;
            if (end?.burn && !quarterTurn) extendScanBurn(ctx,end.burn,bitmap,slotLeft,slotLeft+pitch*unit,stripHeight,x,y,w,h);
            if (turns) {
              const drawWidth = quarterTurn ? h : w, drawHeight = quarterTurn ? w : h;
              ctx.save();
              try {
                ctx.translate(x+w/2,y+h/2);
                ctx.rotate(turns*Math.PI/2);
                contain(ctx,bitmap,-drawWidth/2,-drawHeight/2,drawWidth,drawHeight);
              } finally { ctx.restore(); }
            } else {
              contain(ctx,bitmap,x,y,w,h);
            }
          } finally { if (!end) bitmap.close(); }
        }
        for (let hole = 0; hole < count * (half ? 4 : 8); hole++) {
          const x = left + (hole * 4.75 + (4.75 - 1.981) / 2) * unit;
          painter.cutHole(ctx, x, 2.12 * unit);
          painter.cutHole(ctx, x, 29.94 * unit);
        }
      } finally { ctx.restore(); }
    }
  } finally {
    for (const { texture } of cache.values()) texture.width = texture.height = 0;
    if (burn) burn.width = burn.height = 0;
  }
}

(function (root) {
  'use strict';

  const aliases = {
    'xp2-super': ['xp2', 'ilford xp2', 'ilford xp2 400', 'xp2 super', 'xp2 super 400', 'ilford xp2 super 400'],
    'gold-200': ['gold', 'gold 200', 'kodak gold'],
    'colorplus-200': ['colorplus', 'kodak colorplus', 'kodak color plus', 'colorplus 200', 'kodacolor 200', 'kodak kodacolor 200'],
    'ultramax-400': ['ultramax', 'kodak ultramax', 'ultramax 400'],
    'portra-160': ['portra 160'], 'portra-400': ['portra 400'], 'portra-800': ['portra 800'],
    'fuji-200': ['fujifilm 200', 'fujicolor 200'],
    'fuji-400': ['fuji 400', 'fujifilm 400', 'superia 400', 'superia x-tra 400', 'fujicolor superia x-tra 400'],
    'tri-x-400': ['tri-x', 'tri-x 400', 'tx', 'tx400', '400tx', 'kodak 400tx', 'kodak tx400', 'kodak tri-x 400'],
    'lucky-c200': ['lucky 200', 'lucky c200', 'lucky film c200'],
    'lucky-c400': ['lucky 400', 'lucky c400', 'lucky film c400'],
    'hp5-plus': ['hp5', 'hp5 plus', 'ilford hp5', 'ilford hp5+ 400', 'ilford hp5 400'],
    'kentmere-400': ['kentmere 400', 'kentmere pan400', 'k400']
  };
  const rolls = 5;
  const key = value => String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

  const nameImpliesBw = input => /^(?:ilford|kentmere|foma|panf|fp4|delta|sfx)/.test(input);

  function exactProfile(catalog, input) {
    return catalog.find(profile => !profile.customizable && !profile.unmarked &&
      [profile.name, ...(aliases[profile.id] || [])].some(alias => key(alias) === input));
  }

  function reviewFilm(catalog, name, manualBw = false) {
    const input = key(name);
    const exact = exactProfile(catalog, input);
    if (exact) return { bw:Boolean(exact.monochromeDemo || exact.template === 'simple-bw'), automatic:true };
    if (nameImpliesBw(input)) return { bw:true, automatic:true };
    return { bw:Boolean(manualBw), automatic:false };
  }

  function findProfile(catalog, name, process = '') {
    const label = String(name || '').trim().replace(/\s+/g, ' ');
    const input = key(label);
    const exact = exactProfile(catalog, input);
    if (exact) return { profile:exact, label:null };

    const chemistry = key(process);
    const bw = ['bw', 'blackandwhite', 'monochrome'].includes(chemistry) ||
      (!chemistry && nameImpliesBw(input));
    const id = bw ? (input.startsWith('ilford') ? 'generic-ilford' : 'generic-bw')
      : /^(fuji|superia)/.test(input) ? 'generic-fuji'
      : /^(kodak|kodacolor)/.test(input) ? 'generic-kodak' : 'generic-color';
    return { profile:catalog.find(profile => profile.id === id), label:label || null };
  }

  function layoutForRoll(orderId, rollIndex) {
    if (!Number.isInteger(rollIndex) || rollIndex < 0) throw new RangeError('Expected a zero-based roll index');
    let hash = 2166136261;
    for (const ch of String(orderId)) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619);
    return ((hash >>> 0) + rollIndex) % rolls;
  }

  const rules = { findProfile, reviewFilm, layoutForRoll, layoutCount:rolls };
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.rebateRules = rules;
})(globalThis);

window.dispatchRebateCatalog = [{"id":"gold-200","name":"Kodak Gold 200","edgeText":"GB 200-7 KODAK","dx":[96,12],"codeReference":"Registry example; edge print reconstructed from the Saujana GB 200-7 sample","base":[27,22,19],"edgeInk":"#d69b55","grain":1.2},{"id":"portra-400","name":"Kodak Portra 400","edgeText":"KODAK PORTRA 400","dx":[95,14],"codeReference":"Portra 400 strip independently decoded in Pakon F-X35 Reference, DX Barcode","base":[24,22,21],"edgeInk":"#d78d42","grain":0.65},{"id":"hp5-plus","name":"Ilford HP5 Plus","edgeText":"ILFORD HP5 PLUS","referenceOnly":true,"dx":[109,9],"codeReference":"2008 I3A Ilford list","base":[27,27,28],"edgeInk":"#b5b6b4","grain":0.8,"monochromeDemo":true},{"id":"fuji-400","name":"Fuji Superia X-TRA 400","edgeText":"H74","dx":[39,2],"codeReference":"DX example documented for Superia X-TRA 400 CH23; striped edge artwork follows the Saujana H74 sample, not an assertion that its code is identical","base":[24,23,22],"edgeInk":"#c2a269","grain":0.95,"stripes":["#aa5354","#708756"]},{"id":"colorplus-200","name":"Kodak ColorPlus 200","edgeText":"KODAK 200-8","edgeStyle":"consumer-kodak","dx":[79,6],"codeReference":"The Big Film Database Color Plus 200 Colorplus; visual positioning from sample and Capa","base":[25,23,22],"edgeInk":"#d68d40","grain":0.85},{"id":"ultramax-400","name":"Kodak UltraMax 400","edgeText":"KODAK GC 400","edgeStyle":"consumer-kodak","dx":[95,7],"codeReference":"The Big Film Database Kodak ULTRA MAX 400 Film GC400; visual positioning from sample and Capa","base":[24,23,23],"edgeInk":"#d08a37","grain":0.8},{"id":"xp2-super","name":"Ilford XP2 Super","edgeText":"ILFORD XP2 SUPER","edgeStyle":"ilford-xp2","dx":[110,4],"codeReference":"2008 I3A Harman list; visual positioning from sample and Capa","base":[25,25,26],"edgeInk":"#dad7d1","grain":0.85,"monochromeDemo":true},{"id":"fuji-200","name":"Fuji 200","edgeText":"FUJI 200","edgeStyle":"fuji-200","dx":[39,1],"codeReference":"Fujifilm C200 bulletin CA24; Fuji 200 label follows Saujana sample direction","base":[24,23,22],"edgeInk":"#c1a372","grain":0.85,"stripes":["#aa5354","#708756"]},{"base":[26,26,27],"edgeInk":"#c1c1bc","grain":0.82,"monochromeDemo":true,"mark":{"family":"Edge Ilford","browserFamily":"Consolas, monospace","weight":700,"x":12.6,"y":1.7,"size":1.45,"max":24},"id":"kentmere-400","name":"Kentmere Pan 400","edgeText":"K 400","referenceOnly":true,"template":"simple-bw"},{"base":[26,23,21],"edgeInk":"#d09857","grain":0.72,"mark":{"family":"Edge Ilford","browserFamily":"Consolas, monospace","weight":700,"x":12.6,"y":1.7,"size":1.45,"max":24},"id":"generic-color","name":"Generic Colour","edgeText":"COLOUR NEGATIVE","template":"simple-color","customizable":true},{"base":[26,26,27],"edgeInk":"#c1c1bc","grain":0.82,"monochromeDemo":true,"mark":{"family":"Edge Ilford","browserFamily":"Consolas, monospace","weight":700,"x":12.6,"y":1.7,"size":1.45,"max":24},"id":"generic-bw","name":"Generic B&W","edgeText":"B&W NEGATIVE","template":"simple-bw","customizable":true},{"base":[27,23,20],"edgeInk":"#d79554","grain":0.85,"mark":{"family":"Edge Grotesk","browserFamily":"Arial, sans-serif","weight":700,"x":9.1,"y":1.82,"size":1.72,"max":26},"id":"generic-kodak","name":"Generic Kodak Style","edgeText":"KODAK","template":"simple-kodak","customizable":true},{"base":[24,24,22],"edgeInk":"#bba47a","grain":0.87,"stripes":["#aa5354","#708756"],"mark":{"family":"Edge DIN","browserFamily":"Bahnschrift, sans-serif","weight":700,"x":11,"y":1.82,"size":1.44,"max":24},"id":"generic-fuji","name":"Generic Fuji Style","edgeText":"FUJI","template":"simple-fuji","customizable":true},{"base":[24,24,25],"edgeInk":"#d3d1cb","grain":0.8,"monochromeDemo":true,"mark":{"family":"Edge Ilford","browserFamily":"Consolas, monospace","weight":700,"x":5.8,"y":1.84,"size":1.71,"max":29,"spacing":0.28},"id":"generic-ilford","name":"Generic Ilford Style","edgeText":"ILFORD","template":"simple-ilford","customizable":true},{"base":[26,23,21],"edgeInk":"#d09857","grain":0.72,"mark":{"family":"Edge Ilford","browserFamily":"Consolas, monospace","weight":700,"x":12.6,"y":1.7,"size":1.45,"max":24},"id":"blank","name":"Blank Edge","template":"simple-color","unmarked":true},{"base":[27,23,20],"edgeInk":"#d79554","grain":0.85,"mark":{"family":"Edge Grotesk","browserFamily":"Arial, sans-serif","weight":700,"x":9.1,"y":1.82,"size":1.72,"max":26},"id":"portra-160","name":"Kodak Portra 160","template":"simple-kodak","edgeText":"KODAK PORTRA 160"},{"base":[27,23,20],"edgeInk":"#d79554","grain":0.85,"mark":{"family":"Edge Grotesk","browserFamily":"Arial, sans-serif","weight":700,"x":9.1,"y":1.82,"size":1.72,"max":26},"id":"portra-800","name":"Kodak Portra 800","template":"simple-kodak","edgeText":"KODAK PORTRA 800"},{"base":[27,23,20],"edgeInk":"#d79554","grain":0.85,"mark":{"family":"Edge Grotesk","browserFamily":"Arial, sans-serif","weight":700,"x":9.1,"y":1.82,"size":1.72,"max":26},"id":"kodacolor-100","name":"Kodacolor 100","template":"simple-kodak","edgeText":"KODACOLOR 100"},{"base":[26,23,21],"edgeInk":"#d09857","grain":0.72,"mark":{"family":"Edge Ilford","browserFamily":"Consolas, monospace","weight":700,"x":12.6,"y":1.7,"size":1.45,"max":24},"id":"lucky-c200","name":"Lucky Color 200","template":"simple-color","edgeText":"LUCKY COLOR 200"},{"base":[26,23,21],"edgeInk":"#d09857","grain":0.72,"mark":{"family":"Edge Ilford","browserFamily":"Consolas, monospace","weight":700,"x":12.6,"y":1.7,"size":1.45,"max":24},"id":"lucky-c400","name":"Lucky Color 400","template":"simple-color","edgeText":"LUCKY COLOR 400"},{"base":[26,26,27],"edgeInk":"#c1c1bc","grain":0.82,"monochromeDemo":true,"mark":{"family":"Edge Ilford","browserFamily":"Consolas, monospace","weight":700,"x":12.6,"y":1.7,"size":1.45,"max":24},"id":"tri-x-400","name":"Kodak Tri-X 400 (TX400)","template":"simple-bw","edgeText":"KODAK TRI-X 400 (TX400)"}];
window.dispatchRebateReview = (name, bw) => window.rebateRules.reviewFilm(window.dispatchRebateCatalog, name, bw);
window.loadDispatchWorkshopPrint = () => ({ workshopPrintLayout, prepareWorkshopPrint, drawWorkshopPrint });

})();
