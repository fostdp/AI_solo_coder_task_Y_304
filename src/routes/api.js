const express = require('express');
const router = express.Router();
const db = require('../models/Database');
const { BowstringModel } = require('../../bowstringModel');
const PerformanceAnalyzer = require('../services/PerformanceAnalyzer');

router.get('/materials', async (req, res) => {
  try {
    const materials = await db.all('SELECT * FROM string_materials ORDER BY name');
    res.json(materials);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/materials/:id', async (req, res) => {
  try {
    const material = await db.get('SELECT * FROM string_materials WHERE id = ?', [req.params.id]);
    if (!material) return res.status(404).json({ error: '材料未找到' });
    res.json(material);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/materials', async (req, res) => {
  try {
    const { name, fiber_strength, fiber_elasticity, fiber_density, base_tensile, origin, description } = req.body;
    const result = await db.run(
      `INSERT INTO string_materials (name, fiber_strength, fiber_elasticity, fiber_density, base_tensile, origin, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, fiber_strength, fiber_elasticity, fiber_density, base_tensile, origin, description]
    );
    res.json({ id: result.lastID, ...req.body });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/bow-types', async (req, res) => {
  try {
    const types = await db.all('SELECT * FROM bow_types ORDER BY dynasty, name');
    res.json(types);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/bow-types/:id', async (req, res) => {
  try {
    const bow = await db.get('SELECT * FROM bow_types WHERE id = ?', [req.params.id]);
    if (!bow) return res.status(404).json({ error: '弓型未找到' });
    res.json(bow);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/crafting-processes', async (req, res) => {
  try {
    const processes = await db.all('SELECT * FROM crafting_processes ORDER BY difficulty_level');
    processes.forEach(p => {
      if (p.steps) p.steps = JSON.parse(p.steps);
    });
    res.json(processes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/curves', async (req, res) => {
  try {
    const curves = await db.all('SELECT * FROM tension_strain_curves ORDER BY created_at DESC');
    curves.forEach(c => {
      if (c.initial_curve) c.initial_curve = JSON.parse(c.initial_curve);
      if (c.creep_shifted_curve) c.creep_shifted_curve = JSON.parse(c.creep_shifted_curve);
    });
    res.json(curves);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/curves/:id', async (req, res) => {
  try {
    const curve = await db.get('SELECT * FROM tension_strain_curves WHERE id = ?', [req.params.id]);
    if (!curve) return res.status(404).json({ error: '曲线未找到' });
    if (curve.initial_curve) curve.initial_curve = JSON.parse(curve.initial_curve);
    if (curve.creep_shifted_curve) curve.creep_shifted_curve = JSON.parse(curve.creep_shifted_curve);
    res.json(curve);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/snapshots', async (req, res) => {
  try {
    const snapshots = await db.all(`
      SELECT s.*, m.name as material_name, b.name as bow_type_name
      FROM string_snapshots s
      LEFT JOIN string_materials m ON s.material_id = m.id
      LEFT JOIN bow_types b ON s.bow_type_id = b.id
      ORDER BY s.created_at DESC
    `);
    snapshots.forEach(s => {
      if (s.snapshot_data) s.snapshot_data = JSON.parse(s.snapshot_data);
    });
    res.json(snapshots);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/snapshots/:id', async (req, res) => {
  try {
    const snapshot = await db.get(`
      SELECT s.*, m.name as material_name, b.name as bow_type_name
      FROM string_snapshots s
      LEFT JOIN string_materials m ON s.material_id = m.id
      LEFT JOIN bow_types b ON s.bow_type_id = b.id
      WHERE s.id = ?
    `, [req.params.id]);
    
    if (!snapshot) return res.status(404).json({ error: '快照未找到' });
    if (snapshot.snapshot_data) snapshot.snapshot_data = JSON.parse(snapshot.snapshot_data);
    
    if (snapshot.curve_id) {
      const curve = await db.get('SELECT * FROM tension_strain_curves WHERE id = ?', [snapshot.curve_id]);
      if (curve) {
        snapshot.tension_strain_curve = {
          initial: JSON.parse(curve.initial_curve),
          creepShifted: curve.creep_shifted_curve ? JSON.parse(curve.creep_shifted_curve) : null,
          ultimate_strength: curve.ultimate_strength,
          elasticity_coefficient: curve.elasticity_coefficient,
          creep_retention: curve.creep_retention
        };
      }
    }
    
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/snapshots', async (req, res) => {
  try {
    const {
      name, fiber_count, tension, weave_density, usage_hours,
      calculated_strength, calculated_elasticity,
      final_length, material_id, bow_type_id, crafting_process_id,
      snapshot_data
    } = req.body;

    const curveData = snapshot_data?.tension_strain_curve;
    let curveId = null;

    if (curveData?.initial) {
      const curveResult = await db.run(
        `INSERT INTO tension_strain_curves
         (name, fiber_count, tension, weave_density, usage_hours, material_id,
          initial_curve, creep_shifted_curve, ultimate_strength, elasticity_coefficient, creep_retention)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `${name} 曲线`, fiber_count, tension, weave_density, usage_hours || 0, material_id,
          JSON.stringify(curveData.initial || []),
          curveData.creepShifted ? JSON.stringify(curveData.creepShifted) : null,
          curveData.ultimate_strength || calculated_strength,
          curveData.elasticity_coefficient || calculated_elasticity,
          curveData.creep_retention || 1
        ]
      );
      curveId = curveResult.lastID;
    }

    const dataStr = JSON.stringify(snapshot_data || {});
    const result = await db.run(
      `INSERT INTO string_snapshots
       (name, fiber_count, tension, weave_density, usage_hours,
        calculated_strength, calculated_elasticity, final_length,
        material_id, bow_type_id, crafting_process_id, curve_id, snapshot_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name, fiber_count, tension, weave_density, usage_hours || 0,
        calculated_strength, calculated_elasticity, final_length,
        material_id, bow_type_id || null, crafting_process_id || null,
        curveId, dataStr
      ]
    );

    res.json({
      id: result.lastID,
      curve_id: curveId,
      ...req.body,
      created_at: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/snapshots/:id', async (req, res) => {
  try {
    const snapshot = await db.get('SELECT curve_id FROM string_snapshots WHERE id = ?', [req.params.id]);
    const result = await db.run('DELETE FROM string_snapshots WHERE id = ?', [req.params.id]);
    if (result.changes === 0) return res.status(404).json({ error: '快照未找到' });
    if (snapshot?.curve_id) {
      await db.run('DELETE FROM tension_strain_curves WHERE id = ?', [snapshot.curve_id]);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/calculate', async (req, res) => {
  try {
    const { fiber_count, tension, material_id, weave_density = 0.7, usage_hours = 0 } = req.body;

    let material = await db.get('SELECT * FROM string_materials WHERE id = ?', [material_id]);
    if (!material) {
      material = { fiber_strength: 8.5, fiber_elasticity: 0.35, fiber_density: 1.2, base_tensile: 450 };
    }

    const model = new BowstringModel({
      fiber_count,
      tension,
      weave_density,
      usage_hours,
      material
    });

    const result = model.compute();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/analysis/compare', async (req, res) => {
  try {
    const { snapshot_ids, metric = 'strength' } = req.body;
    if (!snapshot_ids || snapshot_ids.length < 2) {
      return res.status(400).json({ error: '至少需要2个快照进行比较' });
    }

    const placeholders = snapshot_ids.map(() => '?').join(',');
    const snapshots = await db.all(
      `SELECT * FROM string_snapshots WHERE id IN (${placeholders})`,
      snapshot_ids
    );

    const comparison = PerformanceAnalyzer.compareSnapshots(snapshots, metric);
    res.json(comparison);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/analysis/report/:snapshotId', async (req, res) => {
  try {
    const snapshot = await db.get('SELECT * FROM string_snapshots WHERE id = ?', [req.params.snapshotId]);
    if (!snapshot) return res.status(404).json({ error: '快照未找到' });

    const material = snapshot.material_id 
      ? await db.get('SELECT * FROM string_materials WHERE id = ?', [snapshot.material_id])
      : null;

    const report = PerformanceAnalyzer.generatePerformanceReport(snapshot, material);
    const lifespan = PerformanceAnalyzer.estimateLifespan(snapshot);
    
    res.json({
      report,
      lifespan,
      snapshot,
      material
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/analysis/trend', async (req, res) => {
  try {
    const snapshots = await db.all('SELECT * FROM string_snapshots ORDER BY created_at');
    const trend = PerformanceAnalyzer.getHistoricalTrend(snapshots);
    res.json(trend);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/analysis/optimal', async (req, res) => {
  try {
    const { material_id, bow_type_id } = req.body;
    
    let material = await db.get('SELECT * FROM string_materials WHERE id = ?', [material_id]);
    if (!material) {
      material = { fiber_strength: 8.5, fiber_elasticity: 0.35, fiber_density: 1.2, base_tensile: 450 };
    }

    const optimal = PerformanceAnalyzer.getOptimalConfiguration(material, bow_type_id);
    res.json(optimal);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/analysis/export/:snapshotId', async (req, res) => {
  try {
    const snapshot = await db.get('SELECT * FROM string_snapshots WHERE id = ?', [req.params.snapshotId]);
    if (!snapshot) return res.status(404).json({ error: '快照未找到' });
    
    const exportData = PerformanceAnalyzer.exportToJSON(snapshot);
    res.setHeader('Content-Disposition', `attachment; filename="report-${snapshot.id}.json"`);
    res.json(exportData);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/formulas', async (req, res) => {
  try {
    const formulas = await db.all(`
      SELECT f.*, m1.name as primary_material, m2.name as secondary_material
      FROM material_formulas f
      LEFT JOIN string_materials m1 ON f.primary_material_id = m1.id
      LEFT JOIN string_materials m2 ON f.secondary_material_id = m2.id
      ORDER BY f.created_at DESC
    `);
    res.json(formulas);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/formulas', async (req, res) => {
  try {
    const { name, primary_material_id, secondary_material_id, primary_ratio, secondary_ratio, notes } = req.body;
    const result = await db.run(
      `INSERT INTO material_formulas 
       (name, primary_material_id, secondary_material_id, primary_ratio, secondary_ratio, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, primary_material_id, secondary_material_id, primary_ratio || 0.7, secondary_ratio || 0.3, notes]
    );
    res.json({ id: result.lastID, ...req.body });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
