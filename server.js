const express = require('express');
const http = require('http');
const os = require('os');
const path = require('path');
const multer = require('multer');
const { Server } = require('socket.io');

function getLanAddresses() {
  const addresses = [];
  for (const iface of Object.values(os.networkInterfaces())) {
    for (const addr of iface) {
      if (addr.family === 'IPv4' && !addr.internal) {
        addresses.push(addr.address);
      }
    }
  }
  return addresses;
}

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const publicDir = path.join(__dirname, 'public');

let state = { image: null, x: 0, y: 0, scale: 1 };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

app.use(express.json());
app.use(express.static(publicDir));

app.get('/', (_req, res) => {
  res.redirect('/pc');
});

app.get('/pc', (_req, res) => {
  res.sendFile(path.join(publicDir, 'pc.html'));
});

app.get('/phone', (_req, res) => {
  res.sendFile(path.join(publicDir, 'phone.html'));
});

app.get('/api/info', (_req, res) => {
  const port = process.env.PORT || 3000;
  const lanIps = getLanAddresses();
  res.json({
    port,
    lanIps,
    phoneUrls: lanIps.map((ip) => `http://${ip}:${port}/phone`),
  });
});

app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ ok: false, error: 'No image provided' });
  }

  state.image = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  io.emit('state', state);
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ ok: false, error: err.message });
});

io.on('connection', (socket) => {
  socket.emit('state', state);

  socket.on('state:update', (update) => {
    if (update.x !== undefined) state.x = Number(update.x);
    if (update.y !== undefined) state.y = Number(update.y);
    if (update.scale !== undefined) state.scale = Number(update.scale);
    io.emit('state', state);
  });
});

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

server.listen(PORT, HOST, () => {
  const lanIps = getLanAddresses();
  console.log(`LocalPhoto running at http://localhost:${PORT}`);
  console.log(`PC:    http://localhost:${PORT}/pc`);
  if (lanIps.length) {
    console.log('Phone (use on your phone, same Wi-Fi):');
    for (const ip of lanIps) {
      console.log(`       http://${ip}:${PORT}/phone`);
    }
  } else {
    console.log(`Phone: http://<your-pc-ip>:${PORT}/phone`);
  }
});
