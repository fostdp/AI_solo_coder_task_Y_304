class WeaveModel {
  constructor(fiberCount, weaveDensity) {
    this.fiberCount = fiberCount;
    this.weaveDensity = weaveDensity;
  }

  get effectiveFibers() {
    return Math.floor(this.fiberCount * this.weaveDensity);
  }

  get structureIntegrity() {
    return 1 - Math.pow(Math.abs(this.weaveDensity - 0.72), 1.5) * 1.2;
  }

  get interFiberContactArea() {
    return this.weaveDensity * (1 + this.weaveDensity * 0.5);
  }
}

class FrictionModel {
  constructor(tension, weaveModel) {
    this.tension = tension;
    this.weave = weaveModel;
  }

  get normalPressure() {
    return this.tension * this.tension * this.weave.interFiberContactArea;
  }

  get couplingFactor() {
    const raw = 1 - Math.pow(1 - this.normalPressure, 1.5);
    return Math.max(0, Math.min(1, raw));
  }

  get effectiveCoordination() {
    return this.couplingFactor * this.weave.structureIntegrity;
  }

  getTensionDependentStrength(baseFiberStrength) {
    const singleFiber = this.weave.effectiveFibers * baseFiberStrength;
    const coordinated = singleFiber * this.effectiveCoordination;
    const tensionAmplify = this.tension > 0 ? 1 + this.tension * 0.08 : 0;
    return coordinated * tensionAmplify;
  }
}

class CreepModel {
  constructor(materialElasticity, materialDensity, usageHours) {
    this.elasticity = materialElasticity;
    this.density = materialDensity;
    this.usageHours = usageHours;
  }

  get rate() {
    return this.elasticity * this.density * 0.001;
  }

  get retentionFactor() {
    return Math.exp(-this.rate * this.usageHours);
  }

  get tensionRetention() {
    return this.retentionFactor;
  }

  get strengthRetention() {
    return 0.3 + 0.7 * Math.exp(-this.rate * 0.5 * this.usageHours);
  }

  get accumulatedElongation() {
    return this.elasticity * (1 - this.retentionFactor) * 50;
  }

  get sagRatio() {
    return 1 - this.retentionFactor;
  }
}

class TensionStrainCurve {
  constructor(ultimateStrength, elasticity, creepRetention, curveSteps = 30) {
    this.ultimateStrength = ultimateStrength;
    this.elasticity = elasticity;
    this.creepRetention = creepRetention;
    this.steps = curveSteps;
    this.points = this._generate();
    this.creepShiftedPoints = this._generateCreepShifted();
  }

  _generate() {
    const points = [];
    const maxStrain = 0.15;
    for (let i = 0; i <= this.steps; i++) {
      const ratio = i / this.steps;
      const strain = ratio * maxStrain;
      const linearStress = this.ultimateStrength * ratio;
      const necking = 1 - Math.pow(ratio, 3) * 0.3;
      points.push({
        strain: Math.round(strain * 10000) / 10000,
        stress: Math.round(linearStress * necking * 100) / 100,
        phase: ratio < 0.3 ? 'elastic' : ratio < 0.75 ? 'plastic' : 'necking'
      });
    }
    return points;
  }

  _generateCreepShifted() {
    if (this.creepRetention >= 0.999) return null;
    const points = [];
    const maxStrain = 0.15;
    for (let i = 0; i <= this.steps; i++) {
      const ratio = i / this.steps;
      const strain = ratio * maxStrain;
      const shift = strain * (1 - this.creepRetention) * 0.3;
      const linearStress = this.ultimateStrength * this.creepRetention * ratio;
      const necking = 1 - Math.pow(ratio, 3) * 0.25;
      points.push({
        strain: Math.round((strain + shift) * 10000) / 10000,
        stress: Math.round(linearStress * necking * 100) / 100,
        phase: ratio < 0.3 ? 'elastic' : ratio < 0.75 ? 'plastic' : 'necking'
      });
    }
    return points;
  }

  toJSON() {
    return {
      initial: this.points,
      creepShifted: this.creepShiftedPoints,
      ultimate_strength: this.ultimateStrength,
      elasticity_coefficient: this.elasticity,
      creep_retention: this.creepRetention,
      max_strain: 0.15
    };
  }
}

