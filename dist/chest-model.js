(() => {
  const canvas = document.querySelector('.chest-model');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  ctx.scale(2, 2);

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const rim = [[-34,-24],[34,-24],[41,-17],[41,17],[34,24],[-34,24],[-41,17],[-41,-17]];
  const inner = rim.map(([x,y]) => [x * .87,y * .82]);
  const ring = (outline,z) => outline.map(([x,y]) => [x,y,z]);
  const floor = ring(inner,5);
  const mouth = ring(inner,31);
  const lip = ring(rim,31);
  const base = ring(rim,0);
  const cap = ring(rim,38);
  const brass = ['#633918','#e3b16b','#845126','#e5b778'];
  const wood = ['#251018','#71313a','#3f1521','#8d4447'];
  const velvet = ['#180a10','#4d1c2b','#210c17'];
  const project = ([x,y,z]) => [65 + .98*x + .43*y, 112 + .15*x - .44*y - .91*z];
  const depth = ([x,y,z]) => .32*x - .65*y + .34*z;
  const faces = [];
  const material = new Image();
  material.src = new URL('/art/chest-lid-stock.webp', document.baseURI).href;
  material.addEventListener('load', () => { lastAngle = -1; });

  function face(points,colors,outline='#b4764b55',finish='') {
    faces.push({points,colors,outline,finish,depth: points.reduce((sum,point) => sum + depth(point),0) / points.length});
  }
  function strip(lower,upper,colors,finish) {
    lower.forEach((point,i) => {
      const j = (i+1) % lower.length;
      face([point,lower[j],upper[j],upper[i]],colors,undefined, i === 0 ? finish : finish === 'front' && i < 4 ? 'wood' : finish === 'brass' ? finish : '');
    });
  }
  function paint() {
    faces.sort((a,b) => a.depth-b.depth);
    for (const {points,colors,outline,finish} of faces) {
      const screen = points.map(project);
      const ys = screen.map(point => point[1]);
      const top = Math.min(...ys);
      const bottom = Math.max(...ys);
      const gradient = ctx.createLinearGradient(0,top,6,Math.max(top+1,bottom));
      colors.forEach((color,i) => gradient.addColorStop(i/(colors.length-1),color));
      ctx.beginPath();
      screen.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
      if (finish) addFinish(screen,finish);
      ctx.lineWidth = .65;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
    faces.length = 0;
  }

  function addFinish(screen,finish) {
    const xs = screen.map(point => point[0]);
    const ys = screen.map(point => point[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    const width = Math.max(...xs)-x;
    const height = Math.max(...ys)-y;
    if (width < 1 || height < 1) return;
    ctx.save();
    ctx.clip();
    if (material.naturalWidth && finish !== 'velvet') {
      const region = {
        front: [45,245,214,79],
        wood: [267,242,37,52],
        top: [77,151,195,45],
        brass: [225,220,56,23]
      }[finish];
      ctx.globalAlpha = finish === 'front' ? .88 : .62;
      if (finish === 'front') {
        const [bottomLeft,bottomRight,topRight,topLeft] = screen;
        ctx.transform(topRight[0]-topLeft[0],topRight[1]-topLeft[1],
          bottomLeft[0]-topLeft[0],bottomLeft[1]-topLeft[1],topLeft[0],topLeft[1]);
        ctx.drawImage(material,...region,0,0,1,1);
      } else {
        ctx.drawImage(material,...region,x,y,width,height);
      }
    } else if (finish === 'velvet') {
      ctx.fillStyle = '#ef96821d';
      for (let i = 0; i < 90; i++) {
        ctx.fillRect(x+(i*37%97)*width/97,y+(i*53%101)*height/101,.65,.65);
      }
    }
    ctx.restore();
  }

  function render(angle) {
    ctx.clearRect(0,0,130,135);
    ctx.save();
    ctx.translate(65,115);
    ctx.scale(1,.26);
    const shadow = ctx.createRadialGradient(0,0,9,0,0,57);
    shadow.addColorStop(0,'#000a');
    shadow.addColorStop(1,'#0000');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(0,0,57,0,Math.PI*2);
    ctx.fill();
    ctx.restore();

    face(floor,velvet,undefined,'velvet');
    strip(floor,mouth,velvet,'velvet');
    strip(base,lip,wood,'front');
    strip(ring(rim,1),ring(rim,4),brass,'brass');
    strip(ring(rim,28),lip,brass,'brass');
    strip(mouth,lip,brass,'brass');
    if (!material.naturalWidth) for (const x of [-30,27]) {
      face([[x,-24.1,5],[x+4,-24.1,5],[x+4,-24.1,28],[x,-24.1,28]],brass);
    }
    if (!material.naturalWidth) face([[0,-24.3,23],[6,-24.3,17],[0,-24.3,11],[-6,-24.3,17]],brass);
    if (!material.naturalWidth) face([[-1,-24.5,19],[1,-24.5,19],[1,-24.5,15],[-1,-24.5,15]],['#29131a','#140912']);
    for (const x of [-23,18]) {
      face([[x,24,27],[x+5,24,27],[x+5,24,33],[x,24,33]],brass);
    }
    paint();

    const hinge = ([x,y,z]) => {
      const d = 24-y;
      const thickness = z-31;
      return [x,24-d*Math.cos(angle)+thickness*Math.sin(angle),31+d*Math.sin(angle)+thickness*Math.cos(angle)];
    };
    const underside = lip.map(hinge);
    const cover = cap.map(hinge);
    face(angle < .54 ? cover : underside,angle < .54 ? wood : velvet,'#c58b54',angle < .54 ? 'top' : 'velvet');
    strip(underside,cover,brass,'brass');
    if (angle < .54) {
      const trim = ring(inner,38.1).map(hinge);
      strip(trim,cover,brass);
    }
    paint();
  }

  const ease = value => value*value*(3-2*value);
  const origin = performance.now();
  let lastAngle = -1;
  function animate(now) {
    const t = ((now-origin)%4400)/4400;
    const progress = t < .08 || t > .66 ? 0 : t < .32 ? ease((t-.08)/.24) : t <= .43 ? 1 : ease((.66-t)/.23);
    const angle = motion.matches ? 0 : progress*1.55;
    if (Math.abs(lastAngle-angle) > .002) {
      render(angle);
      lastAngle = angle;
    }
    requestAnimationFrame(animate);
  }
  render(0);
  requestAnimationFrame(animate);
})();
