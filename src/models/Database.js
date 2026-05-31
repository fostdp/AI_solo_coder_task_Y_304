const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class Database {
  constructor() {
    const dbPath = path.join(process.cwd(), 'bowstring.db');
    this.db = new sqlite3.Database(dbPath);
    this.initTables();
    this.initSeedData();
  }

  initTables() {
    const tables = [
      `CREATE TABLE IF NOT EXISTS string_materials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        fiber_strength REAL DEFAULT 8.5,
        fiber_elasticity REAL DEFAULT 0.35,
        fiber_density REAL DEFAULT 1.2,
        base_tensile REAL DEFAULT 450,
        origin TEXT,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,

      `CREATE TABLE IF NOT EXISTS bow_types (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        dynasty TEXT,
        draw_weight_min INTEGER,
        draw_weight_max INTEGER,
        draw_length INTEGER,
        typical_string_count INTEGER,
        typical_tension REAL,
        description TEXT,
        historical_reference TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,

      `CREATE TABLE IF NOT EXISTS material_formulas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        primary_material_id INTEGER,
        secondary_material_id INTEGER,
        primary_ratio REAL DEFAULT 0.7,
        secondary_ratio REAL DEFAULT 0.3,
        target_strength REAL,
        target_elasticity REAL,
        created_by TEXT,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (primary_material_id) REFERENCES string_materials(id),
        FOREIGN KEY (secondary_material_id) REFERENCES string_materials(id)
      )`,

      `CREATE TABLE IF NOT EXISTS crafting_processes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        steps TEXT,
        typical_weave_density REAL,
        typical_tension REAL,
        strand_count INTEGER,
        estimated_hours INTEGER,
        difficulty_level INTEGER DEFAULT 3,
        historical_origin TEXT,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,

      `CREATE TABLE IF NOT EXISTS tension_strain_curves (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        fiber_count INTEGER NOT NULL,
        tension REAL NOT NULL,
        weave_density REAL NOT NULL,
        usage_hours INTEGER DEFAULT 0,
        material_id INTEGER,
        material_formula_id INTEGER,
        initial_curve TEXT NOT NULL,
        creep_shifted_curve TEXT,
        ultimate_strength REAL,
        elasticity_coefficient REAL,
        creep_retention REAL,
        max_strain REAL DEFAULT 0.15,
        yield_point REAL,
        fracture_point REAL,
        toughness REAL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (material_id) REFERENCES string_materials(id),
        FOREIGN KEY (material_formula_id) REFERENCES material_formulas(id)
      )`,

      `CREATE TABLE IF NOT EXISTS string_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        fiber_count INTEGER NOT NULL,
        tension REAL NOT NULL,
        weave_density REAL NOT NULL,
        usage_hours INTEGER DEFAULT 0,
        calculated_strength REAL,
        calculated_elasticity REAL,
        final_length REAL,
        material_id INTEGER,
        material_formula_id INTEGER,
        bow_type_id INTEGER,
        crafting_process_id INTEGER,
        curve_id INTEGER,
        snapshot_data TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (material_id) REFERENCES string_materials(id),
        FOREIGN KEY (material_formula_id) REFERENCES material_formulas(id),
        FOREIGN KEY (bow_type_id) REFERENCES bow_types(id),
        FOREIGN KEY (crafting_process_id) REFERENCES crafting_processes(id),
        FOREIGN KEY (curve_id) REFERENCES tension_strain_curves(id)
      )`,

      `CREATE TABLE IF NOT EXISTS performance_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        snapshot_id INTEGER,
        test_type TEXT NOT NULL,
        test_value REAL NOT NULL,
        test_unit TEXT,
        test_conditions TEXT,
        test_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        notes TEXT,
        FOREIGN KEY (snapshot_id) REFERENCES string_snapshots(id)
      )`
    ];

    tables.forEach(sql => this.db.run(sql));
  }

  initSeedData() {
    this.db.get('SELECT COUNT(*) as count FROM string_materials', (err, row) => {
      if (err || row.count > 0) return;
      
      const materials = [
        ['牛筋丝', 9.2, 0.28, 1.35, 520, '中原', '传统黄牛腿筋，强度高弹性适中，汉唐军中通用'],
        ['鹿筋丝', 8.5, 0.35, 1.2, 480, '东北', '梅花鹿筋，弹性优良，冬季狩猎首选'],
        ['蚕丝', 7.8, 0.42, 1.1, 420, '江南', '天然桑蚕丝，轻便弹性好，明清水军常用'],
        ['麻纤维', 6.5, 0.22, 1.5, 380, '巴蜀', '天然苎麻，坚韧耐磨，平民常备'],
        ['混合筋丝', 8.8, 0.32, 1.28, 500, '混合', '牛鹿7:3混合，均衡性能，宋代御用工坊'],
        ['羊肠弦', 7.5, 0.45, 1.15, 400, '西域', '羊肠加工，防水防潮，丝路商队常备'],
        ['鲨鱼筋', 9.8, 0.22, 1.45, 560, '南海', '深海鲨鱼筋，强度极高，明代水师重弓'],
        ['骆驼筋', 9.0, 0.30, 1.3, 510, '漠北', '双峰驼筋，耐温差，蒙古骑兵用']
      ];
      
      const stmt = this.db.prepare(
        'INSERT INTO string_materials (name, fiber_strength, fiber_elasticity, fiber_density, base_tensile, origin, description) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      materials.forEach(m => stmt.run(...m));
      stmt.finalize();
    });

    this.db.get('SELECT COUNT(*) as count FROM bow_types', (err, row) => {
      if (err || row.count > 0) return;
      
      const bowTypes = [
        ['长弓', '秦汉', 50, 80, 70, 40, 0.55, '中原步兵制式，射程远威力大', '《考工记·弓人》'],
        ['角弓', '商周', 60, 100, 65, 50, 0.6, '牛角木胎复合，贵族精锐装备', '《周礼·司弓矢》'],
        ['反曲弓', '唐宋', 40, 70, 68, 35, 0.5, '梢部反曲，射速快精准高', '《武经总要》'],
        ['神臂弓', '北宋', 80, 120, 75, 60, 0.7, '重型弩弓，破甲利器', '《宋史·兵志》'],
        ['蒙古弓', '元', 55, 90, 66, 45, 0.65, '短梢重弓，骑射专用', '《黑鞑事略》'],
        ['清弓', '清', 70, 130, 72, 55, 0.68, '长梢重弓，八旗军制式', '《皇朝礼器图式》'],
        ['弹弓', '通用', 15, 30, 50, 20, 0.35, '轻便娱乐或狩猎小型猎物', '民间传统'],
        ['儿童弓', '通用', 10, 20, 45, 15, 0.3, '启蒙训练用弓']
      ];
      
      const stmt = this.db.prepare(
        'INSERT INTO bow_types (name, dynasty, draw_weight_min, draw_weight_max, draw_length, typical_string_count, typical_tension, description, historical_reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      bowTypes.forEach(b => stmt.run(...b));
      stmt.finalize();
    });

    this.db.get('SELECT COUNT(*) as count FROM crafting_processes', (err, row) => {
      if (err || row.count > 0) return;
      
      const processes = [
        ['单股绞编', '["选筋理丝","单股搓捻","初步拉伸","成品质检"]', 0.55, 0.45, 25, 4, 1, '商周', '最简工艺，初级入门'],
        ['三股编', '["分三股","交替穿插","均匀上紧","定型烘干"]', 0.65, 0.55, 30, 8, 2, '春秋战国', '基础编法，军中常用'],
        ['五股花编', '["分五股","花型穿插","逐步加捻","浸胶加固"]', 0.72, 0.6, 35, 16, 3, '汉', '花纹编织，强度提升'],
        ['九股密编', '["分九股","紧密编织","多层上紧","反复拉伸"]', 0.8, 0.68, 45, 24, 4, '唐宋', '密编工艺，御用工坊'],
        ['十八股合编', '["分十八股","三组协同","逐级收紧","油脂浸润"]', 0.85, 0.75, 60, 40, 5, '明清', '重弓专用，高端定制'],
        ['西域搓弦法', '["选筋浸泡","反复捶打","手工搓捻","阴干定型"]', 0.6, 0.5, 28, 6, 2, '西域', '丝路传入，适合干燥气候'],
        ['江南水浸法', '["选料水浸","柔化处理","编织成形","烟熏加固"]', 0.68, 0.58, 32, 10, 3, '江南', '潮湿地区工艺，防蛀防潮']
      ];
      
      const stmt = this.db.prepare(
        'INSERT INTO crafting_processes (name, steps, typical_weave_density, typical_tension, strand_count, estimated_hours, difficulty_level, historical_origin, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      processes.forEach(p => stmt.run(p[0], JSON.stringify(p[1]), p[2], p[3], p[4], p[5], p[6], p[7], p[8]));
      stmt.finalize();
    });
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function(err) {
        if (err) reject(err);
        else resolve({ lastID: this.lastID, changes: this.changes });
      });
    });
  }

  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  prepare(sql) {
    return this.db.prepare(sql);
  }

  close() {
    return new Promise((resolve, reject) => {
      this.db.close(err => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}

module.exports = new Database();
