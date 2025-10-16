const WebSocket = require('ws');
const { spawn } = require('child_process');

const PORT = 8080;
const wss = new WebSocket.Server({ host: '0.0.0.0', port: PORT });

console.log(`🖥️ OpenDesk server running on ws://localhost:${PORT}`);

// Start ffmpeg to capture desktop and output MJPEG stream
// -f gdigrab  : capture from Windows desktop
// -framerate  : frames per second
// -q:v 5      : JPEG quality (lower = better quality, larger files)
const ffmpeg = spawn('ffmpeg', [
  '-f', 'gdigrab',
  '-framerate', '10',
  '-i', 'desktop',
  '-vf', 'scale=1280:-1',
  '-q:v', '5',
  '-f', 'image2pipe',
  '-update', '1',
  '-vcodec', 'mjpeg',
  'pipe:1'
]);

ffmpeg.stderr.on('data', (data) => {
  // comment this out if too noisy
  // console.log('ffmpeg:', data.toString());
});

ffmpeg.on('exit', (code) => {
  console.log(`FFmpeg stopped with code ${code}`);
});

wss.on('connection', (ws) => {
  console.log('💻 Viewer connected');
  ws.on('close', () => console.log('❌ Viewer disconnected'));
});

// Stream each image frame to all connected clients
let buffer = Buffer.alloc(0);

ffmpeg.stdout.on('data', (chunk) => {
  // Split multiple JPEGs in one chunk
  buffer = Buffer.concat([buffer, chunk]);
  let start, end;
  while ((start = buffer.indexOf(Buffer.from([0xFF, 0xD8]))) !== -1 &&
         (end = buffer.indexOf(Buffer.from([0xFF, 0xD9]), start)) !== -1) {
    const frame = buffer.slice(start, end + 2);
    buffer = buffer.slice(end + 2);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) client.send(frame);
    });
  }
});
