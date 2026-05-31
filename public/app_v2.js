class BowstringPhysics {
  constructor() {
    this.fiberCount = 30;
    this.tension = 0.5;
    this.weaveDensity = 0.7;
    this.usageHours = 0;
    this.materialId = null;
    this.bowTypeId = null;
    this.processId = null;
    this.material = { fiber_strength: 8.5, fiber_elasticity: 0.35, fiber_density: 1.2, base_tensile: 450 };
    this.result = null;
  }

  updateFromAPI(apiResult) {
    this.result = apiResult;
  }

  get effectiveTension() {
    return this.result?.effective_tension ?? this.tension;
  }

  getCreepRetention() {
    return this.result?.creep?.retention ?? 1;
  }

  getCreepSagPixels() {
    return (1 - this.getCreepRetention()) * 25;
  }

  getCohesionFactor() {
    return this.result?.friction?.coupling_factor ?? 1;
  }

  getMaxTensile() {
    return this.result?.max_tensile ?? 500;
  }

  getStringThickness() {
    return Math.max(2, Math.sqrt(this.fiberCount) * 0.5 * this.weaveDensity * this.getCohesionFactor());
  }

  calculateStringPoints(canvasWidth, progress, isStrung, bowDrawn, vibrationOffset) {
    const points = [];
    const startX = 100;
    const endX = canvasWidth - 100;
    const centerY = 250;
    const segments = 100;
    const sag = isStrung ? 0 : (1 - this.weaveDensity) * 20;
    const drawOffset = isStrung ? bowDrawn : 0;
    const vibrate = isStrung ? vibrationOffset : 0;
    const creepSag = this.getCreepSagPixels();
    const weaveFreq = this.weaveDensity * 5 + 2;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = startX + t * (endX - startX);
      const weaveWave = Math.sin(t * Math.PI * 2 * weaveFreq + progress * Math.PI)
                       * (1 - this.weaveDensity) * 8 * progress;
      const sagCurve = Math.sin(t * Math.PI) * sag * progress;
      const drawCurve = isStrung ? Math.sin(t * Math.PI) * drawOffset : 0;
      const creepSagCurve = Math.sin(t * Math.PI) * creepSag;
      const y = centerY + weaveWave + sagCurve + drawCurve + vibrate * Math.sin(t * Math.PI) + creepSagCurve;
      points.push({ x, y });
    }
    return points;
  }

  calculateFiberPath(fiber, canvasWidth, isWoven, animIdle) {
    const startX = 100;
    const endX = canvasWidth - 100;
    const centerY = 250;
    const weaveAmount = isWoven && fiber.woven ? 1 : 0;
    const waveAmp = (1 - this.weaveDensity) * 12 + 3;
    const waveFreq = 3 + this.weaveDensity * 6;
    const creepDroop = (1 - this.getCreepRetention()) * 15;
    const tensionPull = animIdle ? 0 : this.tension;
    const segments = 50;
    const points = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = startX + t * (endX - startX);
      const baseY = fiber.startY + (fiber.endY - fiber.startY) * t;
      const weaveWave = Math.sin(t * Math.PI * waveFreq + fiber.weavePhase) * waveAmp * weaveAmount;
      const tensionY = baseY - (baseY - centerY) * 0.3 * tensionPull;
      const creepDrop = Math.sin(t * Math.PI) * creepDroop;
      points.push({ x, y: tensionY + weaveWave + creepDrop });
    }
    return points;
  }

  generateFibers(canvasWidth, canvasHeight) {
    const fibers = [];
    const centerX = 100;
    const centerY = canvasHeight / 2;
    const spread = Math.min(60, this.fiberCount * 0.8);

    for (let i = 0; i < this.fiberCount; i++) {
      const offset = (i - this.fiberCount / 2) / this.fiberCount * spread;
      const hue = 25 + (i / this.fiberCount) * 20;
      fibers.push({
        id: i,
        startY: centerY + offset + (Math.random() - 0.5) * 5,
        endY: centerY + offset + (Math.random() - 0.5) * 5,
        startX: centerX,
        endX: canvasWidth - 100,
        hue,
        saturation: 40 + Math.random() * 30,
        lightness: 35 + Math.random() * 20,
        thickness: 1 + Math.random() * 1.5,
        weavePhase: Math.random() * Math.PI * 2,
        woven: false
      });
    }
    return fibers;
  }

  getCurveData() {
    if (!this.result?.tension_strain_curve) return null;
    const c = this.result.tension_strain_curve;
    return {
      initial: c.initial || [],
      creepShifted: c.creepShifted || null,
      ultimateStrength: c.ultimate_strength || 0,
      creepRetention: c.creep_retention ?? 1
    };
  }

  getMechanicalSnapshot() {
    const r = this.result;
    if (!r) return {};
    return {
      friction: r.friction,
      creep: r.creep,
      weave: r.weave,
      effective_tension: r.effective_tension,
      strength: r.strength,
      elasticity: r.elasticity,
      max_tensile: r.max_tensile,
      elongation: r.elongation,
      durability: r.durability
    };
  }
}

class CurveRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hoverPoint = null;
    this.canvas.addEventListener('mousemove', e => this.handleMouseMove(e));
  }

  handleMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * (this.canvas.height / rect.height);
    this.hoverPoint = { x, y };
  }

  draw(curveData) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, w, h);

    const padL = 50, padR = 15, padT = 15, padB = 30;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    this.drawGrid(ctx, padL, padT, plotW, plotH);
    this.drawAxes(ctx, padL, padT, plotW, plotH);

    if (!curveData || !curveData.initial || curveData.initial.length < 2) return;

    const curve = curveData.initial;
    const maxStrain = Math.max(...curve.map(p => p.strain), 0.01);
    const maxStress = Math.max(...curve.map(p => p.stress), 1);

    this.drawAxisLabels(ctx, padL, padT, plotW, plotH, maxStrain, maxStress, w, h);
    this.drawCurveLine(ctx, curve, padL, padT, plotW, plotH, maxStrain, maxStress, '#4ade80', 2.5, false);
    this.drawCurveFill(ctx, curve, padL, padT, plotW, plotH, maxStrain, maxStress);

    if (curveData.creepShifted && curveData.creepShifted.length > 1) {
      const allStrains = curveData.creepShifted.map(p => p.strain);
      const shiftedMax = Math.max(maxStrain, ...allStrains);
      this.drawCurveLine(ctx, curveData.creepShifted, padL, padT, plotW, plotH, shiftedMax, maxStress,
        `rgba(255, 165, 0, ${0.5 + (1 - curveData.creepRetention) * 0.5})`, 1.5, true);
      this.drawLegend(ctx, w, padR, padT);
    }
  }

  drawGrid(ctx, padL, padT, plotW, plotH) {
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.15)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH / 5) * i;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      const x = padL + (plotW / 5) * i;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
    }
  }

  drawAxes(ctx, padL, padT, plotW, plotH) {
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + plotH); ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();
  }

  drawAxisLabels(ctx, padL, padT, plotW, plotH, maxStrain, maxStress, w, h) {
    ctx.fillStyle = '#888';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('应变', padL + plotW / 2, h - 3);
    ctx.save();
    ctx.translate(12, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('应力(N)', 0, 0);
    ctx.restore();

    ctx.fillStyle = '#666';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      ctx.fillText((maxStress * (4 - i) / 4).toFixed(0), padL - 4, padT + (plotH / 4) * i + 3);
    }
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) {
      ctx.fillText((maxStrain * i / 4 * 100).toFixed(1) + '%', padL + (plotW / 4) * i, padT + plotH + 14);
    }
  }

  drawCurveLine(ctx, curve, padL, padT, plotW, plotH, maxStrain, maxStress, color, width, dashed) {
    ctx.beginPath();
    if (dashed) ctx.setLineDash([4, 3]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    curve.forEach((p, i) => {
      const x = padL + (p.strain / maxStrain) * plotW;
      const y = padT + plotH - (p.stress / maxStress) * plotH;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    if (dashed) ctx.setLineDash([]);
  }

  drawCurveFill(ctx, curve, padL, padT, plotW, plotH, maxStrain, maxStress) {
    const grad = ctx.createLinearGradient(padL, padT + plotH, padL, padT);
    grad.addColorStop(0, 'rgba(74, 222, 128, 0)');
    grad.addColorStop(1, 'rgba(74, 222, 128, 0.15)');
    ctx.beginPath();
    curve.forEach((p, i) => {
      const x = padL + (p.strain / maxStrain) * plotW;
      const y = padT + plotH - (p.stress / maxStress) * plotH;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.lineTo(padL + (curve[curve.length - 1].strain / maxStrain) * plotW, padT + plotH);
    ctx.lineTo(padL, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }

  drawLegend(ctx, w, padR, padT) {
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffa500';
    ctx.fillText('— 蠕变后', w - padR, padT + 10);
    ctx.fillStyle = '#4ade80';
    ctx.fillText('— 初始', w - padR, padT + 22);
  }
}

class CanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = canvas.width;
    this.height = canvas.height;
    this.stressLevel = 0;
  }

  clear() {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  drawBackground() {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, 0, this.height);
    gradient.addColorStop(0, '#1a1a1a');
    gradient.addColorStop(0.5, '#0d0d0d');
    gradient.addColorStop(1, '#1a1a1a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.strokeStyle = 'rgba(255, 215, 0, 0.03)';
    ctx.lineWidth = 1;
    for (let i = 0; i < this.width; i += 40) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, this.height); ctx.stroke();
    }
    for (let i = 0; i < this.height; i += 40) {
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(this.width, i); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.1)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, this.width - 40, this.height - 40);
  }

  drawBow(bowDrawn) {
    const ctx = this.ctx;
    const centerY = this.height / 2;
    const startX = 100;
    const endX = this.width - 100;
    const bowOffset = bowDrawn * 0.6;

    const limbs = [
      { tip: { x: startX - 30, y: centerY - 150 + bowOffset * 0.3 }, nock: { x: startX, y: centerY - bowOffset * 0.5 }, ctrl: { x: startX - 80, y: centerY } },
      { tip: { x: startX - 30, y: centerY + 150 - bowOffset * 0.3 }, nock: { x: startX, y: centerY + bowOffset * 0.5 }, ctrl: { x: startX - 80, y: centerY } },
      { tip: { x: endX + 30, y: centerY - 150 + bowOffset * 0.3 }, nock: { x: endX, y: centerY - bowOffset * 0.5 }, ctrl: { x: endX + 80, y: centerY } },
      { tip: { x: endX + 30, y: centerY + 150 - bowOffset * 0.3 }, nock: { x: endX, y: centerY + bowOffset * 0.5 }, ctrl: { x: endX + 80, y: centerY } }
    ];

    const bowGradient = ctx.createLinearGradient(startX - 30, centerY, endX + 30, centerY);
    bowGradient.addColorStop(0, '#8B4513');
    bowGradient.addColorStop(0.3, '#D2691E');
    bowGradient.addColorStop(0.5, '#CD853F');
    bowGradient.addColorStop(0.7, '#D2691E');
    bowGradient.addColorStop(1, '#8B4513');

    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = bowGradient;
    limbs.forEach(l => {
      ctx.beginPath();
      ctx.moveTo(l.tip.x, l.tip.y);
      ctx.quadraticCurveTo(l.ctrl.x, l.ctrl.y, l.nock.x, l.nock.y);
      ctx.stroke();
    });

    [startX, endX].forEach(x => {
      ctx.fillStyle = '#654321';
      ctx.beginPath(); ctx.arc(x, centerY, 15, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('弓弭', startX, centerY + 35);
    ctx.fillText('弓弭', endX, centerY + 35);
  }

  drawFibers(fibers, physics, isWoven, animIdle) {
    const ctx = this.ctx;
    const startX = 100;
    const endX = this.width - 100;

    fibers.forEach((fiber, index) => {
      const points = physics.calculateFiberPath(fiber, this.width, isWoven, animIdle);

      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length - 2; i++) {
        const xc = (points[i].x + points[i + 1].x) / 2;
        const yc = (points[i].y + points[i + 1].y) / 2;
        ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
      }
      ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);

      ctx.lineWidth = fiber.thickness;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (isWoven && fiber.woven) {
        const gradient = ctx.createLinearGradient(startX, 0, endX, 0);
        gradient.addColorStop(0, `hsl(${fiber.hue}, ${fiber.saturation}%, ${fiber.lightness}%)`);
        gradient.addColorStop(0.5, `hsl(${fiber.hue}, ${fiber.saturation + 20}%, ${fiber.lightness + 15}%)`);
        gradient.addColorStop(1, `hsl(${fiber.hue}, ${fiber.saturation}%, ${fiber.lightness}%)`);
        ctx.strokeStyle = gradient;
      } else {
        ctx.strokeStyle = `hsla(${fiber.hue}, ${fiber.saturation * 0.5}%, ${fiber.lightness}%, 0.4)`;
      }
      ctx.stroke();

      if (isWoven && fiber.woven && index % 4 === 0) {
        const waveAmp = (1 - physics.weaveDensity) * 12 + 3;
        const waveFreq = 3 + physics.weaveDensity * 6;
        ctx.strokeStyle = `hsla(${fiber.hue + 30}, ${fiber.saturation + 30}%, ${fiber.lightness + 10}%, 0.6)`;
        ctx.lineWidth = 0.5;
        for (let i = 0; i < 50; i += 4) {
          const t = i / 50;
          const x = startX + t * (endX - startX);
          const y = this.height / 2 + Math.sin(t * Math.PI * waveFreq + fiber.weavePhase) * waveAmp;
          ctx.beginPath(); ctx.moveTo(x - 6, y - 3); ctx.lineTo(x + 6, y + 3); ctx.stroke();
        }
      }
    });
  }

  drawString(stringPoints, physics, isStrung) {
    if (stringPoints.length < 2) return;
    const ctx = this.ctx;

    ctx.beginPath();
    ctx.moveTo(stringPoints[0].x, stringPoints[0].y);
    for (let i = 1; i < stringPoints.length - 2; i++) {
      const xc = (stringPoints[i].x + stringPoints[i + 1].x) / 2;
      const yc = (stringPoints[i].y + stringPoints[i + 1].y) / 2;
      ctx.quadraticCurveTo(stringPoints[i].x, stringPoints[i].y, xc, yc);
    }
    ctx.lineTo(stringPoints[stringPoints.length - 1].x, stringPoints[stringPoints.length - 1].y);

    const thickness = physics.getStringThickness();
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const gradient = ctx.createLinearGradient(100, 0, this.width - 100, 0);
    if (isStrung) {
      gradient.addColorStop(0, '#f0e68c');
      gradient.addColorStop(0.3, '#ffd700');
      gradient.addColorStop(0.5, '#fff8dc');
      gradient.addColorStop(0.7, '#ffd700');
      gradient.addColorStop(1, '#f0e68c');
    } else {
      gradient.addColorStop(0, '#d4a574');
      gradient.addColorStop(0.5, '#e8c49a');
      gradient.addColorStop(1, '#d4a574');
    }
    ctx.strokeStyle = gradient;
    ctx.stroke();

    ctx.lineWidth = thickness + 4;
    ctx.strokeStyle = `rgba(255, 215, 0, ${0.1 + physics.effectiveTension() * 0.2})`;
    ctx.stroke();

    if (isStrung && physics.result) {
      const mid = stringPoints[Math.floor(stringPoints.length / 2)];
      ctx.beginPath();
      ctx.arc(mid.x, mid.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 100, 100, ${0.5 + physics.effectiveTension() * 0.5})`;
      ctx.fill();

      const tensionPercent = physics.effectiveTension() * physics.getMaxTensile() / physics.getMaxTensile();
      const stressColor = tensionPercent > 0.85 ? '#ff4444' : tensionPercent > 0.6 ? '#ffa500' : '#4ade80';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillStyle = stressColor;
      ctx.textAlign = 'center';
      ctx.fillText(`${(physics.effectiveTension() * physics.getMaxTensile() * 0.5).toFixed(0)}N`, mid.x, mid.y - 15);
    }
  }

  drawInfo(physics, materials, materialId, bowTypeName) {
    const ctx = this.ctx;
    const material = materials.find(m => m.id === materialId);
    const materialName = material ? material.name : '未选择';
    const x = 40, y = 50;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(x - 10, y - 20, 260, 120);

    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('📋 当前参数', x, y);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.font = '12px sans-serif';
    ctx.fillText(`材料: ${materialName}`, x, y + 22);
    if (bowTypeName) ctx.fillText(`弓型: ${bowTypeName}`, x, y + 42);
    ctx.fillText(`筋丝: ${physics.fiberCount}根 (有效: ${Math.floor(physics.fiberCount * physics.weaveDensity)}根)`, x, y + 62);
    ctx.fillText(`张力: ${(physics.tension * 100).toFixed(0)}% | 密度: ${(physics.weaveDensity * 100).toFixed(0)}%`, x, y + 82);
    ctx.fillText(`使用: ${physics.usageHours}h`, x, y + 102);

    if (physics.usageHours > 0) {
      const decay = physics.getCreepRetention();
      const decayColor = decay > 0.7 ? '#4ade80' : decay > 0.4 ? '#ffa500' : '#ff4444';
      ctx.fillStyle = decayColor;
      ctx.fillText(`蠕变: ${(decay * 100).toFixed(1)}%`, x + 80, y + 102);
    }
  }
}

class AnimationController {
  constructor(physics, renderer, onFrame) {
    this.physics = physics;
    this.renderer = renderer;
    this.onFrame = onFrame;
    this.state = 'idle';
    this.progress = 0;
    this.frame = null;
    this.bowDrawn = 0;
    this.vibrationOffset = 0;
    this.creepHours = 0;
    this.stringPoints = [];
    this.onProgress = null;
  }

  get isAnimating() {
    return ['weaving', 'stringing', 'creeping'].includes(this.state);
  }

  startWeave(fibers, onProgress) {
    if (this.state !== 'idle') return;
    this.state = 'weaving';
    this.progress = 0;
    this.onProgress = onProgress;
    return this.state;
  }

  startString() {
    if (!['idle', 'woven'].includes(this.state)) return;
    this.state = 'stringing';
    this.progress = 0;
    this.bowDrawn = 0;
    return this.state;
  }

  startCreep() {
    if (!['idle', 'woven', 'strung'].includes(this.state)) return;
    this.state = 'creeping';
    this.progress = 0;
    this.creepHours = 0;
    return this.state;
  }

  reset(fibers) {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.state = 'idle';
    this.progress = 0;
    this.bowDrawn = 0;
    this.vibrationOffset = 0;
    this.creepHours = 0;
    this.stringPoints = [];
    fibers.forEach(f => f.woven = false);
  }

  tick(fibers) {
    if (this.state === 'weaving') {
      this.progress += 0.008;
      const wovenCount = Math.floor(this.progress * this.physics.fiberCount * this.physics.weaveDensity);
      let newlyWoven = 0;
      for (let i = 0; i < wovenCount && i < fibers.length; i++) {
        if (!fibers[i].woven) {
          fibers[i].woven = true;
          newlyWoven++;
        }
      }
      this.stringPoints = this.physics.calculateStringPoints(
        this.renderer.width, this.progress, false, 0, 0);
      if (this.onProgress) this.onProgress(this.progress);
      if (this.progress >= 1) {
        this.state = 'woven';
      }
    } else if (this.state === 'stringing') {
      this.progress += 0.006;
      const targetDraw = 120 + this.physics.effectiveTension() * 80;
      if (this.progress < 0.7) {
        this.bowDrawn = targetDraw * (this.progress / 0.7);
      } else if (this.progress < 1) {
        const vp = (this.progress - 0.7) / 0.3;
        this.vibrationOffset = Math.sin(vp * Math.PI * 8) * (1 - vp) * 15;
        this.bowDrawn = targetDraw;
      } else {
        this.bowDrawn = targetDraw;
        this.vibrationOffset = 0;
        this.state = 'strung';
      }
      this.stringPoints = this.physics.calculateStringPoints(
        this.renderer.width, 1, true, this.bowDrawn, this.vibrationOffset);
      this.renderer.stressLevel = Math.min(100, this.physics.effectiveTension() * 100);
    } else if (this.state === 'creeping') {
      this.progress += 0.005;
      this.creepHours = this.progress * 500;
      this.physics.usageHours = Math.floor(this.creepHours);
      this.stringPoints = this.physics.calculateStringPoints(
        this.renderer.width, 1, true, this.bowDrawn, 0);
      if (this.onProgress) this.onProgress(this.progress, this.creepHours);
      if (this.progress >= 1) {
        this.state = 'crept';
      }
    }
  }

  run(fibers) {
    this.tick(fibers);
    this.onFrame();
    if (this.isAnimating) {
      this.frame = requestAnimationFrame(() => this.run(fibers));
    }
  }
}

class IOController {
  constructor() {
    this.materials = [];
    this.bowTypes = [];
    this.processes = [];
    this.snapshots = [];
    this.formulas = [];
  }

  async loadMaterials() {
    try {
      const res = await fetch('/api/materials');
      const data = await res.json();
      this.materials = Array.isArray(data) ? data : [];
    } catch (e) {
      console.error('加载材料失败:', e);
      this.materials = [];
    }
    return this.materials;
  }

  async loadBowTypes() {
    try {
      const res = await fetch('/api/bow-types');
      const data = await res.json();
      this.bowTypes = Array.isArray(data) ? data : [];
    } catch (e) {
      console.error('加载弓型失败:', e);
      this.bowTypes = [];
    }
    return this.bowTypes;
  }

  async loadProcesses() {
    try {
      const res = await fetch('/api/crafting-processes');
      const data = await res.json();
      this.processes = Array.isArray(data) ? data : [];
    } catch (e) {
      console.error('加载工艺失败:', e);
      this.processes = [];
    }
    return this.processes;
  }

  async loadFormulas() {
    try {
      const res = await fetch('/api/formulas');
      const data = await res.json();
      this.formulas = Array.isArray(data) ? data : [];
    } catch (e) {
      console.error('加载配方失败:', e);
      this.formulas = [];
    }
    return this.formulas;
  }

  async loadSnapshots() {
    try {
      const res = await fetch('/api/snapshots');
      const data = await res.json();
      this.snapshots = Array.isArray(data) ? data : [];
    } catch (e) {
      console.error('加载快照失败:', e);
      this.snapshots = [];
    }
    return this.snapshots;
  }

  async calculate(params) {
    const res = await fetch('/api/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    return await res.json();
  }

  async saveSnapshot(data) {
    const res = await fetch('/api/snapshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const saved = await res.json();
    this.snapshots.unshift(saved);
    return saved;
  }

  async loadSnapshot(id) {
    const res = await fetch(`/api/snapshots/${id}`);
    return await res.json();
  }

  async deleteSnapshot(id) {
    await fetch(`/api/snapshots/${id}`, { method: 'DELETE' });
    this.snapshots = this.snapshots.filter(s => s.id !== id);
  }

  async getPerformanceReport(snapshotId) {
    const res = await fetch(`/api/analysis/report/${snapshotId}`);
    return await res.json();
  }

  async getOptimalConfig(materialId) {
    const res = await fetch('/api/analysis/optimal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ material_id: materialId })
    });
    return await res.json();
  }

  async createFormula(formula) {
    const res = await fetch('/api/formulas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formula)
    });
    const created = await res.json();
    this.formulas.unshift(created);
    return created;
  }

  async getTrend() {
    const res = await fetch('/api/analysis/trend');
    return await res.json();
  }
}

class BowstringSimulator {
  constructor() {
    this.physics = new BowstringPhysics();
    this.renderer = new CanvasRenderer(document.getElementById('bowCanvas'));
    this.curveRenderer = new CurveRenderer(document.getElementById('curveCanvas'));
    this.anim = new AnimationController(this.physics, this.renderer, () => this.draw());
    this.io = new IOController();

    this.fibers = [];
    this.compareList = [];
    this.activeTab = 'workshop';

    this.init();
  }

  init() {
    this.bindEvents();
    this.bindTabEvents();
    Promise.all([
      this.io.loadMaterials(),
      this.io.loadBowTypes(),
      this.io.loadProcesses(),
      this.io.loadSnapshots(),
      this.io.loadFormulas()
    ]).then(() => {
      this.populateMaterialSelects();
      this.populateBowTypeSelect();
      this.populateProcessSelect();
      this.renderSnapshotsGrid();
      this.renderFormulas();
    });
    this.regenerateFibers();
    this.recalculate();
    this.draw();
    this.updateAnimationStatus('准备就绪');
  }

  bindTabEvents() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.switchTab(btn.dataset.tab);
      });
    });

    document.querySelectorAll('.db-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.switchDbTab(btn.dataset.dbtab);
      });
    });
  }

  switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelector(`.tab-btn[data-tab="${tabName}"]`).classList.add('active');
    document.getElementById(tabName).classList.add('active');
    this.activeTab = tabName;

    if (tabName === 'analysis') {
      this.loadAnalysisData();
    } else if (tabName === 'database') {
      this.renderDatabase();
    }
  }

  switchDbTab(dbTab) {
    document.querySelectorAll('.db-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.db-content').forEach(c => c.classList.remove('active'));
    document.querySelector(`.db-tab-btn[data-dbtab="${dbTab}"]`).classList.add('active');
    document.getElementById(`db-${dbTab}`).classList.add('active');
  }

  bindEvents() {
    const bind = (id, handler) => document.getElementById(id).addEventListener('input', handler);

    bind('fiberCount', (e) => {
      this.physics.fiberCount = parseInt(e.target.value);
      document.getElementById('fiberCountValue').textContent = this.physics.fiberCount;
      this.regenerateFibers();
      this.recalculate();
      if (this.anim.isAnimating) return;
      this.draw();
    });

    bind('tension', (e) => {
      this.physics.tension = parseFloat(e.target.value);
      document.getElementById('tensionValue').textContent = this.physics.tension.toFixed(2);
      this.recalculate();
      if (this.anim.isAnimating) return;
      this.draw();
    });

    bind('weaveDensity', (e) => {
      this.physics.weaveDensity = parseFloat(e.target.value);
      document.getElementById('weaveDensityValue').textContent = this.physics.weaveDensity.toFixed(2);
      this.regenerateFibers();
      this.recalculate();
      if (this.anim.isAnimating) return;
      this.draw();
    });

    bind('usageHours', (e) => {
      this.physics.usageHours = parseInt(e.target.value);
      document.getElementById('usageHoursValue').textContent = this.physics.usageHours;
      this.recalculate();
      if (this.anim.isAnimating) return;
      this.draw();
    });

    document.getElementById('materialSelect').addEventListener('change', (e) => {
      this.physics.materialId = e.target.value ? parseInt(e.target.value) : null;
      const mat = this.io.materials.find(m => m.id === this.physics.materialId);
      if (mat) this.physics.material = mat;
      this.recalculate();
    });

    document.getElementById('bowTypeSelect').addEventListener('change', (e) => {
      this.physics.bowTypeId = e.target.value ? parseInt(e.target.value) : null;
      this.applyBowTypePreset();
    });

    document.getElementById('processSelect').addEventListener('change', (e) => {
      this.physics.processId = e.target.value ? parseInt(e.target.value) : null;
      this.applyProcessPreset();
    });

    document.getElementById('btnWeave').addEventListener('click', () => {
      const state = this.anim.startWeave(this.fibers, progress => {
        this.showProgress(progress, '编弦进度');
      });
      if (state) {
        this.updateAnimationStatus('编织中...');
        this.disableControls(true);
        this.anim.run(this.fibers);
      }
    });

    document.getElementById('btnString').addEventListener('click', () => {
      const state = this.anim.startString();
      if (state) {
        this.updateAnimationStatus('上弦中...');
        this.disableControls(true);
        this.anim.run(this.fibers);
      }
    });

    document.getElementById('btnCreep').addEventListener('click', () => {
      const state = this.anim.startCreep();
      if (state) {
        this.updateAnimationStatus('蠕变模拟中...');
        this.showProgress(0, '蠕变进度');
        this.disableControls(true);
        this.anim.run(this.fibers);
      }
    });

    document.getElementById('btnReset').addEventListener('click', () => {
      this.anim.reset(this.fibers);
      this.regenerateFibers();
      this.recalculate();
      this.hideProgress();
      this.draw();
      this.updateAnimationStatus('准备就绪');
      this.disableControls(false);
    });

    document.getElementById('btnSaveSnapshot').addEventListener('click', () => this.saveSnapshot());
    document.getElementById('btnGenerateReport').addEventListener('click', () => this.generateReport());
    document.getElementById('btnCalculateOptimal').addEventListener('click', () => this.calculateOptimal());
    document.getElementById('btnCreateFormula').addEventListener('click', () => this.createFormula());
    document.getElementById('addToCompare').addEventListener('change', (e) => {
      if (e.target.value) {
        this.addToCompare(parseInt(e.target.value));
        e.target.value = '';
      }
    });
  }

  populateMaterialSelects() {
    const selects = ['materialSelect', 'optimalMaterial', 'formulaMat1', 'formulaMat2'];
    selects.forEach(selId => {
      const sel = document.getElementById(selId);
      if (!sel) return;
      sel.innerHTML = '<option value="">选择材料...</option>';
      this.io.materials.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.name} - ${m.origin || '未知'}`;
        sel.appendChild(opt);
      });
    });

    const reportSel = document.getElementById('reportSnapshot');
    const compareSel = document.getElementById('addToCompare');
    if (reportSel) reportSel.innerHTML = '<option value="">选择弦样...</option>';
    if (compareSel) compareSel.innerHTML = '<option value="">添加弦样...</option>';
    this.io.snapshots.forEach(s => {
      const opt1 = document.createElement('option');
      opt1.value = s.id;
      opt1.textContent = s.name;
      if (reportSel) reportSel.appendChild(opt1);
      const opt2 = document.createElement('option');
      opt2.value = s.id;
      opt2.textContent = s.name;
      if (compareSel) compareSel.appendChild(opt2);
    });

    if (this.io.materials.length > 0) {
      document.getElementById('materialSelect').value = this.io.materials[0].id;
      this.physics.materialId = this.io.materials[0].id;
      this.physics.material = this.io.materials[0];
      this.recalculate();
    }
  }

  populateBowTypeSelect() {
    const sel = document.getElementById('bowTypeSelect');
    sel.innerHTML = '<option value="">自定义</option>';
    this.io.bowTypes.forEach(b => {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = `${b.name} (${b.dynasty})`;
      sel.appendChild(opt);
    });
  }

  populateProcessSelect() {
    const sel = document.getElementById('processSelect');
    sel.innerHTML = '<option value="">自定义</option>';
    this.io.processes.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.name} - ${p.historical_origin || '传统'}`;
      sel.appendChild(opt);
    });
  }

  applyBowTypePreset() {
    if (!this.physics.bowTypeId) return;
    const bow = this.io.bowTypes.find(b => b.id === this.physics.bowTypeId);
    if (!bow) return;
    this.physics.fiberCount = bow.typical_string_count || 30;
    this.physics.tension = bow.typical_tension || 0.5;
    document.getElementById('fiberCount').value = this.physics.fiberCount;
    document.getElementById('fiberCountValue').textContent = this.physics.fiberCount;
    document.getElementById('tension').value = this.physics.tension;
    document.getElementById('tensionValue').textContent = this.physics.tension.toFixed(2);
    this.regenerateFibers();
    this.recalculate();
    this.draw();
  }

  applyProcessPreset() {
    if (!this.physics.processId) return;
    const process = this.io.processes.find(p => p.id === this.physics.processId);
    if (!process) return;
    this.physics.weaveDensity = process.typical_weave_density || 0.7;
    this.physics.tension = process.typical_tension || 0.5;
    document.getElementById('weaveDensity').value = this.physics.weaveDensity;
    document.getElementById('weaveDensityValue').textContent = this.physics.weaveDensity.toFixed(2);
    document.getElementById('tension').value = this.physics.tension;
    document.getElementById('tensionValue').textContent = this.physics.tension.toFixed(2);
    this.regenerateFibers();
    this.recalculate();
    this.draw();
  }

  regenerateFibers() {
    this.fibers = this.physics.generateFibers(this.renderer.width, this.renderer.height);
  }

  async recalculate() {
    const result = await this.io.calculate({
      fiber_count: this.physics.fiberCount,
      tension: this.physics.tension,
      material_id: this.physics.materialId,
      weave_density: this.physics.weaveDensity,
      usage_hours: this.physics.usageHours
    });
    this.physics.updateFromAPI(result);
    this.updateResults();
    this.curveRenderer.draw(this.physics.getCurveData());
  }

  updateResults() {
    const r = this.physics.result;
    if (!r) return;

    document.getElementById('effectiveFibers').textContent = r.effective_fibers;
    document.getElementById('strength').textContent = r.strength.toFixed(1);
    document.getElementById('elasticity').textContent = r.elasticity.toFixed(4);
    document.getElementById('maxTensile').textContent = r.max_tensile;
    document.getElementById('elongation').textContent = r.elongation.toFixed(2);
    document.getElementById('durability').textContent = r.durability;
    document.getElementById('cohesionFactor').textContent = r.friction?.coupling_factor?.toFixed(3) || '-';
    document.getElementById('creepDecay').textContent = r.creep?.retention?.toFixed(4) || '-';

    const warningBox = document.getElementById('warningBox');
    if (r.warning) {
      warningBox.textContent = '⚠️ ' + r.warning;
      warningBox.style.display = 'block';
    } else {
      warningBox.style.display = 'none';
    }

    const quality = Math.min(100,
      (r.friction?.coupling_factor || 0) * 40 +
      r.durability * 0.2 +
      (1 - Math.abs(r.elasticity - 0.06) * 10) * 20 +
      (r.creep?.retention || 1) * 20
    );
    const clamped = Math.max(0, Math.min(100, quality));
    document.getElementById('qualityMeter').style.width = clamped + '%';
    document.getElementById('qualityValue').textContent = Math.round(clamped) + '/100';

    const lifespan = Math.max(0, 4000 - this.physics.usageHours) / 4000 * 100;
    document.getElementById('lifespanMeter').style.width = lifespan + '%';
    document.getElementById('lifespanValue').textContent = Math.round(lifespan) + '%';
  }

  draw() {
    this.renderer.clear();
    this.renderer.drawBackground();
    this.renderer.drawBow(this.anim.bowDrawn);

    const isWoven = ['weaving', 'woven', 'stringing', 'strung', 'creeping', 'crept'].includes(this.anim.state);
    const animIdle = this.anim.state === 'idle';

    this.renderer.drawFibers(this.fibers, this.physics, isWoven, animIdle);
    this.renderer.drawString(this.anim.stringPoints, this.physics,
      ['stringing', 'strung', 'creeping', 'crept'].includes(this.anim.state));

    const bowType = this.io.bowTypes.find(b => b.id === this.physics.bowTypeId);
    this.renderer.drawInfo(this.physics, this.io.materials, this.physics.materialId, bowType?.name);

    const stressIndicator = document.getElementById('stressIndicator');
    const stress = Math.round(this.renderer.stressLevel || 0);
    stressIndicator.textContent = `应力: ${stress}%`;
    stressIndicator.style.color = stress > 70 ? '#ff4444' : stress > 40 ? '#ffa500' : '#4ade80';

    const statusMap = { woven: '编织完成', strung: '上弦完成', crept: '蠕变完成' };
    if (statusMap[this.anim.state]) {
      this.updateAnimationStatus(statusMap[this.anim.state]);
      this.disableControls(false);
      this.hideProgress();
    }
  }

  showProgress(progress, text) {
    const container = document.getElementById('progressContainer');
    container.style.display = 'block';
    document.getElementById('progressFill').style.width = (progress * 100) + '%';
    document.getElementById('progressText').textContent = text;
  }

  hideProgress() {
    document.getElementById('progressContainer').style.display = 'none';
  }

  updateAnimationStatus(text) {
    document.getElementById('animationStatus').textContent = text;
  }

  disableControls(disabled) {
    ['btnWeave', 'btnString', 'btnCreep', 'fiberCount', 'tension', 'weaveDensity', 'materialSelect', 'usageHours', 'bowTypeSelect', 'processSelect'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = disabled;
    });
  }

  async saveSnapshot() {
    const nameInput = document.getElementById('snapshotName');
    const name = nameInput.value.trim() || `弦样 ${new Date().toLocaleString('zh-CN')}`;

    await this.io.saveSnapshot({
      name,
      fiber_count: this.physics.fiberCount,
      tension: this.physics.tension,
      weave_density: this.physics.weaveDensity,
      usage_hours: this.physics.usageHours,
      calculated_strength: this.physics.result?.strength,
      calculated_elasticity: this.physics.result?.elasticity,
      final_length: 150,
      material_id: this.physics.materialId,
      bow_type_id: this.physics.bowTypeId,
      crafting_process_id: this.physics.processId,
      snapshot_data: {
        usage_hours: this.physics.usageHours,
        fibers: this.fibers,
        stringPoints: this.anim.stringPoints,
        tension_strain_curve: this.physics.result?.tension_strain_curve,
        mechanical_data: this.physics.getMechanicalSnapshot()
      }
    });

    this.renderSnapshotsGrid();
    nameInput.value = '';
    this.populateMaterialSelects();
  }

  renderSnapshotsGrid() {
    const container = document.getElementById('snapshotsGrid');
    if (this.io.snapshots.length === 0) {
      container.innerHTML = '<div class="loading">暂无快照</div>';
      return;
    }

    container.innerHTML = this.io.snapshots.map(s => `
      <div class="snapshot-card" data-id="${s.id}">
        <div class="snapshot-card-header">
          <span class="snapshot-card-name">${s.name}</span>
          <button class="snapshot-card-delete" data-id="${s.id}">✕</button>
        </div>
        <div class="snapshot-card-stats">
          <span>📌 ${s.fiber_count}根</span>
          <span>💪 ${s.calculated_strength?.toFixed(1) || 'N/A'}</span>
          <span>🎯 ${s.calculated_elasticity?.toFixed(4) || 'N/A'}</span>
          <span>⏱ ${s.usage_hours || 0}h</span>
        </div>
        <div class="snapshot-card-date">${new Date(s.created_at).toLocaleString('zh-CN')}</div>
      </div>
    `).join('');

    container.querySelectorAll('.snapshot-card').forEach(card => {
      card.addEventListener('click', e => {
        if (!e.target.classList.contains('snapshot-card-delete')) {
          this.loadSnapshot(parseInt(card.dataset.id));
        }
      });
    });

    container.querySelectorAll('.snapshot-card-delete').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        this.io.deleteSnapshot(parseInt(btn.dataset.id)).then(() => {
          this.renderSnapshotsGrid();
          this.populateMaterialSelects();
        });
      });
    });
  }

  async loadSnapshot(id) {
    try {
      const snapshot = await this.io.loadSnapshot(id);
      this.physics.fiberCount = snapshot.fiber_count;
      this.physics.tension = snapshot.tension;
      this.physics.weaveDensity = snapshot.weave_density;
      this.physics.usageHours = snapshot.usage_hours || 0;
      this.physics.materialId = snapshot.material_id;
      this.physics.bowTypeId = snapshot.bow_type_id;

      document.getElementById('fiberCount').value = this.physics.fiberCount;
      document.getElementById('fiberCountValue').textContent = this.physics.fiberCount;
      document.getElementById('tension').value = this.physics.tension;
      document.getElementById('tensionValue').textContent = this.physics.tension.toFixed(2);
      document.getElementById('weaveDensity').value = this.physics.weaveDensity;
      document.getElementById('weaveDensityValue').textContent = this.physics.weaveDensity.toFixed(2);
      document.getElementById('usageHours').value = this.physics.usageHours;
      document.getElementById('usageHoursValue').textContent = this.physics.usageHours;
      if (snapshot.material_id) document.getElementById('materialSelect').value = snapshot.material_id;

      if (snapshot.snapshot_data?.fibers) {
        this.fibers = snapshot.snapshot_data.fibers;
      } else {
        this.regenerateFibers();
      }

      if (snapshot.snapshot_data?.calculation || snapshot.tension_strain_curve) {
        this.physics.result = snapshot.snapshot_data?.calculation || {};
        if (snapshot.tension_strain_curve) {
          this.physics.result.tension_strain_curve = snapshot.tension_strain_curve;
        }
      }

      this.updateResults();
      this.curveRenderer.draw(this.physics.getCurveData());
      this.draw();
      this.switchTab('workshop');
    } catch (err) {
      console.error('加载快照失败:', err);
    }
  }

  renderDatabase() {
    this.renderMaterialsList();
    this.renderBowTypesList();
    this.renderProcessesList();
    this.renderFormulas();
  }

  renderMaterialsList() {
    const container = document.getElementById('materialsList');
    container.innerHTML = this.io.materials.map(m => `
      <div class="db-card">
        <div class="db-card-header">
          <span class="db-card-name">${m.name}</span>
          <span class="db-card-origin">${m.origin || '未知'}</span>
        </div>
        <div class="db-card-stats">
          <span>💪 强度: ${m.fiber_strength}</span>
          <span>🎯 弹性: ${m.fiber_elasticity}</span>
          <span>📏 密度: ${m.fiber_density}</span>
        </div>
        <div class="db-card-desc">${m.description || ''}</div>
      </div>
    `).join('');
  }

  renderBowTypesList() {
    const container = document.getElementById('bowTypesList');
    container.innerHTML = this.io.bowTypes.map(b => `
      <div class="db-card">
        <div class="db-card-header">
          <span class="db-card-name">${b.name}</span>
          <span class="db-card-tag tag-dynasty">${b.dynasty}</span>
        </div>
        <div class="db-card-stats">
          <span>⚖️ 拉力: ${b.draw_weight_min}-${b.draw_weight_max}磅</span>
          <span>📏 拉距: ${b.draw_length}cm</span>
          <span>🧵 筋丝: ${b.typical_string_count}根</span>
        </div>
        <div class="db-card-desc">${b.description || ''}</div>
      </div>
    `).join('');
  }

  renderProcessesList() {
    const container = document.getElementById('processesList');
    container.innerHTML = this.io.processes.map(p => `
      <div class="db-card">
        <div class="db-card-header">
          <span class="db-card-name">${p.name}</span>
          <span class="db-card-tag tag-difficulty">难度${p.difficulty_level}星</span>
        </div>
        <div class="db-card-stats">
          <span>⏱ 耗时: ${p.estimated_hours}小时</span>
          <span>🧵 股: ${p.strand_count}股</span>
          <span>📐 密度: ${p.typical_weave_density}</span>
          <span class="db-card-tag tag-dynasty">${p.historical_origin}</span>
        </div>
        <div class="db-card-desc">${p.description || ''}</div>
      </div>
    `).join('');
  }

  renderFormulas() {
    const container = document.getElementById('formulasList');
    if (this.io.formulas.length === 0) {
      container.innerHTML = '<div class="loading">暂无配方</div>';
      return;
    }
    container.innerHTML = this.io.formulas.map(f => `
      <div class="db-card">
        <div class="db-card-header">
          <span class="db-card-name">${f.name}</span>
        </div>
        <div class="db-card-stats">
          <span>主材料: ${f.primary_material || '未知'}</span>
          <span>配比: ${Math.round(f.primary_ratio * 100)}%</span>
          <span>次材料: ${f.secondary_material || '无'}</span>
          <span>配比: ${Math.round(f.secondary_ratio * 100)}%</span>
        </div>
        <div class="db-card-desc">${f.notes || ''}</div>
      </div>
    `).join('');
  }

  async createFormula() {
    const name = document.getElementById('formulaName').value;
    const mat1 = document.getElementById('formulaMat1').value;
    const mat2 = document.getElementById('formulaMat2').value;
    if (!name || !mat1) return;

    await this.io.createFormula({
      name,
      primary_material_id: parseInt(mat1),
      secondary_material_id: mat2 ? parseInt(mat2) : null
    });
    this.renderFormulas();
    document.getElementById('formulaName').value = '';
  }

  async loadAnalysisData() {
    this.io.getTrend().then(trend => {
      this.drawTrendChart(trend);
    });
  }

  async generateReport() {
    const snapshotId = document.getElementById('reportSnapshot').value;
    if (!snapshotId) return;

    const report = await this.io.getPerformanceReport(snapshotId);
    const display = document.getElementById('reportDisplay');
    display.innerHTML = `
      <div class="report-grade grade-${report.report.grade}">${report.report.grade}</div>
      <div class="report-score">综合评分: ${report.report.overall_score}分</div>
      <div class="report-metrics">
        ${Object.entries(report.report.metrics).map(([key, m]) => `
          <div class="report-metric">
            <div class="report-metric-label">${key === 'strength' ? '强度' : key === 'elasticity' ? '弹性' : '耐久度'}</div>
            <div class="report-metric-value">${m.value.toFixed(2)}</div>
            <div class="report-metric-rating">${m.rating}</div>
          </div>
        `).join('')}
      </div>
      ${report.report.recommendations.length ? `
        <div class="report-recommendations">
          <h4>💡 优化建议</h4>
          <ul>${report.report.recommendations.map(r => `<li>${r}</li>`).join('')}</ul>
        </div>
      ` : ''}
      ${report.report.warnings.length ? `
        <div class="report-warnings">
          <h4>⚠️ 注意事项</h4>
          <ul>${report.report.warnings.map(w => `<li>${w}</li>`).join('')}</ul>
        </div>
      ` : ''}
    `;
  }

  addToCompare(snapshotId) {
    if (this.compareList.find(s => s.id === snapshotId)) return;
    const snapshot = this.io.snapshots.find(s => s.id === snapshotId);
    if (!snapshot) return;
    this.compareList.push(snapshot);
    this.updateCompareList();
    this.drawCompareChart();
  }

  updateCompareList() {
    const list = document.getElementById('compareList');
    if (this.compareList.length === 0) {
      list.innerHTML = '<div class="compare-empty">选择快照添加到对比</div>';
      return;
    }
    list.innerHTML = this.compareList.map(s => `
      <div class="compare-item">
        <span>${s.name}</span>
        <span class="compare-remove" data-id="${s.id}">×</span>
      </div>
    `).join('');

    list.querySelectorAll('.compare-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        this.compareList = this.compareList.filter(s => s.id !== parseInt(btn.dataset.id));
        this.updateCompareList();
        this.drawCompareChart();
      });
    });
  }

  drawCompareChart() {
    const canvas = document.getElementById('compareCanvas');
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, w, h);

    if (this.compareList.length === 0) {
      ctx.fillStyle = '#666';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('添加弦样进行对比', w / 2, h / 2);
      return;
    }

    const padL = 60, padR = 20, padT = 30, padB = 50;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.strokeStyle = 'rgba(255, 215, 0, 0.15)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH / 5) * i;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    }

    const maxStrength = Math.max(...this.compareList.map(s => s.calculated_strength || 0), 1);
    const barWidth = plotW / this.compareList.length * 0.6;
    const colors = ['#4ade80', '#60a5fa', '#f472b6', '#fbbf24', '#a78bfa'];

    this.compareList.forEach((s, i) => {
      const x = padL + (plotW / this.compareList.length) * i + (plotW / this.compareList.length - barWidth) / 2;
      const barHeight = (s.calculated_strength || 0) / maxStrength * plotH;
      const y = padT + plotH - barHeight;

      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(x, y, barWidth, barHeight);

      ctx.fillStyle = '#fff';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.name.substring(0, 8), x + barWidth / 2, padT + plotH + 20);
      ctx.fillText((s.calculated_strength || 0).toFixed(1), x + barWidth / 2, y - 5);
    });

    ctx.fillStyle = '#888';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('弦样对比 - 强度', w / 2, 15);
  }

  drawTrendChart(trend) {
    const canvas = document.getElementById('trendCanvas');
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, w, h);

    if (!trend || !trend.timeline || trend.timeline.length < 2) {
      ctx.fillStyle = '#666';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('保存多个快照后显示历史趋势', w / 2, h / 2);
      return;
    }

    const padL = 60, padR = 20, padT = 30, padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.strokeStyle = 'rgba(255, 215, 0, 0.15)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH / 5) * i;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    }

    const maxStrength = Math.max(...trend.timeline.map(t => t.strength || 0), 1);
    const data = trend.timeline;

    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = padL + (i / (data.length - 1)) * plotW;
      const y = padT + plotH - ((d.strength || 0) / maxStrength) * plotH;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.fillStyle = '#4ade80';
    data.forEach((d, i) => {
      const x = padL + (i / (data.length - 1)) * plotW;
      const y = padT + plotH - ((d.strength || 0) / maxStrength) * plotH;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    });

    ctx.fillStyle = '#888';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('历史趋势 - 强度变化', w / 2, 15);
  }

  async calculateOptimal() {
    const materialId = document.getElementById('optimalMaterial').value;
    if (!materialId) return;

    const optimal = await this.io.getOptimalConfig(parseInt(materialId));
    const result = document.getElementById('optimalResult');
    result.innerHTML = `
      <h4>🎯 最优配置</h4>
      <div class="optimal-stats">
        <div class="optimal-stat">
          <div class="optimal-stat-label">筋丝数量</div>
          <div class="optimal-stat-value">${optimal.best.fiber_count}根</div>
        </div>
        <div class="optimal-stat">
          <div class="optimal-stat-label">推荐张力</div>
          <div class="optimal-stat-value">${optimal.best.tension.toFixed(2)}</div>
        </div>
        <div class="optimal-stat">
          <div class="optimal-stat-label">编织密度</div>
          <div class="optimal-stat-value">${optimal.best.weave_density.toFixed(2)}</div>
        </div>
        <div class="optimal-stat">
          <div class="optimal-stat-label">预期强度</div>
          <div class="optimal-stat-value">${optimal.best.strength.toFixed(1)}</div>
        </div>
      </div>
      ${optimal.recommendations.map(r => `<p>💡 ${r}</p>`).join('')}
    `;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.simulator = new BowstringSimulator();
});