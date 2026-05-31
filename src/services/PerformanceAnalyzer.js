const { BowstringModel } = require('../../bowstringModel');

class PerformanceAnalyzer {
  static compareSnapshots(snapshots, metric = 'strength') {
    const metrics = ['strength', 'elasticity', 'max_tensile', 'elongation', 'durability', 'effective_tension'];
    if (!metrics.includes(metric)) metric = 'strength';
    
    return snapshots.map(s => ({
      id: s.id,
      name: s.name,
      value: s.calculated_strength,
      metric,
      data: s
    })).sort((a, b) => b.value - a.value);
  }

  static generatePerformanceReport(snapshot, material = null) {
    const strength = snapshot.calculated_strength || 0;
    const elasticity = snapshot.calculated_elasticity || 0;
    const durability = snapshot.durability || 0;

    const score = (
      Math.min(strength / 100, 1) * 35 +
      Math.min(elasticity / 0.08, 1) * 25 +
      (durability / 100) * 20 +
      (snapshot.weave_density > 0.5 && snapshot.weave_density < 0.85 ? 1 : 0) * 10 +
      (snapshot.tension > 0.3 && snapshot.tension < 0.7 ? 1 : 0) * 10
    );

    const grade = score >= 90 ? 'S' : score >= 80 ? 'A' : score >= 70 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';

    return {
      overall_score: Math.round(score),
      grade,
      metrics: {
        strength: {
          value: strength,
          rating: strength > 80 ? '优秀' : strength > 60 ? '良好' : strength > 40 ? '一般' : '较差',
          weight: 0.35
        },
        elasticity: {
          value: elasticity,
          rating: elasticity > 0.06 ? '优秀' : elasticity > 0.04 ? '良好' : elasticity > 0.025 ? '一般' : '较差',
          weight: 0.25
        },
        durability: {
          value: durability,
          rating: durability > 80 ? '优秀' : durability > 60 ? '良好' : durability > 40 ? '一般' : '较差',
          weight: 0.20
        }
      },
      recommendations: [
        strength < 50 ? '建议增加筋丝数量或提高张力' : null,
        elasticity < 0.03 ? '建议更换弹性更好的材料' : null,
        durability < 50 ? '建议优化编织密度' : null
      ].filter(Boolean),
      warnings: [
        snapshot.tension > 0.8 ? '张力过高，可能断裂' : null,
        snapshot.usage_hours > 200 ? '使用时间较长，建议检查' : null
      ].filter(Boolean)
    };
  }

  static getHistoricalTrend(snapshots) {
    const sorted = [...snapshots].sort((a, b) =>
      new Date(a.created_at) - new Date(b.created_at));

    return {
      timeline: sorted.map(s => ({
        date: s.created_at,
        name: s.name,
      strength: s.calculated_strength,
        elasticity: s.calculated_elasticity
      })),
      stats: {
        avg_strength: snapshots.reduce((s, v) => s + (v.calculated_strength || 0), 0) / Math.max(1, snapshots.length),
        avg_elasticity: snapshots.reduce((s, v) => s + (v.calculated_elasticity || 0), 0) / Math.max(1, snapshots.length),
        total_tests: snapshots.length
      }
    };
  }

  static getOptimalConfiguration(material, bowType = null) {
    const configs = [];
    const fiberCounts = [20, 30, 40, 50, 60];
    const tensions = [0.4, 0.5, 0.6, 0.7];
    const weaveDensities = [0.6, 0.7, 0.8];

    fiberCounts.forEach(fc => {
      tensions.forEach(t => {
        weaveDensities.forEach(wd => {
          const model = new BowstringModel({
            fiber_count: fc,
            tension: t,
            weave_density: wd,
            usage_hours: 0,
            material
          });
          const result = model.compute();
          const score = result.strength * 0.5 + result.durability * 0.3 + (result.elasticity * 1000) * 0.2;
          
          configs.push({
            fiber_count: fc,
            tension: t,
            weave_density: wd,
            strength: result.strength,
            elasticity: result.elasticity,
            durability: result.durability,
            score
          });
        });
      });
    });

    configs.sort((a, b) => b.score - a.score);
    return {
      best: configs[0],
      top5: configs.slice(0, 5),
      recommendations: [
        '最佳配置建议: ' + configs[0].fiber_count + '根筋丝',
        '建议张力: ' + configs[0].tension.toFixed(2),
        '建议编织密度: ' + configs[0].weave_density.toFixed(2)
      ]
    };
  }

  static estimateLifespan(snapshot) {
    const creepRate = 0.0003;
    const hoursToFailure = -Math.log(0.3) / creepRate;
    const usedHours = snapshot.usage_hours || 0;
    const remaining = Math.max(0, hoursToFailure - usedHours);

    return {
      estimated_total_hours: Math.round(hoursToFailure),
      used_hours: usedHours,
      remaining_hours: Math.round(remaining),
      health_percentage: Math.round(remaining / hoursToFailure * 100),
      status: remaining > 200 ? '良好' : remaining > 100 ? '一般' : '建议更换'
    };
  }

  static exportToJSON(snapshot) {
    return {
      metadata: {
        generated_at: new Date().toISOString(),
        version: '1.0'
      },
      configuration: {
        fiber_count: snapshot.fiber_count,
        tension: snapshot.tension,
        weave_density: snapshot.weave_density,
        material_id: snapshot.material_id,
        usage_hours: snapshot.usage_hours
      },
      performance: {
        strength: snapshot.calculated_strength,
        elasticity: snapshot.calculated_elasticity
      },
      report: this.generatePerformanceReport(snapshot)
    };
  }
}

module.exports = PerformanceAnalyzer;
