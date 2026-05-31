const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3002;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

require('./src/models/Database');

const apiRoutes = require('./src/routes/api');
app.use('/api', apiRoutes);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`🏹 古代弓弦制作模拟器 v2.0 启动成功`);
  console.log(`📡 服务地址: http://localhost:${PORT}`);
  console.log(`📊 API 文档: GET /api/materials, /api/bow-types, /api/snapshots`);
});