class BowstringModel {
  constructor(params) {
    this.fiberCount = params.fiber_count || 30;
    this.tension = params.tension || 0.5;
    this.weaveDensity = params.weave_density || 0.7;
    this.usageHours = params.usage_hours || 0;
    this.material = params.material || {
      fiber_strength: 8.5,
      fiber_elasticity: 0.35,
      fiber_density: 1.2,
      base_tensile: 450
    };

    this.weave = new WeaveModel(this.fiberCount, this.weaveDensity);
    this.friction = new FrictionModel(this.tension, this.weave);
    this.creep = new CreepModel(
      this.material.fiber_elasticity,
      this.material.fiber_density || 1.2,
      this.usageHours
    );
  }

  compute() {
    const effectiveTension = this.tension * this.creep.tensionRetention;
    const rawStrength = this.friction.getTensionDependentStrength(this.material.fiber_strength);
    const strength = rawStrength * this.creep.strengthRetention;

    const elasticity = (this.material.fiber_elasticity * (1 - effectiveTension * 0.003))
                       / Math.sqrt(this.fiberCount);

    const maxTensile = this.material.base_tensile
                       * (this.weave.effectiveFibers / 20)
                       * (0.3 + 0.7 * Math.pow(effectiveTension, 0.8))
                       * (1 + effectiveTension * 0.05);

    const elongation = elasticity * effectiveTension * 100 + this.creep.accumulatedElongation;

    const durability = 100 - (
      effectiveTension * 2
      + Math.abs(this.weaveDensity - 0.7) * 50
      + this.usageHours * this.creep.rate * 20
    );

    const curve = new TensionStrainCurve(strength, elasticity, this.creep.retentionFactor);

    const warnings = this._generateWarnings(effectiveTension);

    return {
      strength: Math.round(strength * 100) / 100,
      elasticity: Math.round(elasticity * 10000) / 10000,
      max_tensile: Math.round(maxTensile),
      elongation: Math.round(elongation * 100) / 100,
      durability: Math.max(0, Math.min(100, Math.round(durability))),
      effective_fibers: this.weave.effectiveFibers,
      friction: {
        normal_pressure: Math.round(this.friction.normalPressure * 1000) / 1000,
        coupling_factor: Math.round(this.friction.couplingFactor * 1000) / 1000,
        effective_coordination: Math.round(this.friction.effectiveCoordination * 1000) / 1000
      },
      creep: {
        rate: Math.round(this.creep.rate * 100000) / 100000,
        retention: Math.round(this.creep.retentionFactor * 10000) / 10000,
        strength_retention: Math.round(this.creep.strengthRetention * 10000) / 10000,
        accumulated_elongation: Math.round(this.creep.accumulatedElongation * 100) / 100,
        sag_ratio: Math.round(this.creep.sagRatio * 10000) / 10000
      },
      effective_tension: Math.round(effectiveTension * 10000) / 10000,
      tension_strain_curve: curve.toJSON(),
      weave: {
        effective_fibers: this.weave.effectiveFibers,
        structure_integrity: Math.round(this.weave.structureIntegrity * 1000) / 1000,
        contact_area: Math.round(this.weave.interFiberContactArea * 1000) / 1000
      },
      warning: warnings.length > 0 ? warnings.join('；') : null
    };
  }

  _generateWarnings(effectiveTension) {
    const warnings = [];
    if (this.tension > 0.85) warnings.push('张力过高，筋丝可能断裂');
    if (this.tension < 0.2) warnings.push('张力过低，股间摩擦不足，强度显著下降');
    if (this.weaveDensity < 0.4) warnings.push('编织太松，结构不稳定');
    if (this.weaveDensity > 0.95) warnings.push('编织过紧，弹性下降');
    if (this.creep.retentionFactor < 0.7) warnings.push('蠕变显著，弦线已松弛');
    if (this.creep.retentionFactor < 0.4) warnings.push('蠕变严重，建议更换弦线');
    return warnings;
  }
}

module.exports = { BowstringModel, WeaveModel, FrictionModel, CreepModel, TensionStrainCurve };
