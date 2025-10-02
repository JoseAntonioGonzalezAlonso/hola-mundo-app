const express = require('express');
const { Client } = require('pg');
const promClient = require('prom-client');

const app = express();
const PORT = process.env.PORT || 80;

// Métricas Prometheus
promClient.collectDefaultMetrics();
const httpRequests = new promClient.Counter({
  name: 'http_requests_total',
  help: 'Total de peticiones HTTP',
  labelNames: ['method', 'route', 'status']
});
app.use((req, res, next) => {
  res.on('finish', () => {
    const route = req.route?.path || req.path || 'unknown';
    httpRequests.labels(req.method, route, String(res.statusCode)).inc();
  });
  next();
});

// Conexión a Postgres vía variables de entorno (se inyectan en K8s)
const client = new Client({
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
});

client.connect().then(() => console.log("✅ Conectado a DB"))
  .catch(err => {
    console.error("❌ Error de conexión:", err);
    process.exit(1);
  });

app.get('/', async (req, res) => {
  try {
    const result = await client.query('SELECT NOW()');
    res.send(`Hola Mundo – Fecha: ${result.rows[0].now} – ${process.env.APP_VERSION || "v1"}`);
  } catch (err) {
    console.error(err);
    res.status(500).send("Error consultando DB");
  }
});

// Endpoint de métricas
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', promClient.register.contentType);
  res.end(await promClient.register.metrics());
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor escuchando en puerto ${PORT}`);
});
